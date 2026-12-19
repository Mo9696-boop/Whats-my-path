import { existsSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

describe('scaffold', () => {
  it('serves the app from public/index.html', () => {
    expect(existsSync('public/index.html')).toBe(true);
  });
});
