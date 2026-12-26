import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { offers, resetOffers } from '../../src/server/handlers/offers';
import { memoryDb } from '../../src/server/memory-db';
import { resetRefusals } from '../../src/server/ratelimit';
import { loadSeedContent } from '../helpers/content';

// Made-up offers: nothing here has been checked against the live France Travail service, which needs their approval.
const fixture = JSON.parse(readFileSync('tests/fixtures/open-services.json', 'utf8')).offers;
const depsOf = (env: object) => ({ db: memoryDb(loadSeedContent()), ai: null, env: { RATE_LIMIT_SALT: 'x', ...env }, now: () => new Date('2026-12-26T10:00:00Z') }) as never;
const keys = { FT_CLIENT_ID: 'id', FT_CLIENT_SECRET: 'secret-value' };
const ask = (q: string, d: never) => offers(new Request(`http://x/api/offers?${q}`), d);
beforeEach(() => { resetOffers(); resetRefusals(); });
afterEach(() => vi.unstubAllGlobals());

it('says offers are not available without an approved access, and calls nobody', async () => {
  const f = vi.fn(); vi.stubGlobal('fetch', f);
  const r = await ask('career=data-scientist', depsOf({}));
  expect([r.status, await r.json()]).toEqual([200, { available: false }]);
  expect(f).not.toHaveBeenCalled();
});

it('refuses an unknown career or filter', async () => {
  for (const q of ['', 'career=toString', 'career=data-scientist&dep=69%26x', 'career=data-scientist&exp=9', 'career=data-scientist&contract=XXX']) expect((await ask(q, depsOf(keys))).status, q).toBe(400);
});

it('gives offers with missing values as missing, asks once, and never shows the secret', async () => {
  const f = vi.fn(async (url: string) => (url.includes('access_token') ? Response.json({ access_token: 'tok', expires_in: 1500 }) : new Response(JSON.stringify(fixture), { status: 206, headers: { 'content-range': 'offres 0-2/42' } })));
  vi.stubGlobal('fetch', f);
  const d = depsOf(keys), text = await (await ask('career=data-scientist&dep=69&exp=1&contract=CDI', d)).text(), r = JSON.parse(text);
  expect(r).toMatchObject({ available: true, total: 42, fetched: '2026-12-26T10:00:00.000Z' });
  expect(r.offers).toHaveLength(2);
  expect(r.offers[0]).toEqual({ id: '000FICT', title: 'Offre fictive', employer: 'ENTREPRISE FICTIVE', place: '69 - LYON', date: '2026-12-20', contract: 'CDI', experience: '2 ans', salary: null, text: 'Texte fictif', url: 'https://candidat.francetravail.fr/offres/recherche/detail/000FICT' });
  expect(r.offers[1]).toMatchObject({ employer: null, place: null, date: null, salary: null });
  expect(text).not.toMatch(/secret-value|tok"/);
  const asked = new URL(f.mock.calls[1][0]).searchParams;
  expect([asked.get('departement'), asked.get('experience'), asked.get('typeContrat')]).toEqual(['69', '1', 'CDI']);
  await ask('career=data-scientist&dep=69&exp=1&contract=CDI', d);
  expect(f).toHaveBeenCalledTimes(2);
});

it('answers with an error, not an empty list, when the service is down', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  expect((await ask('career=data-scientist', depsOf(keys))).status).toBe(500);
});
