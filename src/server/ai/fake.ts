import type { AnalysisSections } from '../../engine/types';
import type { AiProvider } from './provider';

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
