import { readFileSync } from 'node:fs';
import type { Content } from '../../src/engine/types';

const read = (p: string) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));

export function loadSeedContent(): Content {
  return {
    quiz: read('content/seed/quiz-diagnostic.json'),
    options: read('content/seed/options.json'),
    categories: read('content/seed/categories.json'),
    profileTypes: read('content/seed/profile_types.json'),
    careers: read('content/seed/careers.json'),
  };
}

export function loadCountries(): string[] {
  return read('content/countries.json');
}
