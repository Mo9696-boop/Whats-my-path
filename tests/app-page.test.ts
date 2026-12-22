import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { buildResult } from '../src/engine/result';
import { roadmapToText } from '../src/engine/roadmap';
import { validateAnswers } from '../src/engine/validate';
import type { RoadmapSection } from '../src/engine/types';
import { loadCountries, loadSeedContent } from './helpers/content';
import { visibleText } from '../scripts/legacy-harness.mjs';

// Tests the browser code of public/index.html directly: its rendering helpers are pulled out of the
// inline script by name and run in a vm (the full page script needs a DOM and the API).

const scriptOf = (path: string) => readFileSync(path, 'utf8').match(/<script>([\s\S]*?)<\/script>/)![1];
const page = scriptOf('public/index.html');
const legacy = scriptOf('tests/fixtures/legacy-index.html');

/** Source of a top-level `function name(` declaration: from its line to the next line that is exactly "}". */
function fnSource(src: string, name: string): string {
  const lines = src.split('\n');
  const start = lines.findIndex((l) => l.startsWith(`function ${name}(`) || l.startsWith(`async function ${name}(`));
  if (start < 0) throw new Error(`function ${name} not found`);
  if (lines[start].trimEnd().endsWith('}') && !lines[start].trimEnd().endsWith('{')) return lines[start];
  const end = lines.findIndex((l, i) => i > start && l === '}');
  return lines.slice(start, end + 1).join('\n');
}

const ctx = vm.createContext({});
vm.runInContext(['esc', 'rich', 'buildRoadmapHTML'].map((n) => fnSource(page, n)).join('\n'), ctx);
const esc = (v: unknown): string => vm.runInContext('esc', ctx)(v);
const rich = (v: unknown): string => vm.runInContext('rich', ctx)(v);
const roadmapHTML = (s: RoadmapSection[]): string => vm.runInContext('buildRoadmapHTML', ctx)(s);

/** The UI string table ({ fr, en }) of the page, evaluated on its own. */
const uiSrc = page.slice(page.indexOf('const UI={'), page.indexOf('\n}};', page.indexOf('const UI={')) + 3);
const ui = vm.runInContext(`(${uiSrc.slice('const UI='.length)})`, vm.createContext({}));
/** Source text of one language of the UI table. */
const uiPart = (lang: 'fr' | 'en'): string =>
  lang === 'fr' ? uiSrc.slice(uiSrc.indexOf('\nfr:{'), uiSrc.indexOf('\nen:{')) : uiSrc.slice(uiSrc.indexOf('\nen:{'));

const answerSets = JSON.parse(readFileSync('tests/fixtures/answer-sets.json', 'utf8')) as Record<string, unknown>[];

function snapshotFor(set: Record<string, unknown>) {
  const content = loadSeedContent();
  const { id: _id, ...a } = set as Record<string, unknown> & { goals: string[]; cats: string[]; values: string[] };
  // two fixture sets predate the 3-choice caps: trim them so they validate
  const answers = { ...a, goals: a.goals.slice(0, 3), cats: a.cats.slice(0, 3), values: a.values.slice(0, 3) };
  const v = validateAnswers(answers, content, loadCountries());
  if (!v.ok) throw new Error(v.issues.join('; '));
  return buildResult(v.answers, content, 'en').snapshot;
}

describe('page escaping helpers (R10/R27)', () => {
  it('esc escapes every HTML-significant character', () => {
    expect(esc(`<img src=x onerror="a('b')">&`)).toBe('&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;');
    expect(esc(null)).toBe('');
  });

  it('rich only turns **x** into <strong>, after escaping', () => {
    expect(rich('**<b>bold</b>** & <script>x</script>')).toBe(
      '<strong>&lt;b&gt;bold&lt;/b&gt;</strong> &amp; &lt;script&gt;x&lt;/script&gt;',
    );
  });
});

