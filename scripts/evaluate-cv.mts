// Runs each CV and ad of tests/eval/cv-cases.ts several times on the real model (free Workers AI allowance, wrangler logged in)
// and shows how much the score moves. Usage: npx tsx scripts/evaluate-cv.mts [runs, 3 by default] [--json file]
import { writeFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import '../public/outils/score.js';
import { matchCv, type AdReading, type CvMatch } from '../src/server/ai/cv-match';
import { makeWorkersAiProvider, type AiBinding } from '../src/server/ai/workers-ai';
import type { TaskRunner } from '../src/server/ai/task';
import { cvCases } from '../tests/eval/cv-cases';

const { score } = (globalThis as unknown as { Score: { score(x: object[]): number } }).Score;
const runs = Number(process.argv[2]) || 3;
const { env, dispose } = await getPlatformProxy<{ AI: AiBinding }>();
const ai = makeWorkersAiProvider(env.AI, '@cf/openai/gpt-oss-120b', 60_000);
let input = 0, output = 0;
const runner: TaskRunner = { model: ai.model, run: async (t) => { const r = await ai.run(t); input += r.inputTokens; output += r.outputTokens; return r; } };
const all = await Promise.all(cvCases.map(async (c) => {
  const rows: { score: number; ms: number; result: CvMatch; reading: AdReading }[] = [];
  let failed = 0;
  for (let k = 0; k < runs; k++) {
    const t = Date.now();
    try { const r = await matchCv(runner, c); rows.push({ ...r, score: score(r.result.requirements), ms: Date.now() - t }); } catch (e) { failed++; console.error(c.id, (e as Error).message); }
  }
  return { ...c, rows, failed };
}));
// the same reading again: what a person sees who corrects the CV and compares once more
const fixed = await Promise.all(all.filter((c) => c.rows[0]).map(async (c) => {
  try { return { id: c.id, first: c.rows[0].score, again: score((await matchCv(runner, { ...c, known: c.rows[0].reading })).result.requirements) }; } catch (e) { return { id: c.id, error: (e as Error).message }; }
}));
await dispose();
for (const c of all) {
  const s = c.rows.map((r) => r.score);
  console.log(`${s.every((x) => x >= c.min && x <= c.max) ? 'ok  ' : 'OUT '} ${c.id}: ${s.join(', ')} (expected ${c.min}-${c.max}), requirements ${c.rows.map((r) => r.result.requirements.length).join(', ')}, unproved ${c.rows.map((r) => r.result.requirements.filter((x) => x.unproved).length).join(', ')}, ${c.rows.map((r) => (r.ms / 1000).toFixed(0)).join(', ')} s, failed ${c.failed}`);
}
console.log('same list again:', JSON.stringify(fixed));
console.log(`tokens: ${input} in, ${output} out`);
const at = process.argv.indexOf('--json');
if (at > 0) writeFileSync(process.argv[at + 1], JSON.stringify(all, null, 1));
process.exit(0);
