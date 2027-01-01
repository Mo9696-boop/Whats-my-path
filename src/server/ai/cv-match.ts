import { z } from 'zod';
import type { Lang } from '../../engine/types';
import { isIn } from './language';
import { list, obj, str, type AiTask, type TaskRunner } from './task';
import { block, fold, rules, text } from './tool-tasks';

// /offre: compares a job ad with a CV, in two readings.
// 1. The ad alone gives the list of requirements, so the same ad keeps the same list whatever the CV.
// 2. The CV is read against that fixed list. The AI never gives a percentage: public/outils/score.js computes it.
// What the AI quotes is checked here: a requirement that is not in the ad is dropped, a proof that is not in the CV does not count.

export const CATEGORIES = ['skills', 'experience', 'education', 'languages'] as const;
export const STATUSES = ['covered', 'partial', 'absent'] as const;
export const MAX_REQUIREMENTS = 15;
export type Status = (typeof STATUSES)[number];

export interface Requirement {
  label: string;
  quote: string;
  category: (typeof CATEGORIES)[number];
  essential: boolean;
}
export interface AdReading {
  role: string;
  isAd: boolean;
  scam: boolean;
  requirements: Requirement[];
  keywords: string[];
}
export interface Assessment {
  status: Status;
  proof: string; // exact words of the CV; empty when absent
  unproved: boolean; // the AI claimed it was covered, but its quote is not in the CV
  gap: string; // what separates the proof from the requirement; empty unless partial
}
export interface CvMatch {
  role: string;
  isAd: boolean;
  scam: boolean;
  requirements: (Requirement & Assessment)[];
  keywords: { word: string; inCv: boolean }[]; // without those of a requirement the CV already covers
}

/** Words only, for comparisons that survive punctuation, bullets and line breaks. « C++ », « C# » and « R » stay words. */
const words = (s: string) => ` ${fold(s).replace(/[^a-z0-9+#]+/g, ' ').trim()} `;
/** The same, with plural endings removed: « émulsions » finds « émulsion ». */
const stems = (s: string) => words(s).replace(/([a-z]{3,})[sx](?= )/g, '$1');

const tooShort = (p: string) => p.trim().length < 3 && !/^ [rc] $/.test(p);

/**
 * The quote as it can be shown, or null if it is not in the text, word for word. Models often join two real passages: a quote
 * that is not continuous is accepted only if each of its pieces, cut at the punctuation, is in the text, and is shown with « … ».
 */
