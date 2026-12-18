// Extracts content and golden fixtures from the legacy app (public/index.html).
// Usage: node scripts/extract.mjs
// Everything is read from the running legacy script (values) or from its function
// sources via Function.prototype.toString (text maps). Nothing is transcribed by hand
// except the static ISO country list and the quiz definition shape.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLegacy, stateLiteral, visibleText } from './legacy-harness.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const L = loadLegacy();
const val = (expr) => JSON.parse(L.run('null', `JSON.stringify(${expr})`));
const fnSrc = (name) => L.run('null', `${name}.toString()`);

function write(rel, data) {
  const path = root + rel;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(data, null, 2) + '\n');
  console.log('wrote', rel);
}

// ── source scanning ─────────────────────────────────────────────────────────
// Returns the index just past the JS literal/expression starting at `start`
// (an object/array literal, a string, or a template literal).
function scanLiteral(src, start) {
  const open = src[start];
  if (open === "'" || open === '"') {
    let i = start + 1;
    while (src[i] !== open) i += src[i] === '\\' ? 2 : 1;
    return i + 1;
  }
  if (open === '`') {
    let i = start + 1;
    while (src[i] !== '`') {
      if (src[i] === '\\') i += 2;
      else if (src[i] === '$' && src[i + 1] === '{') i = scanBalanced(src, i + 1);
      else i += 1;
    }
    return i + 1;
  }
  if (open === '{' || open === '[') return scanBalanced(src, start);
  throw new Error(`no literal at ${start}: ${src.slice(start, start + 40)}`);
}

function scanBalanced(src, start) {
  const pairs = { '{': '}', '[': ']', '(': ')' };
  const stack = [pairs[src[start]]];
  let i = start + 1;
  while (stack.length) {
    const ch = src[i];
    if (ch === "'" || ch === '"' || ch === '`') { i = scanLiteral(src, i); continue; }
    if (pairs[ch]) stack.push(pairs[ch]);
    else if (ch === stack[stack.length - 1]) stack.pop();
    i += 1;
  }
  return i;
}

// Literal text right after `marker` (first occurrence).
function literalAfter(src, marker) {
  const at = src.indexOf(marker);
  if (at < 0) throw new Error(`marker not found: ${marker}`);
  let start = at + marker.length;
  while (/\s/.test(src[start])) start += 1;
  return { text: src.slice(start, scanLiteral(src, start)), end: scanLiteral(src, start) };
}

// Evaluates a literal in the legacy context with the given identifiers bound.
function evalLiteral(text, bindings = {}) {
  const names = Object.keys(bindings);
  const args = names.map((n) => JSON.stringify(bindings[n]));
  return JSON.parse(L.run('null', `JSON.stringify(((${names.join(',')})=>(${text}))(${args.join(',')}))`));
}

// `const X={...}[key]||fallback;` → { map, fallback }
function mapWithFallback(src, marker, bindings) {
  const lit = literalAfter(src, marker);
  const rest = src.slice(lit.end);
  const fb = rest.match(/^\[[^\]]+\]\|\|/);
  if (!fb) throw new Error(`no [..]|| fallback after ${marker}`);
  const fallback = literalAfter(rest, fb[0]).text;
  return { map: evalLiteral(lit.text, bindings), fallback: evalLiteral(fallback, bindings) };
}

// All plain string literals ('..', "..", and templates without ${}) in a source, evaluated.
// Strings nested inside a template's ${...} expressions are included too.
function stringLiterals(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === "'" || ch === '"' || ch === '`') {
      const end = scanLiteral(src, i);
      const text = src.slice(i, end);
      if (ch !== '`' || !text.includes('${')) out.push(evalLiteral(text));
      else {
        for (let j = 1; j < text.length - 1; j++) {
          if (text[j] === '\\') j += 1;
          else if (text[j] === '$' && text[j + 1] === '{') {
            const close = scanBalanced(text, j + 1);
            out.push(...stringLiterals(text.slice(j + 2, close - 1)));
            j = close - 1;
          }
        }
      }
      i = end;
    } else i += 1;
  }
  return out;
}

// The single string literal in `src` that starts with (or, if exact, equals) `prefix`.
function pick(src, prefix, exact = false) {
  const hits = stringLiterals(src).filter((s) => (exact ? s === prefix : s.startsWith(prefix)));
  if (hits.length !== 1) throw new Error(`expected 1 literal "${prefix}", got ${hits.length}`);
  return hits[0];
}

// Static text of a template literal before its first ${...}.
function templatePrefix(src, prefix) {
  const at = src.indexOf('`' + prefix);
  if (at < 0) throw new Error(`template not found: ${prefix}`);
  return src.slice(at + 1, src.indexOf('${', at));
}

