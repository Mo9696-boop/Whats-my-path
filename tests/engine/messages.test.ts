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
const ctxOf = (id: string, title: string, lang: Lang): RoadmapContext => ({
  careers: [title], gaps: [], plans: [careerPlan(id, title, lang)!]
});

describe('messages to copy', () => {
  it('names the career in a clean sentence for every career', () => {
    for (const lang of ['fr', 'en'] as const) {
      for (const c of careers) {
        const m = messages(lang, ctxOf(c.id, c.title[lang], lang));
        expect(m, c.id).toHaveLength(4);
        for (const i of [0, 2]) expect(m[i], c.id).toMatch(lang === 'fr' ? /vers le métier (de |d')\S/ : /into the role of \S/);
        expect(m.join(' '), c.id).not.toMatch(/\((e|ne|trice|euse|se)\)|\{\w+\}| de [aeiouéèœ]|d'[^aeiouàâéèêîôûœh\s]/i);
      }
    }
  });

  it('presents the person by their own stage, and works without any career', () => {
    const first = (edu: Answers['edu']) => messages('fr', undefined, { ...answers, edu })[0];
    expect(first('ps')).toContain('Actuellement en thèse en sciences de la vie, je réfléchis');
    expect(first('pg')).toContain('Docteur en sciences de la vie, je réfléchis');
    expect(first('pd')).toContain('Postdoc en sciences de la vie, je réfléchis');
    expect(messages('en')[0]).toContain('With a PhD in life sciences, I am');
    expect(messages('en')).toHaveLength(4);
  });

  it('keeps the advice on the thank-you note out of the text to copy', () => {
    const s = buildRoadmap(answers, 'deep_scientist', 'fr').sections.find((x) => x.id === 'template-4')!;
    expect(s.items[0]).toContain('À adapter');
    expect(s.paragraphs.join(' ')).not.toContain('À adapter');
  });
});
