import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildRoadmap, type RoadmapContext } from '../../src/engine/roadmap';
import { careerPlan } from '../../src/engine/plan-data';
import type { Answers, Lang } from '../../src/engine/types';

const careers: { id: string; published: boolean; title: Record<Lang, string> }[] = JSON.parse(
  readFileSync(new URL('../../content/seed/careers.json', import.meta.url), 'utf8'),
).filter((c: { published: boolean }) => c.published);
const answers: Answers = {
  location: 'FR', edu: 'pg', field: 'life_sci', goals: ['industry'], cats: ['bench'], values: ['impact'], workstyle: 'independent', risk: 'stable',
};
const messages = (lang: Lang, ctx?: RoadmapContext, a = answers) =>
  buildRoadmap(a, 'deep_scientist', lang, ctx).sections.filter((s) => /^template-\d$/.test(s.id)).map((s) => s.paragraphs.join('\n\n'));
const ctxOf = (id: string, title: string, lang: Lang, askGap?: string): RoadmapContext => ({
  careers: [title], gaps: [], plans: [careerPlan(id, title, lang)!], ...(askGap ? { askGap } : {}),
});

describe('messages to copy', () => {
  it('quotes a real task of every career, and leaves no form marks in a sentence sent to a person', () => {
    for (const lang of ['fr', 'en'] as const) {
      for (const c of careers) {
        const m = messages(lang, ctxOf(c.id, c.title[lang], lang));
        const missions = careerPlan(c.id, '', lang)!.missions;
        const quoted = /[«“]\u00a0?(.+?)\u00a0?[»”]/.exec(m[0])?.[1];
        expect(missions, c.id).toContain(`${quoted}.`);
        expect(m.join(' '), c.id).not.toMatch(/\((e|ne|trice|euse|se)\)/);
        expect(m.join(' '), c.id).not.toMatch(/\{\w+\}/);
      }
    }
  });

  it('asks about the skill the person lacks, or something else when none is known', () => {
    const c = careers.find((x) => x.id === 'bioproduction-engineer')!;
    const gap = messages('fr', ctxOf(c.id, c.title.fr, 'fr', 'Techniques analytiques (chromatographie, spectrométrie)'))[1];
    expect(gap).toContain('il me manque ceci\u00a0: techniques analytiques. ');
    expect(gap).toContain('«\u00a0avant\u00a0»');
    const none = messages('fr', ctxOf(c.id, c.title.fr, 'fr'))[1];
    expect(none).toContain('que regarderiez-vous en premier');
    expect(none).not.toContain('«\u00a0avant\u00a0»');
  });

  it('presents the person by their own stage, and works without any career', () => {
    expect(messages('fr', undefined, { ...answers, edu: 'ps' })[0]).toContain('Je prépare une thèse en sciences de la vie et');
    expect(messages('fr', undefined, { ...answers, edu: 'pd' })[0]).toContain('Je suis postdoc en sciences de la vie et');
    expect(messages('en')[0]).toContain('I have a PhD in life sciences and');
    expect(messages('en')).toHaveLength(4);
  });
});
