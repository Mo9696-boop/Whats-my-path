// Runs the evaluation cases of tests/eval against the engine: npx tsx scripts/evaluate.mts [--json file]
// The cases were written without access to the engine or its ratings (docs/evaluation.md). The held-out set prints
// totals only, so that nobody tunes the engine on it; pass --show-heldout once the engine is final.
import { readFileSync, writeFileSync } from 'node:fs';
import { evaluate, type Case } from '../tests/eval/evaluate';

const load = (f: string) => JSON.parse(readFileSync(new URL(`../tests/eval/${f}`, import.meta.url), 'utf8')) as Case[];
const show = process.argv.includes('--show-heldout');
const out: Record<string, unknown> = {};
for (const [name, file] of [['working', 'cases-working.json'], ['held-out', 'cases-heldout.json']] as const) {
  const r = evaluate(load(file));
  out[name] = r;
  console.log(`\n${name}: ${r.cases.length} cases`);
  for (const [k, v] of Object.entries(r.totals)) console.log(`  ${k}: ${v}`);
  if (name === 'working' || show) for (const c of r.cases) console.log(`  ${c.id} ${c.title}\n     top5 ${c.top5.join(', ')}${c.failures.length ? '\n     FAIL ' + c.failures.join('\n     FAIL ') : ''}`);
}
const i = process.argv.indexOf('--json');
if (i > 0) writeFileSync(process.argv[i + 1], JSON.stringify(out, null, 1));
