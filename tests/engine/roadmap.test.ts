import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildRoadmap, rhythmOf, roadmapToText } from '../../src/engine/roadmap';
import type { Answers, Lang, Roadmap, Timeline } from '../../src/engine/types';

const read = (p: string) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
const sets: (Answers & { id: string })[] = read('tests/fixtures/answer-sets.json');
const legacy: { id: string; profileId: string }[] = read('tests/fixtures/legacy.json');
const textFr = read('content/text/fr/roadmap.json');
const textEn = read('content/text/en/roadmap.json');

const strings = (r: Roadmap) => r.sections.flatMap((s) => [s.id, s.title, ...s.paragraphs, ...s.items]);
const HTML = /<\/?[a-z!]|&(lt|gt|amp|quot|nbsp|#\d+|#x[0-9a-f]+);/i;
const TIMELINES: (Timeline | undefined)[] = ['gt18', 'm6_18', 'lt6', 'done', undefined];
const LANGS: Lang[] = ['fr', 'en'];
const PART_IDS = ['your-rhythm', 'before-week-1', 'month-1', 'month-2', 'month-3', 'templates'];

const profileOf = (id: string) => legacy.find((l) => l.id === id)!.profileId;
const build = (set: Answers & { id: string }, patch: Partial<Answers>, lang: Lang) => {
  const { id, ...answers } = set;
  return buildRoadmap({ ...answers, ...patch }, profileOf(id), lang);
};
const partIds = (r: Roadmap) => r.sections.filter((s) => /^\d+\s*—/.test(s.title)).map((s) => s.id);
const allStrings = (x: unknown): string[] =>
  typeof x === 'string' ? [x] : Array.isArray(x) ? x.flatMap(allStrings) : x && typeof x === 'object' ? Object.values(x).flatMap(allStrings) : [];

// A PhD student in France: every French anchor applies.
const frPhd: Answers = {
  location: 'FR', edu: 'ps', field: 'life_sci', satisfaction: 'excited',
  goals: ['rd', 'industry'], cats: ['bench'], values: ['impact'], workstyle: 'independent', risk: 'stable',
};
const FR_ANCHORS = [/\bABG\b/, /\bApec\b/, /France Travail/, /\bARE\b/, /CIFRE/, /Doctoriales/, /ADUM/, /recherche d'emploi ou création d'entreprise/];

describe('rhythmOf', () => {
  it('picks the rhythm from the timeline, with the m6_18 default for old answers', () => {
    expect(rhythmOf({ timeline: 'gt18' })).toBe('explore');
    expect(rhythmOf({ timeline: 'm6_18' })).toBe('prepare');
    expect(rhythmOf({ timeline: 'lt6' })).toBe('active');
    expect(rhythmOf({ timeline: 'done' })).toBe('active');
    expect(rhythmOf({})).toBe('prepare');
  });
});

describe('buildRoadmap', () => {
  it('has 12 fixtures', () => expect(sets.length).toBe(12));

  for (const set of sets) {
    it(`${set.id}: every timeline and language resolves cleanly, with the same section ids in fr and en`, () => {
      for (const timeline of TIMELINES) {
        const en = build(set, { timeline }, 'en');
        const fr = build(set, { timeline }, 'fr');
        expect(partIds(en)).toEqual(PART_IDS);
        expect(fr.sections.map((x) => x.id)).toEqual(en.sections.map((x) => x.id));
        for (const s of [...strings(en), ...strings(fr)]) {
          expect(s).not.toMatch(HTML);
          expect(s).not.toMatch(/\{\w+\}|\$\{/);
        }
        expect(roadmapToText(fr)).toMatch(/Semaine/);
        expect(roadmapToText(fr)).not.toBe(roadmapToText(en));
      }
    });
  }

  it('names the rhythm and why in the title and intro', () => {
    const cases: [Timeline, string, string, string][] = [
      ['gt18', 'Exploration, environ 2 h par semaine', 'Exploration, about 2 hours a week', 'plus de 18 mois'],
      ['m6_18', 'Préparation, environ 4 h par semaine', 'Preparation, about 4 hours a week', '6 à 18 mois'],
      ['lt6', 'Recherche active, environ 5 h par semaine', 'Active search, about 5 hours a week', 'moins de 6 mois'],
      ['done', 'Recherche active, environ 5 h par semaine', 'Active search, about 5 hours a week', 'disponible dès maintenant'],
    ];
    for (const [timeline, frTitle, enTitle, why] of cases) {
      const fr = buildRoadmap({ ...frPhd, timeline }, 'deep_scientist', 'fr').sections[0];
      const en = buildRoadmap({ ...frPhd, timeline }, 'deep_scientist', 'en').sections[0];
      expect(fr.paragraphs[0]).toBe(`**${frTitle}**`);
      expect(en.paragraphs[0]).toBe(`**${enTitle}**`);
      expect(fr.paragraphs[1]).toContain(why);
    }
  });

  it('gives each rhythm its own plan: 1, 2 or 3 blocks a week', () => {
    const blocks = (r: Roadmap) => r.sections.filter((s) => /^week-1-hour-\d+$/.test(s.id)).length;
    const explore = buildRoadmap({ ...frPhd, timeline: 'gt18' }, 'deep_scientist', 'fr');
    const prepare = buildRoadmap({ ...frPhd, timeline: 'm6_18' }, 'deep_scientist', 'fr');
    const active = buildRoadmap({ ...frPhd, timeline: 'lt6' }, 'deep_scientist', 'fr');
    expect([blocks(explore), blocks(prepare), blocks(active)]).toEqual([1, 2, 3]);
    const weekTitles = (r: Roadmap) => r.sections.filter((s) => /^week-\d+$/.test(s.id)).map((s) => s.title);
    expect(weekTitles(explore)).toHaveLength(12);
    expect(new Set([...weekTitles(explore), ...weekTitles(prepare), ...weekTitles(active)]).size).toBe(36);
    // The thesis-writing note only applies to PhD students in active search.
    expect(active.sections[0].paragraphs.join(' ')).toMatch(/rédigez encore votre thèse/);
    expect(prepare.sections[0].paragraphs.join(' ')).not.toMatch(/rédigez encore votre thèse/);
  });

  it('keeps active search doable: a few actions per theme, no timetable, two applications a week', () => {
    for (const lang of LANGS) {
      const ctx = { careers: ['UX Researcher', 'Data analyst'], gaps: ['SQL', 'Figma'] };
      const r = buildRoadmap({ ...frPhd, timeline: 'lt6' }, 'deep_scientist', lang, ctx);
      const sessions = r.sections.filter((s) => /^week-\d+-hour-\d$/.test(s.id));
      expect(sessions).toHaveLength(36);
      for (const s of sessions) {
        expect(s.items.length, s.id).toBeGreaterThanOrEqual(1);
        expect(s.items.length, s.id).toBeLessThanOrEqual(3);
      }
      const text = roadmapToText(r);
      expect(text).not.toMatch(/\d\d:\d\d|1 à 3 h|1 to 3 hours|chaque jour|every day|\bdemain\b|\btomorrow\b/i);
      for (const m of text.matchAll(/(\d+) (?:candidatures|applications)\b/g)) expect(Number(m[1]), m[0]).toBeLessThanOrEqual(2);
    }
  });

  it('names the careers of the result and the missing skills, and does without them when there are none', () => {
    const week = (r: Roadmap, id: string) => r.sections.find((s) => s.id === id)!.items.join(' ');
    const a = { ...frPhd, timeline: 'lt6' as const };
    const withCtx = buildRoadmap(a, 'deep_scientist', 'en', { careers: ['UX Researcher', 'Data analyst'], gaps: ['SQL', 'Figma'] });
    expect(week(withCtx, 'week-1-hour-1')).toContain('“UX Researcher”, “Data analyst”');
    expect(week(withCtx, 'week-2-hour-2')).toContain('“UX Researcher”, you still lack: SQL, Figma');
    const without = buildRoadmap(a, 'deep_scientist', 'en');
    expect(week(without, 'week-1-hour-1')).toContain('roles such as');
    expect(week(without, 'week-2-hour-2')).not.toContain('you still lack');
  });

  it('anchors the plan in France for people located in France', () => {
    for (const timeline of ['gt18', 'm6_18', 'lt6'] as Timeline[]) {
      for (const lang of LANGS) {
        const text = roadmapToText(buildRoadmap({ ...frPhd, timeline }, 'deep_scientist', lang));
        for (const a of FR_ANCHORS) expect(text, `${timeline} ${lang} ${a}`).toMatch(a);
      }
    }
    const fr = buildRoadmap({ ...frPhd, timeline: 'm6_18' }, 'deep_scientist', 'fr');
    expect(fr.sections.find((s) => s.id === 'resources')!.title).toBe('Ressources gratuites à connaître en France');
    // the tax argument for « jeunes docteurs » was abolished by the 2025 finance law (BOI-RES-BIC-000017-20250813)
    for (const lang of LANGS) expect(readFileSync(`content/text/${lang}/roadmap.json`, 'utf8')).not.toMatch(/jeunes docteurs|\bCIR\b/);
    // every legal line names its source and the month it was checked
    for (const lang of LANGS) for (const r of (JSON.parse(readFileSync(`content/text/${lang}/roadmap.json`, 'utf8')) as { resources: { text: string }[] }).resources)
      if (/ARE\b|après un master, la CIFRE|a CIFRE lets|création d'entreprise/.test(r.text)) expect(r.text).toMatch(/service-public\.gouv\.fr|anrt\.asso\.fr/);
    // The residence permit is phrased conditionally: nationality is never asked.
    expect(roadmapToText(fr)).toContain('Si vous avez besoin d\'un titre de séjour');
  });

  it('never shows an academic route, even for answers stored with the retired academic goals', () => {
    for (const lang of LANGS) {
      for (const location of ['FR', 'DE']) {
        const stored = { ...frPhd, location, goals: ['academia', 'postdoc', 'phd', 'rd'] };
        const r = buildRoadmap(stored, 'deep_scientist', lang);
        expect(r).toEqual(buildRoadmap({ ...frPhd, location, goals: ['rd'] }, 'deep_scientist', lang));
        const text = roadmapToText(r);
        for (const a of [/\bCNU\b/, /Galaxie/, /Inserm/, /\bITRF\b/, /\bATER\b/, /concours/i, /postdoc stratégique|strategic postdoc/i, /voie académique|academic track/i]) {
          expect(text, `${lang} ${location} ${a}`).not.toMatch(a);
        }
      }
    }
  });

  it('uses a generic variant, with no French anchors, everywhere else', () => {
    for (const set of sets.filter((s) => s.location !== 'FR')) {
      for (const timeline of TIMELINES) {
        for (const lang of LANGS) {
          const text = roadmapToText(build(set, { timeline }, lang));
          for (const a of FR_ANCHORS) expect(text, `${set.id} ${timeline} ${lang} ${a}`).not.toMatch(a);
        }
      }
    }
    const de = roadmapToText(buildRoadmap({ ...frPhd, location: 'DE' }, 'deep_scientist', 'en'));
    expect(de).toMatch(/EURAXESS/);
    expect(de).toMatch(/If you need a visa or residence permit/);
  });
});

describe('roadmap copy', () => {
  it('states no unsourced percentages or multipliers', () => {
    const NUMBER_CLAIM = /\d[\s\u00a0]*(%|fois\b|times\b|x\b)/i;
    for (const s of [...allStrings(textFr), ...allStrings(textEn)]) expect(s).not.toMatch(NUMBER_CLAIM);
    for (const set of sets) {
      for (const timeline of TIMELINES) {
        for (const lang of LANGS) expect(roadmapToText(build(set, { timeline }, lang))).not.toMatch(NUMBER_CLAIM);
      }
    }
  });

  it('mirrors French and English key for key, with the same conditions', () => {
    const shape = (x: unknown, key = ''): unknown => {
      if (key === 'when' || key === 'goal') return x;
      if (typeof x === 'string') return 'text';
      if (Array.isArray(x)) return x.map((v) => shape(v));
      if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, shape(v, k)]));
      return x;
    };
    expect(shape(textFr)).toEqual(shape(textEn));
  });

  it('keeps the same placeholders in French and English', () => {
    const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    const fr = allStrings(textFr);
    const en = allStrings(textEn);
    expect(fr.length).toBe(en.length);
    fr.forEach((s, i) => expect(placeholders(s), s).toEqual(placeholders(en[i])));
  });

  it('follows French typography: no-break space before ; : ! ? and inside « », no point médian', () => {
    for (const s of allStrings(textFr)) {
      expect(s, s).not.toMatch(/[^\u00a0][;!?]|[^\u00a0\d]:/);
      expect(s, s).not.toMatch(/« | »|«[^\u00a0]|[^\u00a0]»/);
      expect(s, s).not.toMatch(/\p{Ll}·\p{Ll}/u);
    }
  });

  it('speaks in the first person singular, never « nous »', () => {
    for (const s of allStrings(textFr)) expect(s, s).not.toMatch(/\b[Nn]ous (proposons|conseillons|recommandons)\b/);
  });
});

describe('the plan of a master\'s student or graduate', () => {
  it.each(['ms', 'mg'] as const)('%s: never speaks to a doctor, in any rhythm, in or out of France', (edu) => {
    for (const set of sets) for (const timeline of TIMELINES) for (const location of ['FR', 'DE'])
      for (const [lang, phd] of [['fr', /directeur de thèse|école doctorale|docteurs|votre thèse|après le doctorat|ABG/i], ['en', /your supervisor|doctoral school|\bPhDs\b|your thesis|after the PhD|\bABG\b/i]] as const)
        for (const s of strings(build(set, { edu, timeline, location }, lang))) expect(s, s).not.toMatch(phd);
  });
});

describe('roadmapToText', () => {
  it('joins titles, paragraphs and items, drops ** and collapses whitespace', () => {
    const r: Roadmap = {
      sections: [
        { id: 'a', title: 'T1', paragraphs: ['**Bold** text', 'line\n\nbreak'], items: ['x\ty'] },
        { id: 'b', title: 'T2', paragraphs: [], items: ['  z  '] },
      ],
    };
    expect(roadmapToText(r)).toBe('T1 Bold text line break x y T2 z');
  });
});
