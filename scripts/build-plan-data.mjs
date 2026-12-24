// Writes content/seed/career-plan.json: what the 90-day plan takes from each sourced career page (content/careers).
// Job titles to search, employers, tasks of the post, one exercise, one common mistake. Nothing is written here by hand.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const EMPLOYER_MAX = 170, MISSION_MAX = 150;
const short = (list, max, n) => {
  const ok = list.filter((s) => s.length <= max);
  return (ok.length ? ok : [...list].sort((a, b) => a.length - b.length).slice(0, 1)).slice(0, n);
};
// « Cette semaine » is said by the page, not by a plan where the exercise has its own week
const exercise = (s) => s.replace(/^(Cette semaine|This week), /, '').replace(/^./, (c) => c.toUpperCase());

export function planData() {
  const out = {};
  for (const { id, published } of read('content/seed/careers.json')) {
    if (published === false) continue;
    const c = read(`content/careers/${id}.json`);
    const texts = (x) => ({ e: short(x.employers, EMPLOYER_MAX, 3), m: short(x.jobAd?.missions?.length ? x.jobAd.missions : x.week, MISSION_MAX, 4), x: exercise(x.thisWeek), p: x.pitfalls.slice(0, 3) });
    out[id] = { t: c.titles, ...(c.fr.salary?.items?.length ? { s: 1 } : {}), fr: texts(c.fr), en: texts(c.en) };
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = planData();
  writeFileSync(new URL('content/seed/career-plan.json', root), JSON.stringify(data) + '\n');
  console.log(`career-plan.json: ${Object.keys(data).length} careers`);
}
