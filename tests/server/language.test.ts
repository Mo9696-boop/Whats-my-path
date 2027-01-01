import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isIn } from '../../src/server/ai/language';
import { cvLineTask, interviewTask } from '../../src/server/ai/tool-tasks';
import { readAdTask } from '../../src/server/ai/cv-match';
import { sectionsIn } from '../../src/server/ai/gemini';

const sheet = JSON.parse(readFileSync('public/metiers/data/ai-engineer.json', 'utf8'));
const EN = 'Look in your experience for a time when you optimised a protocol, then describe how you would apply the same steps to the instrument.';
const FR = "Cherchez dans votre parcours des moments où vous avez optimisé des protocoles, puis décrivez comment vous appliqueriez les mêmes principes à l'instrument.";

describe('isIn', () => {
  it('tells French from English, whole or in part', () => {
    expect(isIn('en', EN)).toBe(true);
    expect(isIn('fr', FR)).toBe(true);
    expect(isIn('en', FR)).toBe(false);
    expect(isIn('fr', EN)).toBe(false);
    expect(isIn('en', `${EN} ${FR}`)).toBe(false);
  });
  it('accepts borrowed terms, quotes and texts too short to tell', () => {
    expect(isIn('fr', 'Vous avez mené une « proof of concept and state of the art » avec un industriel.')).toBe(true);
    expect(isIn('fr', 'Décrivez le proof of concept que vous avez mené avec votre équipe.')).toBe(true);
    expect(isIn('en', 'Your CV shows "analyse des données de la cohorte"; the ad asks for Minitab.')).toBe(true);
    expect(isIn('en', 'Python')).toBe(true);
  });
  it('agrees with every career page, in both languages', () => {
    for (const lang of ['fr', 'en'] as const) for (const s of [sheet[lang].summary, ...sheet[lang].missions, ...sheet[lang].pitfalls]) expect([s, isIn(lang, s)]).toEqual([s, true]);
  });
});

describe('answers in the wrong language', () => {
  const q = (prepare: string) => ({ question: 'How would you commission the instrument?', why: 'The recruiter checks that you know the method.', prepare });
  const interview = interviewTask({ lang: 'en', sheet, profile: '' });
  it('drops an interview question with a French part, and refuses an answer with too few left', () => {
    expect(interview.parse.parse({ questions: [q(FR), ...Array(5).fill(q(EN))] }).questions).toHaveLength(5);
    expect(interview.parse.safeParse({ questions: Array(6).fill(q(FR)) }).success).toBe(false);
  });
  it('refuses CV lines, ad requirements and an analysis in the other language', () => {
    const line = 'Conduite de trois projets de recherche sur les polymères';
    expect(cvLineTask({ lang: 'en', line, target: '' }).parse.safeParse({ versions: [{ line, angle: 'Gestion de projet' }], missing: [] }).success).toBe(false);
    expect(cvLineTask({ lang: 'fr', line, target: '' }).parse.safeParse({ versions: [{ line, angle: 'Gestion de projet' }], missing: [] }).success).toBe(true);
    const ad = 'Maîtrise de la rhéologie et rédaction des rapports';
    const reading = { is_ad: true, scam: false, role: 'x', keywords: [], requirements: [{ label: ad, quote: ad, category: 'skills', essential: true }] };
    expect(readAdTask({ lang: 'en', ad }).parse.safeParse(reading).success).toBe(false);
    expect(readAdTask({ lang: 'fr', ad }).parse.safeParse(reading).success).toBe(true);
    const sections = { opening: EN, strengths: EN, careerFit: EN, challenge: EN, nextSteps: [EN, FR] };
    expect(sectionsIn('en').safeParse(sections).success).toBe(false);
  });
  it('gives the model no French example when the answer must be in English', () => {
    for (const t of [interview, cvLineTask({ lang: 'en', line: 'Supervision of an intern for six months', target: '' })]) expect(t.system).not.toMatch(/Cherchez|votre|Conduite|garantissant|nombre de|\bvous\b/);
  });
});
