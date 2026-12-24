import { afterEach, beforeEach, vi } from 'vitest';
import { resetMemos } from '../../src/server/memo';
import { resetRefusals } from '../../src/server/ratelimit';

beforeEach(() => {
  // the content/stats memo is module-level (per isolate): every test starts with it empty
  resetMemos();
  resetRefusals();
  // handlers log failures (label + code only); keep expected-failure tests' output clean
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});
