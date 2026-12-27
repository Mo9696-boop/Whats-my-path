// Writes content/seed/career-plan.json: what the 90-day plan takes from each sourced career page (content/careers).
// Job titles to search, employers, tasks of the post, one exercise, one common mistake. Nothing is written here by hand.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), 'utf8'));
const EMPLOYER_MAX = 170, MISSION_MAX = 150;
/** Names a company, not only a kind of employer: a capitalised word that does not open the line. */
const GENERIC = /^(CRO|PME|ESN|ETI|IA|CNRS|PhD|BPL|BPF|AMM|CEPS|RD|R&D|IT|SaaS|ADN|ARN|France|Paris|Europe|French|European|AI|NGO|SME|SMEs|CROs|CDMO|CDMOs|EdTech|GMP|GLP|HTA)$/;
const named = (s) => (s.slice(1).match(/(?<=[\s(«'’])[A-ZÉÈ][\w&’'éèêôû-]*/g) || []).some((w) => !GENERIC.test(w));
/** The employers a person checked for this career come first, two a line; otherwise the lines that name a company. */
const CHECKED = read('content/referentiels/employers.json');
const employers = (id, lines, lang) => {
  const c = CHECKED[id]?.employers ?? [], of = (x) => `${x.name} (${x[lang]})`;
  if (c.length) return [0, 2, 4].map((i) => c.slice(i, i + 2)).filter((x) => x.length).map((x) => `${x.map(of).join(', ')}.`);
  return short([...lines.filter(named), ...lines.filter((x) => !named(x))], EMPLOYER_MAX, 3);
};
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
    const texts = (x, l) => ({ e: employers(id, x.employers, l), m: short(x.jobAd?.missions?.length ? x.jobAd.missions : x.week, MISSION_MAX, 4), x: exercise(x.thisWeek), p: x.pitfalls.slice(0, 3) });
    out[id] = { t: c.titles, ...(c.fr.salary?.items?.length ? { s: 1 } : {}), fr: texts(c.fr, 'fr'), en: texts(c.en, 'en') };
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = planData();
  writeFileSync(new URL('content/seed/career-plan.json', root), JSON.stringify(data) + '\n');
  console.log(`career-plan.json: ${Object.keys(data).length} careers`);
}
