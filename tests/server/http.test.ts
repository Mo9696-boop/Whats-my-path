import { describe, expect, it } from 'vitest';
import { error, json, parseLang, readJson } from '../../src/server/http';
import { isTokenShaped, newToken } from '../../src/server/tokens';
import { rateLimit } from '../../src/server/ratelimit';
import { memoryDb } from '../../src/server/memory-db';
import { loadSeedContent } from '../helpers/content';
import type { Deps } from '../../src/server/handlers/deps';

const post = (body: string) => new Request('http://x/', { method: 'POST', body });

describe('tokens', () => {
  it('generates unique, well-shaped tokens', () => {
    const set = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      const t = newToken();
      expect(isTokenShaped(t)).toBe(true);
      set.add(t);
    }
    expect(set.size).toBe(1000);
  });
  it('rejects malformed tokens', () => {
    expect(isTokenShaped('short')).toBe(false);
    expect(isTokenShaped('!'.repeat(43))).toBe(false);
  });
});

describe('readJson', () => {
  it('parses valid json', async () => expect(await readJson(post('{"a":1}'))).toEqual({ a: 1 }));
  it('returns null over the size limit', async () =>
    expect(await readJson(post(JSON.stringify({ x: 'a'.repeat(20_000) })))).toBeNull());
  it('returns null on invalid json', async () => expect(await readJson(post('{nope'))).toBeNull());
});

describe('json/error/parseLang', () => {
  it('sets cache headers', () => {
    expect(json({}).headers.get('cache-control')).toBe('no-store');
    expect(json({}, 200, 60).headers.get('cache-control')).toBe('public, max-age=60');
    expect(json({}).headers.get('content-type')).toBe('application/json; charset=utf-8');
  });
  it('error shape', async () => {
    const r = error('bad', 'Nope', 400);
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: { code: 'bad', message: 'Nope' } });
  });
  it('parseLang', () => {
    expect(parseLang(new URL('http://x/?lang=fr'))).toBe('fr');
    expect(parseLang(new URL('http://x/?lang=de'))).toBe('en');
    expect(parseLang(new URL('http://x/'))).toBe('en');
  });
});

describe('rateLimit', () => {
  const deps = (): Deps => ({
    db: memoryDb(loadSeedContent()),
    ai: null,
    now: () => new Date(),
    env: {
      SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', AI_API_KEY: '', AI_PROVIDER: '', AI_MODEL: '', AI_ENABLED: '',
      RATE_LIMIT_SALT: 'salt',
    },
  });
  const req = (ip: string) => new Request('http://x/', { headers: { 'CF-Connecting-IP': ip } });
  it('allows 10, blocks the 11th, allows another IP', async () => {
    const d = deps();
    for (let i = 0; i < 10; i++) expect(await rateLimit(d, req('1.1.1.1'), 'submit', 10)).toBe(true);
    expect(await rateLimit(d, req('1.1.1.1'), 'submit', 10)).toBe(false);
    expect(await rateLimit(d, req('2.2.2.2'), 'submit', 10)).toBe(true);
  });
});
