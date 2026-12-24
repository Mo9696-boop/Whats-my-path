import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    // the content is large: on a busy computer the first test of a file can need more than the default 5 s
    testTimeout: 20_000,
    setupFiles: ['tests/helpers/setup.ts'],
  },
});
