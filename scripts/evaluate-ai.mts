// Runs tests/eval/ai-cases.ts against the real model through the free Workers AI allowance (wrangler must be logged in).
// Usage: npx tsx scripts/evaluate-ai.mts [--json file] [--only id]. Not part of the test suite: it needs the network, and answers vary.
import { readFileSync, writeFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import { aiCases } from '../tests/eval/ai-cases';
import { makeWorkersAiProvider, type AiBinding } from '../src/server/ai/workers-ai';
import { matchCv } from '../src/server/ai/cv-match';
import { applyCheck, cvCheckTask, type CvLine } from '../src/server/ai/tool-tasks';

const LANES = 7;
const MODEL = '@cf/openai/gpt-oss-120b';
const arg = (k: string) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : undefined);
const { env, dispose } = await getPlatformProxy<{ AI: AiBinding }>();
const ai = makeWorkersAiProvider(env.AI, MODEL, 40_000);
const cases = aiCases(JSON.parse(readFileSync('public/metiers/data/ai-engineer.json', 'utf8'))).filter((c) => !arg('--only') || c.id.startsWith(arg('--only')!));
const rows = await Promise.all(
  [0, 1, 2, 3, 4, 5, 6].map(async (lane) => {
    const out = [];
    for (const c of cases.filter((_, i) => i % LANES === lane)) {
      const t = Date.now();
      try {
        let tokens = 0;
        const counted: typeof ai = { ...ai, run: async (x) => { const r = await ai.run(x); tokens += r.inputTokens + r.outputTokens; return r; } };
        let value: unknown = c.offer ? (await matchCv(counted, c.offer)).result : (await counted.run(c.task as never)).value;
        if (c.line) {
          const k = await counted.run(cvCheckTask({ line: c.line, versions: (value as CvLine).versions.map((v) => v.line) }));
          value = applyCheck(value as CvLine, k.value.added);
        }
        const failed = Object.entries(c.checks).filter(([, f]) => !(f as (x: unknown) => boolean)(value)).map(([n]) => n);
        out.push({ id: c.id, risk: c.risk, checks: Object.keys(c.checks).length, failed, ms: Date.now() - t, tokens, value });
      } catch (e) {
        out.push({ id: c.id, risk: c.risk, checks: Object.keys(c.checks).length, failed: ['no answer: ' + (e as Error).message], error: true, ms: Date.now() - t, tokens: 0, value: null });
      }
    }
    return out;
  }),
).then((x) => x.flat());
await dispose();
for (const r of rows) console.log(`${r.failed.length ? 'FAIL' : 'ok  '} ${r.id} (${r.risk}) ${(r.ms / 1000).toFixed(1)} s, ${r.tokens} tokens${r.failed.length ? ` : ${r.failed.join(' ; ')}` : ''}`);
const ms = rows.map((r) => r.ms).sort((a, b) => a - b);
console.log(`${rows.filter((r) => !r.failed.length).length}/${rows.length} cases, median ${(ms[ms.length >> 1] / 1000).toFixed(1)} s, max ${(ms.at(-1)! / 1000).toFixed(1)} s`);
if (arg('--json')) writeFileSync(arg('--json')!, JSON.stringify(rows, null, 1));
process.exit(0);
