import { afterEach, beforeEach, vi } from 'vitest';
import { resetMemos } from '../../src/server/memo';

beforeEach(() => {
  // the content/stats memo is module-level (per isolate): every test starts with it empty
  resetMemos();
  // handlers log failures (label + code only); keep expected-failure tests' output clean
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});
