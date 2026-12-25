import type { AnalysisSections, Content, Lang, ResultSnapshot } from '../../engine/types';
import { t } from '../../engine/i18n';
import { activeGoals } from '../../engine/goals';
import { DbError, FK_VIOLATION, type SubmissionRow } from '../db';
import { error, forbiddenOrigin, guarded, json } from '../http';
import { isTokenShaped } from '../tokens';
import { globalLimit, rateLimit } from '../ratelimit';
import { count } from '../metrics';
import { redact } from '../ai/redact';
import { loadContentCached } from '../memo';
import { TOP_CAREERS } from '../ai/prompt';
import { safeReason, type AiInput } from '../ai/provider';
import type { Deps } from './deps';
import type { Params } from './content';

/** Per network address; one result can only be analysed once, whatever this says. */
const AI_LIMIT_PER_HOUR = 12;
/** Not needed to write the analysis, so not sent. */
const NOT_SENT = new Set(['location', 'satisfaction', 'mobility']);

const notFound = () => error('not_found', 'result not found', 404);
const reply = (analysis_source: 'template' | 'ai', analysis: AnalysisSections) => json({ analysis_source, analysis });

/** Stored answers as human labels in the submission's language, so the model sees words, not ids. */
export function answersLabels(row: SubmissionRow, content: Content | null): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  const questions = content?.quiz.questions ?? [];
  for (const [key, value] of Object.entries(row.answers)) {
    if (NOT_SENT.has(key)) continue;
    const q = questions.find((x) => x.id === key);
    // 'cats' lives in content.categories, every other set in content.options (as in engine/validate.ts)
    const opts: { id: string; label: Content['categories'][number]['label'] }[] = !q?.optionsRef
      ? []
      : q.optionsRef === 'cats'
        ? (content?.categories ?? [])
        : (content?.options[q.optionsRef] ?? []);
    const label = (id: string) => {
      const o = opts.find((x) => x.id === id);
      return o ? t(o.label, row.lang) : id;
    };
    // goals retired in phase 3 (academia, phd, postdoc) may remain in stored answers: never send them
    const kept = Array.isArray(value) && key === 'goals' ? activeGoals(value) : value;
    out[key] = Array.isArray(kept) ? kept.map(label) : label(kept);
  }
  return out;
}

/** Profile and career names of a saved result in another language; what the catalogue no longer knows stays as saved. */
function inLang(snap: ResultSnapshot, content: Content | null, lang: Lang): Pick<ResultSnapshot, 'profile' | 'careers'> {
  if (lang === snap.lang || !content) return snap;
  const p = content.profileTypes.find((x) => x.id === snap.profile.id);
  return {
    profile: p ? { ...snap.profile, name: t(p.name, lang), tagline: t(p.tagline, lang), description: t(p.description, lang) } : snap.profile,
    careers: snap.careers.map((c) => {
      const k = content.careers.find((x) => x.id === c.id);
      return k ? { ...c, title: t(k.title, lang), description: t(k.description, lang) } : c;
    }),
  };
}

/** A deleted submission (FK violation) has nothing to log; any other db error propagates. */
async function logUsage(deps: Deps, u: Parameters<Deps['db']['logAiUsage']>[0]): Promise<void> {
  try {
    await deps.db.logAiUsage(u);
  } catch (e) {
    if (e instanceof DbError && e.code === FK_VIOLATION) return;
    throw e;
  }
}

export function generateAnalysis(req: Request, deps: Deps, params: Params): Promise<Response> {
  // any non-provider failure (a DbError) becomes a generic JSON 500; provider failures never reach the guard
  return guarded('analysis.generate', () => generateAnalysisInner(req, deps, params));
}

async function generateAnalysisInner(req: Request, deps: Deps, params: Params): Promise<Response> {
  const refused = forbiddenOrigin(req);
  if (refused) return refused;
  const token = typeof params.token === 'string' && isTokenShaped(params.token) ? params.token : null;
  if (!token) return notFound();
  const row = await deps.db.getSubmissionByPublicToken(token);
  if (!row) return notFound();
  if (row.analysis) return reply(row.analysis_source, row.analysis);

  const template = () => reply('template', row.result_snapshot.analysis);
  const ai = deps.ai;
  if (!row.free_text || !ai) return template();
  if (!(await rateLimit(deps, req, 'ai', AI_LIMIT_PER_HOUR))) return template();

  // written in the language the reader is using now, which may differ from the one of the saved result
  const asked = new URL(req.url).searchParams.get('lang');
  const lang: Lang = asked === 'fr' || asked === 'en' ? asked : row.lang;
  const content = await loadContentCached(deps, row.quiz_id);
  const { profile, careers } = inLang(row.result_snapshot, content, lang);
  const input: AiInput = {
    lang,
    profile,
    topCareers: careers.slice(0, TOP_CAREERS),
    answersLabels: answersLabels({ ...row, lang }, content),
    freeText: redact(row.free_text),
  };

  if (!(await globalLimit(deps, 'ai'))) {
    await count(deps, req, 'ai_capped');
    return template();
  }

  // one generation per submission: a concurrent or repeated click loses the claim and gets the template
  if (!(await deps.db.claimAiGeneration(row.id, deps.now()))) return template();

  let result: Awaited<ReturnType<typeof ai.generate>>;
  try {
    result = await ai.generate(input);
  } catch (e) {
    // provider messages are fixed strings ('gemini: http 429', 'gemini: timeout', ...): never the key or response text
    console.error('[analysis.ai] failed:', safeReason(e));
    await logUsage(deps, { submission_id: row.id, model: ai.model, input_tokens: 0, output_tokens: 0, ok: false });
    await count(deps, req, 'ai_fallback');
    return template();
  }

  const sections: AnalysisSections = lang === row.lang ? result.sections : { ...result.sections, lang };
  await deps.db.saveAiAnalysis(row.id, sections);
  // the analysis is saved: usage logging is best-effort and must not turn this into a 500
  try {
    await logUsage(deps, {
      submission_id: row.id,
      model: result.model ?? ai.model,
      input_tokens: result.inputTokens,
      output_tokens: result.outputTokens,
      ok: true,
    });
  } catch {
    /* ignored */
  }
  await count(deps, req, 'ai_ok');
  return reply('ai', sections);
}