export function findQuote(quote: string, source: string): string | null {
  const hay = words(source);
  const clean = quote.replace(/^["'«“\s•-]+|["'»”\s]+$/g, '');
  if (!tooShort(words(clean)) && hay.includes(words(clean))) return clean;
  const parts = clean.split(/\s*(?:\[?(?:…|\.{3})\]?|[.,;:()\n•]|\s[-–—]\s)\s*/).filter((p) => words(p).trim());
  return parts.length > 1 && parts.every((p) => !tooShort(words(p)) && hay.includes(words(p))) ? parts.join(' … ') : null;
}

export function readAdTask(i: { lang: Lang; ad: string }): AiTask<AdReading> {
  const ad = stems(i.ad);
  return {
    name: 'readad',
    temperature: 0,
    maxTokens: 2500,
    system: [
      'You read a job ad and list what it asks of the applicant. You are not told who applies.',
      ...rules(i.lang),
      'is_ad: false if <job_ad> is not a job ad; then leave the lists empty.',
      'scam: true if the ad asks the applicant for money, bank details or identity papers.',
      'role: the job title in the ad, without the company name.',
      `requirements: every verifiable requirement about the applicant, in the order of the ad, usually 8 to 14, ${MAX_REQUIREMENTS} at most.`,
      'One line per thing to check. Split "Python and SQL" into two, "rheology and emulsion characterisation" into two, "two years in formulation, ideally in cosmetics" into the two years (essential) and cosmetics (a plus). Keep as one line alternatives where one is enough ("PhD or engineering degree") and examples in brackets ("Minitab, JMP").',
      'Then add the responsibilities that call for an experience no line covers yet (for example supervising someone, writing technical files, running trials, scaling up): two to four of them, essential, category "experience".',
      'Leave out personal qualities that a CV cannot prove (rigorous, autonomous, team spirit, motivated, curious, organised, good communicator), perks, the company presentation, and anything stated twice.',
      'label: the requirement in 2 to 8 words, with its level or number of years if the ad gives one, translated if the ad is in another language.',
      'quote: the words of the ad that state it, copied character for character, 15 words at most.',
      'category: "education" for a degree or a certification, "languages" for a human language, "experience" for years, a sector or something already done, "skills" for the rest (methods, tools, knowledge).',
      'essential: false only if the ad calls it a plus, an asset, appreciated, ideal, preferred or optional; true otherwise.',
      'keywords: 6 to 12 words or short phrases copied exactly from the ad that a recruiter would look for in a CV (tools, methods, standards, fields; not the company name, not qualities, not perks).',
    ].join('\n'),
    user: [block('job_ad', i.ad), '', i.lang === 'fr' ? 'role et label en français ; quote et keywords gardent la langue de l’annonce.' : 'role and label in English: translate them. quote and keywords keep the language of the ad.'].join('\n'),
    schema: obj({
      is_ad: { type: 'boolean' },
      scam: { type: 'boolean' },
      role: str,
      requirements: list(obj({ label: str, quote: str, category: { type: 'string', enum: CATEGORIES }, essential: { type: 'boolean' } })),
      keywords: list(str),
    }),
    parse: z
      .object({
        is_ad: z.boolean(),
        scam: z.boolean(),
        role: z.string().trim().max(200),
        requirements: z.array(z.object({ label: text(200), quote: z.string().trim().max(400), category: z.enum(CATEGORIES), essential: z.boolean() })).max(40),
        keywords: z.array(z.string().trim().max(80)).max(40),
      })
      .transform((o) => {
        const seen = new Set<string>();
        const requirements = o.requirements.filter((r) => {
          const key = words(r.label);
          return findQuote(r.quote, i.ad) !== null && !seen.has(key) && seen.add(key);
        }).map((r) => ({ ...r, quote: findQuote(r.quote, i.ad)! }));
        const keywords = new Map(o.keywords.filter((k) => stems(k).trim() && ad.includes(stems(k))).map((k) => [stems(k), k]));
        return { role: o.role, isAd: o.is_ad, scam: o.scam, requirements: o.is_ad ? requirements.slice(0, MAX_REQUIREMENTS) : [], keywords: o.is_ad ? [...keywords.values()].slice(0, 12) : [] };
      })
      // an ad that yields nothing usable is a failed answer: the next model is tried
      .refine((o) => !o.isAd || o.scam || o.requirements.length > 0)
      .refine((o) => isIn(i.lang, o.requirements.map((r) => r.label).join(' ; '))),
  };
}

export function assessTask(i: { lang: Lang; cv: string; requirements: Requirement[] }): AiTask<Assessment[]> {
  const n = i.requirements.length;
  const level = { covered: 0, partial: 1, absent: 2 } as const;
  return {
    name: 'assesscv',
    temperature: 0,
    maxTokens: 3500,
    system: [
      'You check a CV against a fixed list of requirements, one by one, like a careful recruiter. The person is a PhD student, a PhD graduate or a postdoc and applies outside academia.',
      ...rules(i.lang),
      `items: exactly one entry per requirement, n from 1 to ${n}, in the same order.`,
      'proof: first look for the passage of <cv> that shows it and copy it character for character: one single continuous passage, 25 words at most, never two passages joined. Empty if there is none.',
      'status, decided from the proof alone:',
      '- "covered": the CV shows the thing asked, in the same or other words. A skill or a tool counts once it is used in a job, a thesis or an internship, or listed among the skills, whatever the adjective in the ad (mastery, solid, strong).',
      '- "partial": the CV shows something close but not the thing itself: another tool of the same kind, a neighbouring method, fewer years than asked, a lower level. The same activity done in a laboratory is "covered", unless the requirement itself names a company, an industry or a sector: then it is "partial".',
      '- "absent": nothing in the CV comes close. Without a proof the status is always "absent". Never deduce a skill the CV does not show.',
      'Degrees: one of the degrees accepted, or a higher one, in a field accepted or very close is "covered"; the right level in another field is "partial"; a lower level is "absent".',
      'Years: add up the dates of the CV, doctorate and postdoc included. At least the number asked is "covered", less is "partial", none in that activity is "absent".',
      'Languages: B2 or more, fluent, "courant", "professionnel", or articles and talks in that language are "covered"; B1, "lu", basic or school level is "partial"; a language the CV never mentions is "absent". French is "covered" when the CV is written in French.',
      'gap: only when "partial", otherwise empty. One factual sentence of 20 words at most that sets what the CV shows beside what the ad asks, for example "Your CV shows R; the ad asks for Minitab or JMP." No advice, no encouragement.',
    ].join('\n'),
    user: [
      block('requirements', i.requirements.map((r, k) => `${k + 1}. ${r.label} (ad: "${r.quote}")`).join('\n')),
      '',
      block('cv', i.cv),
      '',
      i.lang === 'fr' ? 'gap en français ; proof garde la langue du CV.' : 'gap in English; proof keeps the language of the CV.',
    ].join('\n'),
    schema: obj({ items: list(obj({ n: { type: 'number' }, proof: str, status: { type: 'string', enum: STATUSES }, gap: str })) }),
    parse: z
      .object({ items: z.array(z.object({ n: z.number(), proof: z.string().trim().max(1200), status: z.enum(STATUSES), gap: z.string().trim().max(800) })).max(60) })
      .transform((o) => {
        const byN = new Map<number, (typeof o.items)[number]>();
        // two answers for one requirement: the less favourable is kept
        for (const x of o.items) if (!byN.has(x.n) || level[x.status] > level[byN.get(x.n)!.status]) byN.set(x.n, x);
        return Array.from({ length: n }, (_, k) => byN.get(k + 1));
      })
      .refine((a) => a.every(Boolean))
      .transform((a) =>
        a.map((x): Assessment => {
          const claimed = x!.status !== 'absent';
          const proof = claimed ? findQuote(x!.proof, i.cv) : null;
          const status = proof === null ? 'absent' : x!.status;
          return { status, proof: proof ?? '', unproved: claimed && proof === null, gap: status === 'partial' && isIn(i.lang, x!.gap) ? text(800).safeParse(x!.gap).data ?? '' : '' };
        }),
      ),
  };
}

/** Both readings. `known` is the reading of the same ad from an earlier request: checked again, it saves a call and keeps the list fixed. */
export async function matchCv(runner: TaskRunner, i: { lang: Lang; ad: string; cv: string; known?: AdReading }): Promise<{ result: CvMatch; reading: AdReading }> {
  const reading = i.known ?? (await runner.run(readAdTask(i))).value;
  const items = reading.requirements.length ? (await runner.run(assessTask({ lang: i.lang, cv: i.cv, requirements: reading.requirements }))).value : [];
  const cv = stems(i.cv);
  const requirements = reading.requirements.map((r, k) => ({ ...r, ...items[k] }));
  const settled = requirements.filter((r) => r.status === 'covered').map((r) => stems(r.quote) + stems(r.label));
  return {
    reading,
    result: {
      role: reading.role,
      isAd: reading.isAd,
      scam: reading.scam,
      requirements,
      keywords: reading.keywords.filter((w) => cv.includes(stems(w)) || !settled.some((t) => t.includes(stems(w)))).map((word) => ({ word, inCv: cv.includes(stems(word)) })),
    },
  };
}

/** A reading sent back by the page, checked by the same rules as an answer of the AI; undefined if it does not fit this ad. */
export function knownReading(v: unknown, lang: Lang, ad: string): AdReading | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const r = readAdTask({ lang, ad }).parse.safeParse({ ...o, is_ad: o.isAd });
  return r.success && r.data.requirements.length ? r.data : undefined;
}
