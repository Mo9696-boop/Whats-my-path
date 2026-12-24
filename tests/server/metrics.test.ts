import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { CLIENT_EVENTS } from '../../src/server/metrics';

it('only counts names that the database accepts and the page sends', () => {
  const sql = readFileSync('supabase/migrations/0006_metrics_retention.sql', 'utf8');
  const allowed = new RegExp(/name ~ '([^']+)'/.exec(sql)![1]);
  for (const n of [...CLIENT_EVENTS, 'ai_ok', 'ai_fallback', 'tool_ok', 'tool_fail', 'ai_capped']) expect(n).toMatch(allowed);
  const pages = ['public/index.html', 'public/app/fit.js', 'public/app/suivi.js'].map((f) => readFileSync(f, 'utf8')).join('\n');
  for (const n of CLIENT_EVENTS) expect(pages, n).toContain(`'${n}'`);
});
