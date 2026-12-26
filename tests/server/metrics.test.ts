import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { CLIENT_EVENTS, count } from '../../src/server/metrics';

it('only counts names that the database accepts and the page sends', () => {
  const sql = readFileSync('supabase/migrations/0006_metrics_retention.sql', 'utf8');
  const allowed = new RegExp(/name ~ '([^']+)'/.exec(sql)![1]);
  for (const n of [...CLIENT_EVENTS, 'ai_ok', 'ai_fallback', 'tool_ok', 'tool_fail', 'ai_capped']) expect(n).toMatch(allowed);
  const pages = ['public/index.html', 'public/app/fit.js', 'public/app/suivi.js', 'public/bilan.html', 'public/app/bilan.js'].map((f) => readFileSync(f, 'utf8')).join('\n');
  for (const n of CLIENT_EVENTS) expect(pages, n).toMatch(new RegExp(`['"]${n}['"]`));
});

it('counts nothing, on the server either, when the browser asks not to be tracked', async () => {
  const metricHit = vi.fn(async () => {});
  const deps = { db: { metricHit } } as never;
  for (const h of ['dnt', 'sec-gpc']) await count(deps, new Request('http://x', { headers: { [h]: '1' } }), 'tool_ok');
  expect(metricHit).not.toHaveBeenCalled();
  await count(deps, new Request('http://x'), 'tool_ok');
  expect(metricHit).toHaveBeenCalledOnce();
});