describe('buildRoadmapHTML (snapshot roadmap sections)', () => {
  it('shows exactly the snapshot text, in order, for every fixture answer set', () => {
    for (const set of answerSets) {
      const { roadmap } = snapshotFor(set);
      expect(visibleText(roadmapHTML(roadmap.sections))).toBe(roadmapToText(roadmap));
    }
  });

  it('keeps the legacy structure: 10 parts, 12 week cards, 3 tables with header rows', () => {
    const html = roadmapHTML(snapshotFor(answerSets[0]).roadmap.sections);
    expect(html.match(/<h2 /g)).toHaveLength(10);
    expect(html.match(/class="rm-week"/g)).toHaveLength(12);
    expect(html.match(/<table>/g)).toHaveLength(3);
    expect(html).not.toContain('**');
  });

  it('never lets section text become markup', () => {
    const hostile: RoadmapSection[] = [
      { id: 'x', title: '01 — <script>alert(1)</script>', paragraphs: ['**<em>h2</em>**', 'p **<img src=x onerror=alert(1)>**'], items: ['a\t<b>b</b>', 'c\td'] },
      { id: 'week-1', title: 'Week 1 — <i>w</i>', paragraphs: ['KPI: <u>k</u>', '⌄'], items: [] },
      { id: 'week-1-hour-1', title: '<svg onload=x>', paragraphs: [], items: ['<a href=javascript:x>y</a>'] },
    ];
    const html = roadmapHTML(hostile);
    for (const tag of ['<script', '<img', '<b>', '<i>', '<u>', '<em', '<svg', '<a ']) expect(html).not.toContain(tag);
    expect(html).toContain('>&lt;em&gt;h2&lt;/em&gt;</h2>');
    expect(html).toContain('<strong>&lt;img src=x onerror=alert(1)&gt;</strong>');
  });
});

describe('fallback rendering is the legacy engine', () => {
  it('keeps the legacy analysis and scoring functions unchanged', () => {
    for (const name of ['getOpening', 'getStrengths', 'getChallenge']) {
      expect(fnSource(page, name), name).toBe(fnSource(legacy, name));
    }
  });

  it('only removes the academic branches from the legacy career fit, next steps and scoring (phase 3)', () => {
    // The site covers careers outside academia only: the academia, phd and postdoc goals and the Academia sector are gone.
    const dropped = /^\s*(const hasAcademic=|else if\(goals\.includes\('(phd|postdoc|academia)'\)\)|else if\(hasAcademic&&!hasIndustry\))/;
    const edits: [string, string][] = [
      ["if(goals.includes('open')||(hasAcademic&&hasIndustry))t=", "if(goals.includes('open'))t="],
      ['else if(!hasAcademic&&hasIndustry)t=', 'else if(hasIndustry)t='],
      ['Industry, consulting, and data-intensive academic environments are all undersupplied', 'Industry, healthcare, tech and consulting are all undersupplied'],
      ["if(state.values.has('intellectual')&&j.s==='Academia')vb+=4;", "if(state.values.has('intellectual')&&j.g.includes('rd'))vb+=4;"],
      ["(j.c.includes('communication')||j.s==='Academia')", "j.c.includes('communication')"],
      ["(j.s==='Academia'||j.s==='Operations')", "j.s==='Operations'"],
      ['but from running one - in academia, industry, or at a larger scientific organization.', 'but from running one - in an industrial company, a biotech or a consulting firm.'],
      ['the range of paths from academic research through biotech, pharma, medical communications, and science policy is broader than almost any other field - and the demand for scientifically credible people who can operate outside the lab has never been higher.', 'the range of paths outside the lab - biotech, pharma, clinical research, quality, regulatory affairs and medical communications - is broader than almost any other field, and the demand for scientifically credible people has never been higher.'],
      ['Whether in academia or industry, your natural role is organizing people, resources, and timelines around scientific goals', 'In a company, an agency or a consultancy, your natural role is organizing people, resources, and timelines around scientific and technical goals'],
      ['Research managers, laboratory directors, and R&D program leaders:', 'R&D project leads, clinical operations managers, and production or programme managers:'],
    ];
    for (const name of ['getProfileType', 'getCareerFit', 'getNextSteps', 'scoreJobs']) {
      let expected = fnSource(legacy, name).split('\n').filter((l) => !dropped.test(l)).join('\n');
      for (const [from, to] of edits) expected = expected.split(from).join(to);
      const got = fnSource(page, name);
      expect(got, name).toBe(expected);
      expect(got, name).not.toMatch(/'(academia|phd|postdoc|Academia)'/);
    }
  });

  it('keeps the legacy roadmap builder (renamed legacyRoadmapHTML) with only the listed unsourced figures removed', () => {
    const body = (s: string) => s.slice(s.indexOf('\n'));
    const edits = JSON.parse(readFileSync('tests/fixtures/legacy-roadmap-edits.json', 'utf8')) as [string, string][];
    let expected = body(fnSource(legacy, 'buildRoadmapHTML'));
    for (const [from, to] of edits) {
      expect(expected.split(from).length - 1, from).toBe(1);
      expected = expected.replace(from, () => to);
    }
    const cleaned = body(fnSource(page, 'legacyRoadmapHTML'));
    expect(cleaned).toBe(expected);
    // no invented statistics or benchmark rates left
    expect(cleaned).not.toMatch(/\d+ ?x the rate|\d+\+ reactions|by \d+%|≥ \d+%|&lt; \d+%|25 outreach(es| messages) a week|15 tailored applications a week/);
  });

  it('no longer uses window.storage or the Google Apps Script endpoint', () => {
    expect(page).not.toMatch(/window\.storage|script\.google\.com/);
  });
});