// `const X=hasGoal('a')?'..':hasGoal('b')?'..':'default';` → { rules:[{goal,text}], fallback }
function goalChain(src, marker) {
  const at = src.indexOf(marker);
  const expr = src.slice(at + marker.length, src.indexOf(';', at));
  const rules = [...expr.matchAll(/hasGoal\('(\w+)'\)\?('(?:[^'\\]|\\.)*'):/g)].map((m) => ({
    goal: m[1],
    text: evalLiteral(m[2]),
  }));
  const tail = expr.slice(expr.lastIndexOf(':') + 1);
  if (!/^'(?:[^'\\]|\\.)*'$/.test(tail)) throw new Error(`unexpected chain tail for ${marker}: ${tail}`);
  return { rules, fallback: evalLiteral(tail) };
}

// ── seeds ───────────────────────────────────────────────────────────────────
const slug = (s) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const jobs = val('JOBS');
const careers = jobs.map((j) => ({
  id: slug(j.t),
  sector: j.s,
  categories: j.c,
  goals: j.g,
  min_stage: j.e,
  title: { en: j.t },
  description: { en: j.d },
  published: true,
}));
const ids = new Set(careers.map((c) => c.id));
if (ids.size !== careers.length) throw new Error('career slugs are not unique');

const cpal = val('CPAL');
const categories = val('CATS').map((c) => ({
  id: c.id,
  label: { en: c.t },
  sub: { en: c.s },
  icon_svg: c.p,
  colors: cpal[c.id],
}));

const typesLit = literalAfter(fnSrc('getProfileType'), 'const types=').text;
const profileTypes = evalLiteral(
  `(()=>{const h=()=>0,c=new Set(),v=new Set(),r=null,w=null;return ${typesLit};})()`,
).map((t) => ({ id: t.id, name: { en: t.name }, tagline: { en: t.tagline }, description: { en: t.desc }, color: t.col }));

const opt = (arr) => arr.map((o) => ({ id: o.id, label: { en: o.l }, desc: { en: o.d } }));
const options = {
  edu: opt(val('EDU')),
  field: opt(val('FIELDS')),
  satisfaction: opt(val('SATISFACTION')),
  goals: opt(val('GOALS')),
  values: opt(val('VALUES')),
  workstyle: opt(val('WORKSTYLE')),
  risk: opt(val('RISK')),
};

const q = (id, type) => (type === 'country' ? { id, type, required: true } : { id, type, optionsRef: id, required: true });
const quiz = {
  id: 'diagnostic',
  version: 1,
  title: { en: "What's My Path?" },
  questions: [
    q('location', 'country'),
    q('edu', 'single'),
    q('field', 'single'),
    q('satisfaction', 'single'),
    q('goals', 'multi'),
    q('cats', 'multi'),
    q('values', 'multi'),
    q('workstyle', 'single'),
    q('risk', 'single'),
  ],
};

const sectors = Object.entries(val('SC')).map(([id, [bg, light, text]]) => ({
  id,
  label: { en: id },
  colors: { bg, light, text },
}));

// ── analysis text ───────────────────────────────────────────────────────────
const sOpening = fnSrc('getOpening');
const sStrengths = fnSrc('getStrengths');
const sFit = fnSrc('getCareerFit');
const sChallenge = fnSrc('getChallenge');
const sNext = fnSrc('getNextSteps');
const evalAfter = (src, marker) => evalLiteral(literalAfter(src, marker).text);

const analysis = {
  opening: evalAfter(sOpening, 'const m='),
  opening_default: pick(sOpening, 'You are at a pivotal moment'),
  strengths: {
    intro: pick(sStrengths, 'Your scientific profile is built on'),
    categories: evalAfter(sStrengths, 'const sp='),
    values_intro: templatePrefix(sStrengths, 'At the level of values'),
    values: evalAfter(sStrengths, 'const vp='),
    combo_data_strategy: pick(sStrengths, 'The combination of data fluency and strategic'),
    combo_bench_strategy: pick(sStrengths, 'The combination of hands-on'),
    combo_data_communication: pick(sStrengths, 'The combination of data fluency and communication'),
    combo_writing_synthesis: pick(sStrengths, 'Writing and synthesis together'),
    combo_default: pick(sStrengths, 'This profile makes you effective'),
  },
  careerFit: {
    goal_open_or_mixed: pick(sFit, 'The breadth of directions'),
    goal_phd: pick(sFit, 'The decision to pursue a PhD'),
    goal_postdoc: pick(sFit, 'A strategic postdoc'),
    goal_academic_only: pick(sFit, 'Your gravitational pull'),
    goal_industry_only: pick(sFit, 'Your orientation toward applied'),
    type: evalAfter(sFit, 'const tins='),
    type_default: pick(sFit, 'Your profile suggests strong fit'),
    field: evalAfter(sFit, 'const ftext='),
    workstyle: evalAfter(sFit, 'const wsa='),
  },
  challenge: {
    risk: evalAfter(sChallenge, 'const rt='),
    tension_intellectual_financial: pick(sChallenge, ' One specific tension'),
    tension_stability_building: pick(sChallenge, ' You have identified both stability'),
    tension_balance_impact: pick(sChallenge, ' The combination of meaningful'),
    tension_default: pick(sChallenge, ' The most important thing to stress-test'),
  },
  nextSteps: {
    edu: evalAfter(sNext, 'const es='),
    edu_default: pick(sNext, 'Map your target roles'),
    goal_startup: pick(sNext, 'Before fundraising'),
    goal_phd: pick(sNext, 'If a PhD is genuinely'),
    goal_postdoc: pick(sNext, 'A strategic postdoc'),
    goal_academia: pick(sNext, 'If the academic track'),
    goal_consulting: pick(sNext, 'Entry into life sciences consulting'),
    goal_policy: pick(sNext, 'Science policy has specific'),
    goal_rd: pick(sNext, 'Industry R&D applications'),
    goal_default: pick(sNext, 'Before writing a single application'),
    community: pick(sNext, "Find your scientific field's"),
    type: evalAfter(sNext, 'const ts='),
    type_default: pick(sNext, 'Build one concrete piece of work'),
  },
};

