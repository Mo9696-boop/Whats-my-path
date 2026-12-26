import type { AnalysisSections } from '../../engine/types';
import type { AiProvider } from './provider';
import type { TaskRunner } from './task';

// Local development only (makeAiProvider returns it only when DEV==='true'). Fixed output, no network.
// The opening carries markup on purpose: the front end must show it as plain text (R27).
const SECTIONS: AnalysisSections = {
  opening:
    'Fake personal analysis for local development. Markup such as <b>this</b> must appear as plain text, not bold.',
  strengths: 'Fake strengths section: your research description was received by the fake provider.',
  careerFit: 'Fake career-fit section: these sentences are fixed and do not depend on your answers.',
  challenge: 'Fake challenge section: nothing here was written by a real model.',
  nextSteps: ['Fake next step one.', 'Fake next step two.', 'Fake next step three.'],
};

export function makeFakeProvider(): AiProvider {
  return {
    name: 'fake',
    model: 'fake',
    async generate() {
      return { sections: structuredClone(SECTIONS), inputTokens: 0, outputTokens: 0 };
    },
  };
}

// One fixed answer per application tool, checked by the same validation as a real one.
const TOOL_SAMPLES: Record<string, unknown> = {
  readad: {
    is_ad: true, scam: false, role: 'Exemple de poste <b>fictif</b>', keywords: ['python', 'analyse'],
    requirements: [{ label: 'Exigence fictive', quote: 'profil', category: 'skills', essential: true }],
  },
  assesscv: { items: [{ n: 1, proof: 'citation absente du texte', status: 'covered', gap: '' }] },
  cvline: {
    versions: [
      { line: 'Pilotage fictif de [nombre] projets de recherche', angle: 'Gestion de projet' },
      { line: 'Analyse fictive de données pour éclairer une décision', angle: 'Analyse' },
    ],
    missing: ['Le nombre de projets suivis'],
  },
  cvcheck: { added: [[], []] },
  interview: {
    questions: Array.from({ length: 5 }, (_, i) => ({ question: `Question fictive ${i + 1} ?`, why: 'Raison fictive.', prepare: 'Préparation fictive.' })),
  },
};

export function makeFakeRunner(): TaskRunner {
  return {
    model: 'fake',
    async run(task) {
      return { value: task.parse.parse(structuredClone(TOOL_SAMPLES[task.name])), inputTokens: 0, outputTokens: 0 };
    },
  };
}