describe('hardening (Task 18)', () => {
  const html = readFileSync('public/index.html', 'utf8');
  const isResultToken = (v: unknown): boolean => {
    const c = vm.createContext({});
    vm.runInContext(fnSource(page, 'isResultToken'), c);
    return vm.runInContext('isResultToken', c)(v);
  };

  it('accepts only the 43-char server token shape for ?r=', () => {
    expect(isResultToken('A'.repeat(43))).toBe(true);
    expect(isResultToken('a-_Z09'.repeat(7) + 'a')).toBe(true);
    expect(isResultToken('A'.repeat(42))).toBe(false);
    expect(isResultToken('A'.repeat(44))).toBe(false);
    expect(isResultToken('../' + 'A'.repeat(40))).toBe(false);
    expect(isResultToken('A'.repeat(42) + '\n')).toBe(false);
    expect(isResultToken(null)).toBe(false);
  });

  it('checks the token before fetching and shows the "no longer exists" view when invalid', () => {
    const open = fnSource(page, 'openResult');
    expect(open.indexOf('isResultToken(tok)')).toBeGreaterThan(-1);
    expect(open.indexOf('isResultToken(tok)')).toBeLessThan(open.indexOf("api('GET'"));
    expect(open).toContain("state.view='missing'");
  });

  it('api() sends Content-Type: application/json on every POST, bodyless ones included, and not on GET', async () => {
    const calls: { method: string; headers: Record<string, string> }[] = [];
    const vctx = vm.createContext({
      AbortController,
      setTimeout,
      clearTimeout,
      fetch: async (_p: string, init: { method: string; headers: Record<string, string> }) => {
        calls.push({ method: init.method, headers: init.headers });
        return { status: 200, json: async () => ({}) };
      },
    });
    vm.runInContext(fnSource(page, 'api'), vctx);
    const api = vm.runInContext('api', vctx);
    await api('POST', '/api/delete/x');
    await api('POST', '/api/results/x/analysis', undefined, 90000);
    await api('POST', '/api/submissions', { a: 1 });
    await api('GET', '/api/stats?dims=profile');
    expect(calls.slice(0, 3).map((c) => c.headers['Content-Type'])).toEqual(['application/json', 'application/json', 'application/json']);
    expect(calls[3].headers['Content-Type']).toBeUndefined();
  });

  it('forbids framing and caches the self-hosted fonts immutably in _headers', () => {
    const headers = readFileSync('public/_headers', 'utf8');
    const block = (path: string) => headers.split(/\n\s*\n/).find((b) => b.startsWith(path + '\n')) ?? '';
    expect(block('/*')).toContain('X-Frame-Options: DENY');
    expect(block('/*')).toContain("Content-Security-Policy: frame-ancestors 'none'");
    expect(block('/fonts/*.woff2')).toContain('Cache-Control: public, max-age=31536000, immutable');
    // the stylesheet itself is not immutable: it is versioned with ?v= in the pages instead
    expect(block('/fonts/*')).toBe('');
  });

  it('sets an explicit Referrer-Policy on both pages and in _headers', () => {
    const meta = '<meta name="referrer" content="strict-origin-when-cross-origin">';
    expect(html).toContain(meta);
    expect(readFileSync('public/privacy.html', 'utf8')).toContain(meta);
    const headers = readFileSync('public/_headers', 'utf8');
    expect(headers).toMatch(/^\/\*\s*$/m);
    expect(headers).toContain('Referrer-Policy: strict-origin-when-cross-origin');
    expect(headers).toContain('X-Content-Type-Options: nosniff');
  });

  it('loads no resource from Google fonts (fonts are self-hosted)', () => {
    for (const f of ['public/index.html', 'public/privacy.html']) {
      const t = readFileSync(f, 'utf8');
      expect(t, f).not.toMatch(/googleapis|gstatic/);
      expect(t, f).toContain('/fonts/fonts.css?v=2');
    }
    expect(readFileSync('public/fonts/fonts.css', 'utf8')).not.toMatch(/https?:/);
  });

  it('gives the save request 30 s', () => {
    expect(html).toMatch(/api\('POST','\/api\/submissions',\{[^\n]*\},30000\)/);
  });

  it('shows the conservative AI notice (Google may use the text), in both languages, on the free-text step', () => {
    const step = fnSource(page, 'freeTextHTML');
    expect(step).toContain("tt('aiNotice')");
    expect(step).toContain('href="/privacy"');
    expect(ui.en.aiNotice).toContain('improve its products');
    expect(ui.fr.aiNotice).toContain('améliorer ses produits');
  });
});

