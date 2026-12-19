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
  it('returns null for a chunked stream over the limit with no Content-Length', async () => {
    const enc = new TextEncoder();
    const chunk = enc.encode('a'.repeat(900));
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(enc.encode('{"x":"'));
        for (let i = 0; i < 5; i++) c.enqueue(chunk);
        c.enqueue(enc.encode('"}'));
        c.close();
      },
    });
    const req = new Request('http://x/', { method: 'POST', body, duplex: 'half' } as RequestInit);
    expect(req.headers.get('content-length')).toBeNull();
    expect(await readJson(req, 4000)).toBeNull();
  });
  it('parses the same chunked stream when under the limit', async () => {
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new TextEncoder().encode('{"x":'));
        c.enqueue(new TextEncoder().encode('1}'));
        c.close();
      },
    });
    const req = new Request('http://x/', { method: 'POST', body, duplex: 'half' } as RequestInit);
    expect(await readJson(req, 4000)).toEqual({ x: 1 });
  });
  it('parses a body of exactly maxBytes and rejects maxBytes + 1', async () => {
    const exact = JSON.stringify({ x: 'a'.repeat(100 - 8) });
    expect(new TextEncoder().encode(exact).length).toBe(100);
    expect(await readJson(post(exact), 100)).toEqual({ x: 'a'.repeat(92) });
    const over = JSON.stringify({ x: 'a'.repeat(100 - 7) });
    expect(new TextEncoder().encode(over).length).toBe(101);
    expect(await readJson(post(over), 100)).toBeNull();
  });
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
    expect(parseLang(new URL('http://x/?lang=en'))).toBe('en');
    expect(parseLang(new URL('http://x/?lang=de'))).toBe('fr');
    expect(parseLang(new URL('http://x/'))).toBe('fr');
  });
});

describe('rateLimit', () => {
  const deps = (): Deps => ({
    db: memoryDb(loadSeedContent()),
    ai: null,
    now: () => new Date(),
    env: {
      SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', AI_API_KEY: '', AI_PROVIDER: '', AI_MODEL: '', AI_ENABLED: '',
      RATE_LIMIT_SALT: 'salt', DEV: '', AI_FALLBACK_PROVIDER: '', AI_FALLBACK_API_KEY: '', AI_FALLBACK_MODEL: '',
    },
  });
  const req = (ip: string) => new Request('http://x/', { headers: { 'CF-Connecting-IP': ip } });
  it('allows 10, blocks the 11th, allows another IP', async () => {
    const d = deps();
    for (let i = 0; i < 10; i++) expect(await rateLimit(d, req('1.1.1.1'), 'submit', 10)).toBe(true);
    expect(await rateLimit(d, req('1.1.1.1'), 'submit', 10)).toBe(false);
    expect(await rateLimit(d, req('2.2.2.2'), 'submit', 10)).toBe(true);
  });
  it('isolates buckets for the same IP', async () => {
    const d = deps();
    expect(await rateLimit(d, req('3.3.3.3'), 'ai', 1)).toBe(true);
    expect(await rateLimit(d, req('3.3.3.3'), 'ai', 1)).toBe(false);
    expect(await rateLimit(d, req('3.3.3.3'), 'submit', 1)).toBe(true);
  });
  it('passes a 64-char hex key that does not contain the raw IP', async () => {
    const d = deps();
    const calls: [string, string, number][] = [];
    const orig = d.db.rateLimitHit.bind(d.db);
    d.db.rateLimitHit = async (b, k, w) => {
      calls.push([b, k, w]);
      return orig(b, k, w);
    };
    await rateLimit(d, req('203.0.113.77'), 'email', 5);
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe('email');
    expect(calls[0][1]).toMatch(/^[0-9a-f]{64}$/);
    expect(calls[0][1]).not.toContain('203.0.113.77');
    expect(calls[0][2]).toBe(3600);
  });
  it('throws when RATE_LIMIT_SALT is empty', async () => {
    const d = deps();
    d.env.RATE_LIMIT_SALT = '';
    await expect(rateLimit(d, req('1.1.1.1'), 'submit', 10)).rejects.toThrow(/RATE_LIMIT_SALT/);
  });
});