// ── roadmap text (the separable tables; Task 6 ports the rest, pinned by roadmapText) ──
// Template placeholders use {name} for the legacy variable of the same name.
const sRoad = fnSrc('buildRoadmapHTML');
const ph = { fieldName: '{fieldName}', eduName: '{eduName}', targetRoles: '{targetRoles}', targetSectors: '{targetSectors}' };
const mws = (marker) => mapWithFallback(sRoad, marker, ph);
const eduNames = mapWithFallback(sRoad, 'const eduName=');
const exec = mws('const execSummary=');
const mindset = mws('const mindsetShifts=');
const delusions = mws('const delusions=');
const review = mws('const reviewQs=');
const finalNote = mws('const finalNote=');
const targetRoles = goalChain(sRoad, 'const targetRoles=');
const targetSectors = goalChain(sRoad, 'const targetSectors=');

const roadmap = {
  field_labels: evalAfter(sRoad, 'const fl='),
  field_name_default: pick(sRoad, 'your field', true),
  edu_names: eduNames.map,
  edu_name_default: eduNames.fallback,
  target_roles: targetRoles.rules,
  target_roles_default: targetRoles.fallback,
  target_sectors: targetSectors.rules,
  target_sectors_default: targetSectors.fallback,
  exec_summary: exec.map,
  exec_summary_default: exec.fallback,
  mindset_shifts: mindset.map,
  mindset_shifts_default: mindset.fallback,
  delusions: delusions.map,
  delusions_default: delusions.fallback,
  review_questions: review.map,
  review_questions_default: review.fallback,
  final_note: finalNote.map,
  final_note_default: finalNote.fallback,
  linkedin_items: evalLiteral(literalAfter(sRoad, 'const linkedinItems=').text, ph),
  tracker_items: evalLiteral(literalAfter(sRoad, 'Tracker Setup</div>${check(').text),
  non_negotiables: evalLiteral(literalAfter(sRoad, 'const nonNegItems=').text),
  templates: {
    cold: evalLiteral(literalAfter(sRoad, 'const coldMsg=').text, ph),
    followup: evalLiteral(literalAfter(sRoad, 'const followupMsg=').text, ph),
    referral: evalLiteral(literalAfter(sRoad, 'const referralMsg=').text, ph),
    thank_you: evalLiteral(literalAfter(sRoad, 'const thankYouMsg=').text, ph),
  },
};

// ── countries (static ISO 3166-1 alpha-2 list, validated against Intl) ─────
const countries = `AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ
BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ
CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ
DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR
GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY
HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP
KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY
MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ
NA NC NE NF NG NI NL NO NP NR NU NZ OM
PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW
SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ
TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ
VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW`.split(/\s+/).sort();
const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
for (const c of countries) if (regionNames.of(c) === c) throw new Error(`unknown region code ${c}`);
if (countries.length !== 249 || new Set(countries).size !== 249) throw new Error('country list must have 249 unique codes');

// ── golden fixtures ─────────────────────────────────────────────────────────
const answerSets = JSON.parse(readFileSync(root + 'tests/fixtures/answer-sets.json', 'utf8'));
const golden = answerSets.map((set) => {
  const st = stateLiteral(set);
  const r = (expr) => JSON.parse(L.run(st, `JSON.stringify(${expr})`));
  return {
    id: set.id,
    profileId: r('getProfileType().id'),
    scores: r('scoreJobs().map(j=>({title:j.t,score:j.score}))'),
    opening: r('getOpening()'),
    strengths: r('getStrengths()'),
    careerFit: r('getCareerFit(getProfileType())'),
    challenge: r('getChallenge()'),
    nextSteps: r('getNextSteps(getProfileType())'),
    roadmapText: visibleText(r('buildRoadmapHTML()')),
  };
});

write('content/seed/careers.json', careers);
write('content/seed/categories.json', categories);
write('content/seed/profile_types.json', profileTypes);
write('content/seed/options.json', options);
write('content/seed/quiz-diagnostic.json', quiz);
write('content/seed/sectors.json', sectors);
write('content/text/en/analysis.json', analysis);
write('content/text/en/roadmap.json', roadmap);
write('content/countries.json', countries);
write('tests/fixtures/legacy.json', golden);