describe('language and copy (French by default, FR/EN switch)', () => {
  it('defaults to French; only a stored "en" switches to English', () => {
    const run = (stored: string | null, throws = false) => {
      const c = vm.createContext({
        localStorage: { getItem: (k: string) => { if (throws) throw new Error('blocked'); return k === 'lang' ? stored : null; } },
      });
      vm.runInContext(fnSource(page, 'initialLang'), c);
      return vm.runInContext('initialLang', c)();
    };
    expect(run(null)).toBe('fr');
    expect(run('fr')).toBe('fr');
    expect(run('en')).toBe('en');
    expect(run('de')).toBe('fr');
    expect(run('en', true)).toBe('fr');
    expect(page).toMatch(/^let LANG=initialLang\(\);$/m);
    expect(readFileSync('public/index.html', 'utf8')).toMatch(/^<html lang="fr">$/m);
  });

  it('persists the language only: localStorage key "lang", no other storage, no cookies', () => {
    const sets = [...page.matchAll(/localStorage\.setItem\(([^,]+),/g)].map((m) => m[1]);
    const gets = [...page.matchAll(/localStorage\.getItem\(([^)]+)\)/g)].map((m) => m[1]);
    expect(sets).toEqual(["'lang'"]);
    expect(gets).toEqual(["'lang'"]);
    expect(page.replace(/^\s*\/\/.*$/gm, '')).not.toMatch(/sessionStorage|document\.cookie|localStorage\.(removeItem|clear|key)|localStorage\[/);
    // the switch stores the language and re-renders; nothing token-related goes near storage
    const setLang = fnSource(page, 'setLang');
    expect(setLang).toContain("localStorage.setItem('lang',l)");
    expect(setLang).not.toMatch(/token/i);
  });

  it('sends the current language to the API (content, submissions, emails, analysis, stats)', () => {
    expect(page).toContain('/api/content/diagnostic?lang=${l}');
    expect(page).toMatch(/api\('POST','\/api\/submissions',\{quiz:'diagnostic',lang:LANG,/);
    expect(fnSource(page, 'submitEmail')).toContain('consent_text:t(\'consent\'),lang:LANG');
    expect(fnSource(page, 'writeAnalysis')).toContain('/analysis?lang=${LANG}');
    expect(fnSource(page, 'loadAllStats')).toContain('&lang=${LANG}');
  });

  it('has the same UI keys in both languages', () => {
    expect(Object.keys(ui.fr).sort()).toEqual(Object.keys(ui.en).sort());
    expect(Object.keys(ui.fr.intro).sort()).toEqual(Object.keys(ui.en.intro).sort());
  });

  it('speaks in the first person singular: no author "nous" / "we" in the UI strings', () => {
    expect(uiPart('fr')).not.toMatch(/\b(nous|nos|notre|nôtre|nôtres)\b/i);
    expect(uiPart('en')).not.toMatch(/\b(we|our|ours|us)\b|\blet'?s\b/i);
    expect(ui.fr.intro.no2.text).toContain("J'en ai cartographié");
    expect(ui.en.intro.no2.text).toContain('I mapped');
  });

  it('says 184 careers, never "80+", and has no placeholder URLs or Claude teaser left', () => {
    for (const f of ['public/index.html', 'public/privacy.html']) {
      const t = readFileSync(f, 'utf8');
      expect(t, f).not.toContain('80+');
      expect(t, f).not.toMatch(/yourusername|github\.io|Claude will/);
    }
    expect(uiPart('fr')).toContain('cent quatre-vingt-quatre');
    expect(uiPart('fr')).not.toContain('quatre-vingts');
    expect(uiPart('fr')).not.toContain('cinquante');
    expect(uiPart('en')).toContain('I mapped [[184]].');
    expect(readFileSync('public/index.html', 'utf8')).toContain('<meta property="og:url" content="https://apres-these.pages.dev/">');
  });

  it('writes French without the point médian', () => {
    expect(uiPart('fr')).not.toContain('·e');
  });
});

describe('results page and trust signals (phase 1, task 3)', () => {
  const html = readFileSync('public/index.html', 'utf8');

  it('orders the results: profile, top 5, 3 next actions, analysis, other paths, CV tools, plan, share, email, private link', () => {
    const src = fnSource(page, 'resultsHTML');
    const order = ['class="profile"', 'careers-h', 'actionsHTML(an)', 'analysisTopHTML(an)', 'more-btn', 'tools-box', 'roadmap-box', 'shareHTML(', 'emailHTML()', 'linkBoxHTML()'];
    const at = order.map((k) => src.indexOf(k));
    for (const [i, k] of order.entries()) expect(at[i], k).toBeGreaterThan(-1);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(fnSource(page, 'resultHeaderHTML')).not.toContain('private-link');
  });

  it('shows the 3 next actions first and keeps any further step in the analysis', () => {
    const c = vm.createContext({ LANG: 'fr', UI: ui, state: { result: null } });
    vm.runInContext(['frTypo', 'fx', 't', 'esc'].map((n) => fnSource(page, n)).join('\n'), c);
    vm.runInContext('const tt=(key,...a)=>esc(t(key,...a));', c);
    vm.runInContext(page.slice(page.indexOf('const ACTIONS='), page.indexOf('function analysisTopHTML(')), c);
    vm.runInContext(fnSource(page, 'analysisTopHTML'), c);
    const an = { opening: 'o', strengths: 's', careerFit: 'f', challenge: 'c', nextSteps: ['un', 'deux', 'trois', 'quatre'] };
    const actions = vm.runInContext('actionsHTML', c)(an) as string;
    expect(actions).toContain('Vos 3 prochaines actions');
    expect(actions).toContain('trois');
    expect(actions).not.toContain('quatre');
    const rest = vm.runInContext('analysisTopHTML', c)(an) as string;
    expect(rest).toContain('quatre');
    expect(rest).not.toContain('>un<');
  });

  it('hides the community block until every number shown is at least 200', () => {
    const c = vm.createContext({ LANG: 'fr', UI: ui, state: {} as Record<string, unknown> });
    vm.runInContext(['frTypo', 'fx', 't', 'esc'].map((n) => fnSource(page, n)).join('\n'), c);
    vm.runInContext(`const tt=(key,...a)=>esc(t(key,...a));const tx=s=>fx(String(s??''));const approx=v=>v==='<5'?'&lt;5':typeof v==='number'?\`≈\${v}\`:'0';
      const shownSnap=()=>({profile:{id:'data_thinker',name:'Le Penseur des données'}});const COMMUNITY_MIN=200;`, c);
    vm.runInContext(fnSource(page, 'communityHTML'), c);
    const run = (stats: unknown): string => {
      (c as { state: Record<string, unknown> }).state.stats = stats;
      return vm.runInContext('communityHTML()', c);
    };
    expect(run(undefined)).toBe('');
    expect(run('loading')).toBe('');
    expect(run(null)).toBe('');
    expect(run({ profile: { total: '<5', buckets: {} } })).toBe('');
    expect(run({ profile: { total: 195, buckets: { data_thinker: 50 } } })).toBe('');
    const big = run({ profile: { total: 400, buckets: { data_thinker: 50 } } });
    expect(big).toContain('≈400');
    expect(big).not.toContain('≈50');
    expect(run({ profile: { total: 900, buckets: { data_thinker: 250 } } })).toContain('≈250');
  });

  it('shows profile and careers in the current language when the result was saved in the other one', () => {
    const c = vm.createContext({ LANG: 'en', content: null as unknown });
    vm.runInContext(page.slice(page.indexOf('const CAREER_ALIASES='), page.indexOf('const shownSnap=')), c);
    const localSnap = vm.runInContext('localSnap', c);
    const snap = {
      lang: 'fr',
      profile: { id: 'data_thinker', name: 'Le Penseur des données', tagline: 'fr', description: 'fr', color: '#7F77DD' },
      careers: [
        { id: 'data-scientist', title: 'Data scientist (fr)', description: 'fr', sector: 'Industry', level: 'top' },
        { id: 'life-sciences-strategy-consultant', title: 'Consultant (fr)', description: 'fr', sector: 'Consulting' },
        { id: 'unknown-id', title: 'Inconnu', description: 'fr', sector: 'Industry' },
      ],
      analysis: { opening: 'texte' },
    };
    expect(localSnap(snap)).toBe(snap); // content not loaded yet
    (c as { content: unknown }).content = {
      profileTypes: [{ id: 'data_thinker', name: 'The Data Thinker', tagline: 'en tag', description: 'en desc' }],
      careers: [
        { id: 'data-scientist', title: 'Data Scientist', description: 'en' },
        { id: 'management-consultant-life-sciences', title: 'Management Consultant', description: 'en' },
      ],
    };
    const out = localSnap(snap);
    expect(out.profile).toEqual({ id: 'data_thinker', name: 'The Data Thinker', tagline: 'en tag', description: 'en desc', color: '#7F77DD' });
    expect(out.careers.map((j: { title: string }) => j.title)).toEqual(['Data Scientist', 'Management Consultant', 'Inconnu']);
    expect(out.careers[0].level).toBe('top');
    expect(out.analysis).toBe(snap.analysis); // the written analysis stays as written
    expect(localSnap({ ...snap, lang: 'en' }).profile.name).toBe('Le Penseur des données');
  });

  it('counts the questions the same way everywhere: 9 questions plus 1 optional', () => {
    const quiz = JSON.parse(readFileSync('content/seed/quiz-diagnostic.json', 'utf8')) as { questions: unknown[] };
    // 10 quiz questions on 9 screens (work style and risk share one), then the optional free text
    expect(quiz.questions).toHaveLength(10);
    expect(page).toMatch(/const FREE_STEP=9,RESULT_STEP=10;/);
    expect(ui.fr.introStats[1]).toEqual(['9', 'questions et 1 facultative']);
    expect(ui.en.introStats[1]).toEqual(['9', 'questions plus 1 optional']);
    expect(ui.fr.intro.end.sub).toContain('9 questions honnêtes, plus 1 facultative');
    expect(ui.en.intro.end.sub).toContain('9 honest questions, plus 1 optional');
    expect(ui.fr.metaDesc).toContain('9 questions et 1 facultative');
    expect(ui.en.metaDesc).toContain('9 questions plus 1 optional');
    expect(html).toMatch(/<meta name="description" content="[^"]*9 questions et 1 facultative/);
    expect(ui.fr.qOf(3, 9)).toBe('Question 3 sur 9');
    for (const f of ['public/index.html', 'public/methode.html']) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/\b(8|10) questions\b|Question 10 (sur|of) 10|huit questions/i);
    }
  });

  it('says 184 careers and has exactly 184 published careers', () => {
    const careers = JSON.parse(readFileSync('content/seed/careers.json', 'utf8')) as { published: boolean }[];
    expect(careers.filter((c) => c.published)).toHaveLength(184);
    expect(ui.fr.introStats[0][0]).toBe('184');
    expect(ui.en.introStats[0][0]).toBe('184');
    const methode = readFileSync('public/methode.html', 'utf8');
    expect(methode).toContain('cent quatre-vingt-quatre métiers');
    expect(methode).toContain('the 184 careers');
    expect(methode).not.toMatch(/quatre-vingts|\b80 careers/);
  });

  it('names Google (Gemini) and, as backup, Cloudflare (Workers AI) under the free text, like privacy.html', () => {
    for (const lang of ['fr', 'en'] as const) {
      expect(ui[lang].aiNotice).toContain('Google (Gemini)');
      expect(ui[lang].aiNotice).toContain('Cloudflare (Workers AI)');
    }
    const privacy = readFileSync('public/privacy.html', 'utf8');
    expect(privacy).toContain('Google (Gemini)');
    expect(privacy).toContain('Cloudflare (Workers AI)');
    expect(page).not.toMatch(/Mistral/);
  });

  it('shows the letter keys on the strengths cards, since its help text mentions them', () => {
    expect(fnSource(page, 'skillsHTML')).toContain('<span class="opt-key" aria-hidden="true">${KEYS[i]}</span>');
    expect(fnSource(page, 'skillsHTML')).toContain("tt('kbMulti','I')");
  });

  it('gives the language switch and the footer links a 44 px tap target', () => {
    expect(html).toMatch(/\.lang button\{[^}]*min-height:44px/);
    expect(html).toMatch(/\.foot-in a\{[^}]*min-height:44px/);
  });

  it('frames the plan for every rhythm, not only an active job search', () => {
    expect(ui.fr.rmTitle).toBe('Votre plan sur 90 jours, à votre rythme');
    expect(ui.en.rmTitle).toBe('Your 90-day plan, at your own pace');
    expect(uiPart('fr')).not.toContain('décrocher une offre');
    expect(uiPart('en')).not.toContain('land a job offer');
  });

  it('links the method page from the footer and the results', () => {
    expect(fnSource(page, 'footerHTML')).toContain('href="/methode"');
    expect(fnSource(page, 'resultsHTML')).toContain('href="/methode"');
    expect(fnSource(page, 'footerHTML')).toContain('href="/metiers/"');
    expect(fnSource(page, 'careerHTML')).toContain('/metiers/${encodeURIComponent(careerPages[j.id])}');
  });

  it('declares a 1200×630 og:image and a large Twitter card; LinkedIn shares the site URL', () => {
    expect(html).toContain('<meta property="og:image" content="https://apres-these.pages.dev/img/og.png">');
    expect(html).toContain('<meta property="og:image:width" content="1200">');
    expect(html).toContain('<meta property="og:image:height" content="630">');
    expect(html).toMatch(/<meta property="og:image:alt" content="[^"]+">/);
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(fnSource(page, 'shareHTML')).toContain('share-offsite/?url=${encodeURIComponent(SITE)}');
    const png = readFileSync('public/img/og.png');
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });
});

describe('method page and visibility', () => {
  const methode = readFileSync('public/methode.html', 'utf8');
  const section = (lang: 'fr' | 'en') => methode.slice(methode.indexOf(`<section id="${lang}"`), methode.indexOf('</section>', methode.indexOf(`<section id="${lang}"`)));

  it('has a French method page with an English version, in the first person, dated', () => {
    expect(methode).toMatch(/^<html lang="fr">$/m);
    const fr = section('fr'), en = section('en');
    expect(fr).toContain('docteur en oncologie');
    expect(fr).toContain('pas un test psychométrique validé');
    expect(fr).toContain('Dernière mise à jour\u00a0: décembre 2026');
    expect(en).toContain('not a validated psychometric test');
    expect(en).toContain('Last updated: December 2026');
    expect(fr).not.toMatch(/\b(nous|nos|notre)\b/i);
    expect(en).not.toMatch(/\b(we|our|us)\b/i);
    // French typography: no plain space before high punctuation or inside guillemets
    expect(fr.replace(/<[^>]+>/g, '')).not.toMatch(/ [:;?!»]|« /);
    for (const tag of ['<meta name="referrer" content="strict-origin-when-cross-origin">', '/fonts/fonts.css?v=2', 'href="/favicon.svg"', '<link rel="canonical" href="https://apres-these.pages.dev/methode">']) {
      expect(methode).toContain(tag);
    }
    expect(methode).toMatch(/\.lang button\{[^}]*min-height:44px/);
  });

  it('serves a real robots.txt and a sitemap of the home, method, privacy, dictionary and career pages', () => {
    const robots = readFileSync('public/robots.txt', 'utf8');
    expect(robots).toContain('Sitemap: https://apres-these.pages.dev/sitemap.xml');
    expect(robots).toContain('Disallow: /api/');
    const locs = [...readFileSync('public/sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs.slice(0, 5)).toEqual(['https://apres-these.pages.dev/', 'https://apres-these.pages.dev/methode', 'https://apres-these.pages.dev/privacy', 'https://apres-these.pages.dev/metiers/', 'https://apres-these.pages.dev/dictionnaire']);
    // the rest are the generated career pages (scripts/build-career-pages.mjs)
    for (const loc of locs.slice(5)) expect(loc).toMatch(/^https:\/\/apres-these\.pages\.dev\/metiers\/[a-z0-9-]+$/);
    expect(readFileSync('public/privacy.html', 'utf8')).not.toContain('noindex');
  });

  it('has a 404 page (Cloudflare Pages then answers unknown paths with a real 404 instead of the app)', () => {
    const notFound = readFileSync('public/404.html', 'utf8');
    expect(notFound).toContain('<meta name="robots" content="noindex">');
    expect(notFound).toContain('href="/"');
    // results are opened with ?r=<token> on the home page, never with a path, so no rewrite is needed
    expect(page).toContain('`${location.origin}/?r=${encodeURIComponent(state.publicToken||\'\')}`');
  });
});
