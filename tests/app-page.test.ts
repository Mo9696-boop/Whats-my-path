import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { buildResult } from '../src/engine/result';
import { validateAnswers } from '../src/engine/validate';
import type { RoadmapSection } from '../src/engine/types';
import { loadCountries, loadSeedContent } from './helpers/content';
import { visibleText } from '../scripts/legacy-harness.mjs';
import { FRAMED, framed } from '../scripts/build-frame.mjs';

// Tests the browser code of public/index.html directly: its rendering helpers are pulled out of the
// inline script by name and run in a vm (the full page script needs a DOM and the API).

const scriptOf = (path: string) => readFileSync(path, 'utf8').match(/<script>([\s\S]*?)<\/script>/)![1];
const page = scriptOf('public/index.html');
const siteCss = readFileSync('public/app/site.css', 'utf8');
const fitJs = readFileSync('public/app/fit.js', 'utf8');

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
vm.runInContext(['esc', 'rich', 'parsePlan', 'tickHTML', 'weekHTML', 'planHTML', 'topMissing', 'mapPoints'].map((n) => fnSource(page, n)).join('\n'), ctx);
vm.runInContext(`const state={plan:{week:0}};const planDone=()=>new Set(['week-1-hour-1:0']);const tt=(k)=>k;const MAP_PAD=26,MAP_LEARN=6;const lacks=j=>j.skills?.missing||j.asks||[];const askedOf=j=>(j.skills?.have?.length||0)+lacks(j).length;`, ctx);
const esc = (v: unknown): string => vm.runInContext('esc', ctx)(v);
const rich = (v: unknown): string => vm.runInContext('rich', ctx)(v);
const roadmapHTML = (s: RoadmapSection[]): string => vm.runInContext('planHTML', ctx)(s);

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

describe('planHTML (snapshot roadmap sections)', () => {
  it('shows every text of the plan for every fixture answer set', () => {
    for (const set of answerSets) {
      const { roadmap } = snapshotFor(set);
      const shown = visibleText(roadmapHTML(roadmap.sections)).replace(/\s+/g, ' ');
      const clean = (v: string) => v.replace(/\*\*|^✓ /g, '').replace(/\s+/g, ' ').trim();
      for (const s of roadmap.sections.filter((x) => /^(week|template)-\d/.test(x.id))) {
        for (const text of [s.title, ...s.paragraphs.filter((p) => p !== '⌄'), ...s.items]) expect(shown).toContain(clean(text));
      }
    }
  });

  it('has 12 weeks, one shown, and a box to tick for each action, ticked when it was done', () => {
    const { roadmap } = snapshotFor(answerSets[0]);
    const html = roadmapHTML(roadmap.sections);
    expect(html.match(/class="stop"/g)).toHaveLength(12);
    expect(html.match(/class="wk" data-wk="\d+">/g)).toHaveLength(1);
    const actions = roadmap.sections.filter((s) => /^week-\d+-hour-\d+$/.test(s.id)).flatMap((s) => s.items);
    expect(html.match(/data-tick="week-/g)).toHaveLength(actions.length);
    expect(html.match(/ checked>/g)).toHaveLength(1);
    expect(html).not.toContain('**');
  });

  it('is empty without a plan', () => expect(vm.runInContext('planHTML', ctx)(undefined)).toBe(''));

  it('never lets section text become markup', () => {
    const hostile: RoadmapSection[] = [
      { id: 'your-rhythm', title: 'x', paragraphs: ['**<em>h2</em>**', 'p **<img src=x onerror=alert(1)>**'], items: [] },
      { id: 'week-1', title: 'Week 1 — <i>w</i>', paragraphs: ['KPI: <u>k</u>', '⌄'], items: [] },
      { id: 'week-1-hour-1', title: '<svg onload=x>', paragraphs: [], items: ['<a href=javascript:x>y</a>'] },
      { id: 'week-1-triggers', title: '<b>t</b>', paragraphs: [], items: ['<script>x</script>'] },
      { id: 'template-1', title: '<b>t</b>', paragraphs: ['<script>x</script>'], items: [] },
    ];
    const html = roadmapHTML(hostile);
    for (const tag of ['<script', '<img', '<b>', '<i>', '<u>', '<em', '<svg', '<a ']) expect(html).not.toContain(tag);
  });
});

describe('career map', () => {
  const run = (name: string) => vm.runInContext(name, ctx);
  const careers = [
    { score: 80, skills: { have: ['a'], missing: ['b', 'c'] } },
    { score: 60, skills: { have: [], missing: ['b'] } },
    { score: 70, skills: { have: ['a'], missing: ['c'] } },
  ];

  it('places careers by score and share of skills, and learning a skill only moves the ones that ask for it', () => {
    const before = run('mapPoints')(careers, new Set());
    expect(before.map((p: { y: number }) => p.y)).toEqual([1, 0, 0.5]);
    expect(before[0].x).toBeCloseTo(1 / 3);
    const after = run('mapPoints')(careers, new Set(['b']));
    expect(after[1].x).toBe(1);
    expect(after[2].x).toBe(before[2].x);
  });

  it('is drawn when the skills question was skipped, and ticking a skill moves the careers', () => {
    const skipped = [{ score: 5, asks: ['a', 'b'] }, { score: 4, asks: ['a'] }];
    expect(run('mapPoints')(skipped, new Set()).map((p: { x: number }) => p.x)).toEqual([0, 0]);
    expect(run('mapPoints')(skipped, new Set(['a'])).map((p: { x: number }) => p.x)).toEqual([0.5, 1]);
    expect(run('topMissing')(skipped).map((x: unknown[]) => x[0])).toEqual(['a']);
  });

  it('is not drawn for an old result without any skill', () => {
    expect(run('mapPoints')([{ score: 5 }, { score: 4, skills: { have: [], missing: [] } }], new Set())).toHaveLength(0);
  });

  it('offers the skills missing from at least two careers', () => {
    expect(run('topMissing')(careers).map((x: unknown[]) => x[0])).toEqual(['b', 'c']);
  });

});

describe('when the result cannot be computed', () => {
  it('offers another try and never shows a result from another calculation', () => {
    expect(page).toContain('state.saveError=false;state.loading=true');
    expect(page).toContain('else if(state.saveError)html=saveErrorHTML();');
    expect(page).not.toMatch(/legacySnapshot|scoreJobs|getProfileType|const JOBS=/);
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
    await api('GET', '/api/results/x');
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

  it('stores only the language, the ticked actions and the follow-up of this browser, no cookies', () => {
    const sets = [...page.matchAll(/localStorage\.setItem\(([^,]+),/g)].map((m) => m[1]);
    const gets = [...page.matchAll(/localStorage\.getItem\(([^)]+)\)/g)].map((m) => m[1]);
    expect(sets).toEqual(['planKey()', "'lang'"]);
    expect(gets).toEqual(["'lang'", 'planKey(']);
    expect(page.replace(/^\s*\/\/.*$/gm, '')).not.toMatch(/sessionStorage|document\.cookie|localStorage\.(clear|key)|localStorage\[/);
    // the key holds 8 characters of the 43 of the result token: not enough to open the result
    expect(page).toContain("const planKey=()=>'plan:'+String(state.publicToken||'').slice(0,8)+");
    expect(fnSource(fitJs, 'deleteMyResult')).toContain("clearPlans()");
    const store = readFileSync('public/app/store.js', 'utf8');
    expect(store + fitJs).not.toMatch(/sessionStorage|document\.cookie/);
    expect([...store.matchAll(/setItem\(([^,]+),/g)].map((m) => m[1])).toEqual(['KEY']);
    // the switch stores the language and re-renders
    const setLang = fnSource(page, 'setLang');
    expect(setLang).toContain("localStorage.setItem('lang',l)");
    expect(setLang).not.toMatch(/token/i);
  });

  it('sends the current language to the API (content, submissions, analysis)', () => {
    expect(page).toContain('/api/content/diagnostic?lang=${l}');
    expect(page).toMatch(/api\('POST','\/api\/submissions',\{quiz:'diagnostic',lang:LANG,/);
    expect(fnSource(page, 'writeAnalysis')).toContain('/analysis?lang=${LANG}');
  });

  it('keeps the promises it makes: no sign-up, no hidden dashboard, no written analysis for everyone', () => {
    expect(page).not.toMatch(/\/api\/(emails|stats|jobs)|fdot|communityHTML|shareHTML/);
    for (const l of ['fr', 'en'] as const) expect(JSON.stringify([ui[l].intro.end, ui[l].metaDesc])).not.toMatch(/analyse écrite|written analysis/);
    for (const f of ['public/index.html', 'public/methode.html', 'public/privacy.html']) expect(readFileSync(f, 'utf8'), f).not.toMatch(/type="email"|Penseur des données|email address linked/);
  });

  it('works without single-letter shortcuts and says what to do without JavaScript', () => {
    expect(page).not.toMatch(/KEYS|stepItems|opt-key/);
    expect(readFileSync('public/index.html', 'utf8')).toMatch(/<noscript>[^]*href="\/metiers\/"[^]*<\/noscript>/);
  });

  it('keeps the answers in this browser until the result is saved, without the free text, and lets the reader erase them', () => {
    expect(fnSource(page, 'saveDraft')).toContain('a:answers()');
    expect(fnSource(page, 'answers')).not.toMatch(/freeText|free_text/);
    expect(fnSource(page, 'startLoading')).toContain('Store.write({draft:null,');
    expect(fnSource(page, 'clearDraft')).toContain('Store.write({draft:null})');
    const privacy = readFileSync('public/privacy.html', 'utf8');
    expect(privacy).toMatch(/30 jours au plus/);
    expect(privacy).toMatch(/30 days at most/);
    expect(page).toContain('const DRAFT_DAYS=30;');
  });

  it('names the publisher and the host in the legal notice, linked from every page', () => {
    const legal = readFileSync('public/mentions-legales.html', 'utf8');
    for (const x of ['Mohamad AL HAJJ', 'contact@lavalorisation.com', 'Cloudflare, Inc.', '101 Townsend St.', '+1 650 319 8930']) expect(legal.split(x).length - 1, x).toBeGreaterThanOrEqual(2);
    for (const f of ['public/index.html', 'public/metiers/index.html', 'public/offre.html', 'public/privacy.html']) expect(readFileSync(f, 'utf8'), f).toContain('href="/mentions-legales"');
  });

  it('has terms of use in both languages, linked from every page', () => {
    const html = readFileSync('public/conditions.html', 'utf8');
    const [, fr, en] = html.match(/<section id="fr"[^>]*>([\s\S]*?)<\/section>\s*<section id="en"[^>]*>([\s\S]*?)<\/section>/)!;
    expect(fr.match(/<h2>/g)).toHaveLength(10);
    expect(en.match(/<h2>/g)).toHaveLength(10);
    expect(fr).toMatch(/gratuit et sans compte/);
    expect(fr.replace(/<[^>]+>/g, ' ')).not.toMatch(/ [:;?!»]|·|\bnous\b/i);
    expect(html).toContain('<link rel="canonical" href="https://www.xn--laprs-thse-26ae.fr/conditions">');
    expect(html).not.toMatch(/Mentions légales ·|Legal notice ·/);
    for (const f of ['index', 'metiers/index', 'offre', 'explorer', 'privacy']) expect(readFileSync(`public/${f}.html`, 'utf8'), f).toContain('href="/conditions"');
  });

  it('has the same UI keys in both languages', () => {
    expect(Object.keys(ui.fr).sort()).toEqual(Object.keys(ui.en).sort());
    expect(Object.keys(ui.fr.intro).sort()).toEqual(Object.keys(ui.en.intro).sort());
  });

  it('speaks in the first person singular: no author "nous" / "we" in the UI strings', () => {
    expect(uiPart('fr')).not.toMatch(/\b(nous|nos|notre|nôtre|nôtres)\b/i);
    expect(uiPart('en')).not.toMatch(/\b(we|our|ours|us)\b|\blet'?s\b/i);
    expect(ui.fr.intro.no1.text).toContain('Il y en a [[204]]');
    expect(ui.en.intro.no1.text).toContain('There are [[204]]');
  });

  it('says 204 careers, never "80+", and has no placeholder URLs or Claude teaser left', () => {
    for (const f of ['public/index.html', 'public/privacy.html']) {
      const t = readFileSync(f, 'utf8');
      expect(t, f).not.toContain('80+');
      expect(t, f).not.toMatch(/yourusername|github\.io|Claude will/);
    }
    expect(uiPart('fr')).toContain('Il y en a [[204]]');
    expect(uiPart('fr')).not.toContain('quatre-vingts');
    expect(uiPart('fr')).not.toContain('cinquante');
    expect(uiPart('en')).toContain('There are [[204]] to explore');
    expect(readFileSync('public/index.html', 'utf8')).toContain('<meta property="og:url" content="https://www.xn--laprs-thse-26ae.fr/">');
  });

  it('writes French without the point médian', () => {
    expect(uiPart('fr')).not.toContain('·e');
  });
});

describe('results page and trust signals (phase 1, task 3)', () => {
  const html = readFileSync('public/index.html', 'utf8');

  it('puts the result in four tabs, with what keeps or deletes it below every tab', () => {
    const src = fnSource(page, 'resultsHTML');
    expect(page).toContain("const TABS=['paths','plan','skills','apply'];");
    const order = ['pathsHTML(all)', 'refineHTML(all)', 'more-btn', 'analysisTopHTML(an)', 'plan:roadmapHTML()', 'skills:mapHTML(snap)', 'toolsHTML()', 'pdf-btn', 'role="tablist"', 'role="tabpanel"', 'linkBoxHTML()'];
    const at = order.map((k) => src.indexOf(k));
    for (const [i, k] of order.entries()) expect(at[i], k).toBeGreaterThan(-1);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it('says when no career shown is within reach, instead of « look at this one first »', () => {
    const c = vm.createContext({}), from = fitJs.indexOf('const allFar=');
    vm.runInContext(fitJs.slice(from, fitJs.indexOf('\n', from)).replace('const ', 'var '), c);
    const far = (...s: string[]) => vm.runInContext('allFar', c)(s.map((status) => ({ fit: { status } })));
    expect([far('longer', 'longer'), far('longer', 'prepare'), far()]).toEqual([true, false, false]);
    expect(fnSource(fitJs, 'pathsHTML')).toContain("tt('farNote')");
    expect(fnSource(fitJs, 'leadHTML')).toContain("far?'leadFar'");
  });

  it('asks before erasing the answers', () => {
    for (const ok of [true, false]) {
      const done: string[] = [];
      vm.runInNewContext(`(${fnSource(page, 'clearDraft')})()`, { confirm: () => ok, t: (x: string) => x, Store: { write: () => done.push('erased') }, restart: () => done.push('restart') });
      expect(done).toEqual(ok ? ['erased', 'restart'] : []);
    }
  });

  it('leaves five seconds at most to read what is compared, and none after a failed save', () => {
    const ms = [...page.matchAll(/LOAD_(?:READ|KEPT)_MS=(\d+)/g)].map((m) => Number(m[1]));
    expect(ms).toHaveLength(2);
    expect(ms[0] + ms[1]).toBeLessThanOrEqual(5000);
    const src = fnSource(page, 'startLoading');
    expect(src.indexOf('readLoading(since)')).toBeGreaterThan(src.indexOf('if(saved)'));
    expect(src.indexOf('readLoading(since)')).toBeLessThan(src.indexOf('}else{'));
  });

  it('lists only the answers given while loading', () => {
    const run = (state: object) => vm.runInNewContext(`(${fnSource(page, 'loadFacts')})()`, { LANG: 'fr', UI: ui, EDU: [{ id: 'pg', l: 'pg' }], state, content: { careers: Array(204).fill({}) }, optLabel: (_: string, id: string) => id });
    expect(run({ field: 'law', edu: 'pg', know: new Set(), exp: null, goals: new Set(['rd']) }).map((x: string[]) => x[1])).toEqual(['204 métiers à comparer', 'law', 'pg', 'rd']);
    expect(run({ field: 'law', edu: 'pg', know: new Set(['a', 'b']), exp: 'none', goals: new Set(['rd']) })).toHaveLength(6);
  });

  it('has no trace of the former plan generator', () => {
    expect(page).not.toContain('generateRoadmap');
  });

  it('shows the analysis only when it is a personal one', () => {
    const c = vm.createContext({ LANG: 'fr', UI: ui, state: { result: null } });
    vm.runInContext(['frTypo', 'fx', 't', 'esc'].map((n) => fnSource(page, n)).join('\n'), c);
    vm.runInContext('const tt=(key,...a)=>esc(t(key,...a));', c);
    for (const k of ['const firstSentence=', 'const stepsHTML=']) vm.runInContext(page.slice(page.indexOf(k), page.indexOf('\n', page.indexOf(k))), c);
    vm.runInContext(fnSource(page, 'analysisTopHTML'), c);
    const an = { opening: 'o', strengths: 's', careerFit: 'f', challenge: 'c', nextSteps: ['Un. Détail.', 'deux', 'trois', 'quatre'] };
    expect(vm.runInContext('analysisTopHTML', c)(an)).toBe(''); // no stock text: the section exists only for a personal analysis
    vm.runInContext("state.analysisSource='ai'", c);
    const rest = vm.runInContext('analysisTopHTML', c)(an) as string;
    expect(rest).toContain('<details class="fold" open>');
    expect(rest).toContain('Un. Détail.');
    expect(rest).toContain('quatre');
  });

  it('shows profile and careers in the current language when the result was saved in the other one', () => {
    const texts: Record<string, unknown> = {};
    const c = vm.createContext({ LANG: 'en', content: null as unknown, state: { texts } });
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
    expect(localSnap(snap)).toEqual(snap); // content not loaded yet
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
    expect(out.analysis).toBe(snap.analysis); // until the server has written it again in the other language
    texts.en = { analysis: { opening: 'text' }, roadmap: { sections: [] } };
    expect(localSnap(snap).analysis).toEqual({ opening: 'text' });
    expect(localSnap({ ...snap, lang: 'en' }).profile.name).toBe('Le Penseur des données');
  });

  it('names the profile from the content, with the activities the person chose', () => {
    const c = vm.createContext({
      content: { profileTypes: [{ id: 'bridge_builder', name: 'The Bridge Builder' }] },
      tx: (s: unknown) => String(s ?? ''), esc: (s: string) => s.replace(/</g, '&lt;'), low: (s: string) => s.toLowerCase(),
      tt: (k: string) => k, colon: () => ':', catInfo: (id: string) => ({ label: `<${id}>` }),
    });
    vm.runInContext(fnSource(page, 'profileHTML'), c);
    const html = vm.runInContext('profileHTML', c) as (p: unknown, cats?: string[]) => string;
    const out = html({ id: 'bridge_builder', name: 'Le Bâtisseur de ponts', also: { id: 'x', name: 'Other' } }, ['writing', 'ops']);
    expect(out).toContain('The Bridge Builder');
    expect(out).toContain('&lt;writing>, &lt;ops>.');
    expect(out).toContain('Other.');
    expect(html({ id: 'old', name: 'Ancien' })).not.toContain('profFrom');
    expect(html(undefined)).toBe('');
  });

  it('counts the questions the same way everywhere: 10 questions plus 1 optional', () => {
    const quiz = JSON.parse(readFileSync('content/seed/quiz-diagnostic.json', 'utf8')) as { questions: unknown[] };
    // 11 questions on 10 screens (work style and risk share one), then the optional free text; the others are only
    // offered after a first result
    expect(quiz.questions.filter((q) => (q as { step: number }).step <= 10)).toHaveLength(11);
    expect(quiz.questions).toHaveLength(18);
    expect(page).toMatch(/const FREE_STEP=10,RESULT_STEP=11;/);
    expect(ui.fr.introStats[1]).toEqual(['10', 'questions et 1 facultative']);
    expect(ui.en.introStats[1]).toEqual(['10', 'questions plus 1 optional']);
    expect(ui.fr.intro.end.text).toContain('10 questions');
    expect(ui.en.intro.end.text).toContain('10 questions');
    expect(ui.fr.metaDesc).toContain('10 questions et 1 facultative');
    expect(ui.en.metaDesc).toContain('10 questions plus 1 optional');
    expect(html).toMatch(/<meta name="description" content="[^"]*10 questions et 1 facultative/);
    expect(ui.fr.qOf(3, 9)).toBe('Question 3 sur 9');
    for (const f of ['public/index.html', 'public/methode.html']) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/\b(8|9) questions\b|Question 11 (sur|of) 11|huit questions|neuf questions/i);
    }
  });

  it('says 204 careers and has exactly 204 published careers', () => {
    const careers = JSON.parse(readFileSync('content/seed/careers.json', 'utf8')) as { published: boolean }[];
    expect(careers.filter((c) => c.published)).toHaveLength(204);
    expect(ui.fr.introStats[0][0]).toBe('204');
    expect(ui.en.introStats[0][0]).toBe('204');
    const methode = readFileSync('public/methode.html', 'utf8');
    expect(methode).toContain('204 métiers');
    expect(methode).toContain('the 204 careers');
    expect(methode).not.toMatch(/quatre-vingts|\b80 careers/);
  });

  it('names every AI provider under the free text, like privacy.html', () => {
    for (const lang of ['fr', 'en'] as const) {
      expect(ui[lang].aiNotice).toContain('Google (Gemini)');
      expect(ui[lang].aiNotice).toContain('Groq');
      expect(ui[lang].aiNotice).toContain('Cloudflare');
    }
    const privacy = readFileSync('public/privacy.html', 'utf8');
    expect(privacy).toContain('Google (Gemini)');
    expect(privacy).toContain('Cloudflare (Workers AI)');
    expect(privacy).toContain('Groq');
    expect(page).not.toMatch(/Mistral/);
  });

  it('gives the language switch, and the footer links on a phone, a 44 px tap target', () => {
    expect(siteCss).toMatch(/\.lang button\{[^}]*min-height:44px/);
    expect(siteCss.slice(siteCss.indexOf('@media (max-width:800px)'))).toMatch(/\.ft a\{min-height:44px\}/);
  });

  it('frames the plan for every rhythm, not only an active job search', () => {
    expect(ui.fr.rmTitle).toBe('Votre plan sur 90 jours, à votre rythme');
    expect(ui.en.rmTitle).toBe('Your 90-day plan, at your own pace');
    expect(uiPart('fr')).not.toContain('décrocher une offre');
    expect(uiPart('en')).not.toContain('land a job offer');
  });

  it('links the method page from the footer and the results', () => {
    const frame = FRAMED['index.html'].join('');
    for (const href of ['/methode', '/metiers/', '/outils/']) expect(frame, href).toContain(`href="${href}"`);
    expect(fnSource(page, 'resultsHTML')).toContain('href="/methode"');
    expect(fnSource(page, 'careerHTML')).toContain('/metiers/${encodeURIComponent(careerPages[j.id])}');
  });

  it('declares a 1200×630 og:image and a large Twitter card', () => {
    expect(html).toContain('<meta property="og:image" content="https://www.xn--laprs-thse-26ae.fr/img/og.png">');
    expect(html).toContain('<meta property="og:image:width" content="1200">');
    expect(html).toContain('<meta property="og:image:height" content="630">');
    expect(html).toMatch(/<meta property="og:image:alt" content="[^"]+">/);
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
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
    for (const tag of ['<meta name="referrer" content="strict-origin-when-cross-origin">', '/fonts/fonts.css?v=2', 'href="/favicon.svg"', '<link rel="canonical" href="https://www.xn--laprs-thse-26ae.fr/methode">']) {
      expect(methode).toContain(tag);
    }
  });

  it('serves a real robots.txt and a sitemap of the home, method, privacy, dictionary, application tools and career pages', () => {
    const robots = readFileSync('public/robots.txt', 'utf8');
    expect(robots).toContain('Sitemap: https://www.xn--laprs-thse-26ae.fr/sitemap.xml');
    expect(robots).toContain('Disallow: /api/');
    const locs = [...readFileSync('public/sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs.slice(0, 7)).toEqual(['https://www.xn--laprs-thse-26ae.fr/', 'https://www.xn--laprs-thse-26ae.fr/methode', 'https://www.xn--laprs-thse-26ae.fr/privacy', 'https://www.xn--laprs-thse-26ae.fr/mentions-legales', 'https://www.xn--laprs-thse-26ae.fr/conditions', 'https://www.xn--laprs-thse-26ae.fr/metiers/', 'https://www.xn--laprs-thse-26ae.fr/outils/']);
    expect(locs.slice(7, 13)).toEqual(['explorer', 'publications', 'dictionnaire', 'offre', 'cv', 'entretien'].map((k) => `https://www.xn--laprs-thse-26ae.fr/${k}`));
    // the rest are the generated career pages (scripts/build-career-pages.mjs)
    for (const loc of locs.slice(13)) expect(loc).toMatch(/^https:\/\/www\.xn--laprs-thse-26ae\.fr\/metiers\/[a-z0-9-]+$/);
    expect(readFileSync('public/privacy.html', 'utf8')).not.toContain('noindex');
  });

  it('has a 404 page (Cloudflare Pages then answers unknown paths with a real 404 instead of the app)', () => {
    const notFound = readFileSync('public/404.html', 'utf8');
    expect(notFound).toContain('<meta name="robots" content="noindex">');
    expect(notFound).toContain('href="/"');
    // results are opened with ?r=<token> on the home page, never with a path, so no rewrite is needed
    expect(page).toContain('`${location.origin}/#r=${encodeURIComponent(state.publicToken||\'\')}`');
  });
});

describe('one frame for every page', () => {
  it('keeps the pages written by hand on the shared header and footer (run scripts/build-frame.mjs after changing them)', () => {
    for (const name of Object.keys(FRAMED)) expect(readFileSync(`public/${name}`, 'utf8'), name).toBe(framed(name));
  });

  it('gives every page the menu, one stylesheet for the frame and no grid background', () => {
    const pages = ['index', 'methode', 'privacy', '404', 'conditions', 'offre', 'cv', 'entretien', 'suivi', 'dictionnaire', 'explorer', 'publications', 'outils/index', 'metiers/index', 'metiers/data-scientist'];
    for (const p of pages) {
      const h = readFileSync(`public/${p}.html`, 'utf8');
      expect(h.match(/<header class="hd">/g), p).toHaveLength(1);
      expect(h.match(/<footer class="ft">/g), p).toHaveLength(1);
      expect(h, p).toContain('<link rel="stylesheet" href="/app/site.css">');
      expect(h, p).not.toContain('background-size:28px');
      // the two languages of the frame come from its attributes
      expect(h.match(/data-fr="[^"]+" data-en="[^"]+"/g)!.length, p).toBeGreaterThan(12);
    }
  });
});

describe('follow-up questions of the diagnostic', () => {
  const block = page.slice(page.indexOf('const FOLLOW={'), page.indexOf('function answers(){'));
  const run = (state: Record<string, unknown>, code: string) => {
    const c = vm.createContext({
      state: { location: null, country: null, timeline: null, field: null, exp: null, follow: {}, ...state },
      content: { specialties: { chemistry: ['orgchem', 'tox'] } },
      opts: (id: string) => (id === 'spec' ? ['orgchem', 'tox', 'optics', 'none'] : id === 'french' ? ['pro', 'basic'] : id === 'prep' ? ['now', 'm3', 'm12'] : ['team', 'none']).map((x) => ({ id: x, l: x })),
      esc: (x: string) => x, tx: (x: string) => x, tt: (x: string) => x, qText: (x: string) => x,
    });
    return vm.runInContext(`${block};${code}`, c);
  };
  it('asks only when the answer above makes it matter', () => {
    expect(run({ location: 'germany' }, "followHTML('location')")).toBe('');
    expect(run({ location: 'germany', country: 'FR' }, "followHTML('location')")).toBe('');
    expect(run({ location: 'france' }, "followHTML('location')")).toContain('data-follow="french"');
    expect(run({ timeline: 'gt18' }, "followHTML('timeline')")).toBe('');
    expect(run({ timeline: 'lt6' }, "followHTML('timeline')")).toContain('data-v="now"');
    expect(run({ exp: 'lt2' }, "followHTML('exp')")).toBe('');
    expect(run({ exp: 'gt5' }, "followHTML('exp')")).toContain('data-follow="lead"');
    expect(run({ field: 'law' }, "followHTML('field')")).toBe('');
    const chem = run({ field: 'chemistry' }, "followHTML('field')");
    expect(chem).toContain('data-v="orgchem"');
    expect(chem).toContain('data-v="none"');
    expect(chem).not.toContain('optics');
  });
  it('drops a follow-up when the answer above no longer asks for it', () => {
    const f = { french: 'basic', prep: 'now', spec: ['orgchem', 'optics'], lead: 'team' };
    expect({ ...run({ follow: f, location: 'france', timeline: 'done', field: 'chemistry', exp: 'gt5' }, 'followAnswers()') }).toEqual({ french: 'basic', prep: 'now', spec: ['orgchem'], lead: 'team' });
    expect({ ...run({ follow: f, location: 'uk', timeline: 'gt18', field: 'law', exp: 'none' }, 'followAnswers()') }).toEqual({});
  });
  it('« none of these » and a speciality exclude each other', () => {
    expect([...run({ field: 'chemistry' }, "setFollow('spec','orgchem');setFollow('spec','none');state.follow.spec")]).toEqual(['none']);
    expect([...run({ field: 'chemistry' }, "setFollow('spec','none');setFollow('spec','orgchem');setFollow('spec','tox');state.follow.spec")]).toEqual(['orgchem', 'tox']);
    expect(run({ exp: 'gt5' }, "setFollow('lead','team');setFollow('lead','team');state.follow.lead")).toBeNull();
  });
});

describe('Back button on the result', () => {
  type Entry = Record<string, unknown> | null;
  /** The tab and Back code of the page, with a small browser history. */
  function result(tab = 'paths') {
    const entries: Entry[] = [{ step: 11, back: true, saved: true }];
    const c = vm.createContext({
      RESULT_STEP: 11, state: { tab, step: 11, deleteToken: 'k', result: {}, view: null },
      history: { get state() { return entries[entries.length - 1]; }, pushState: (e: Entry) => entries.push(e), replaceState: (e: Entry) => { entries[entries.length - 1] = e; } },
      opened: [] as string[], Store: { read: () => ({ key: 'k' }) }, introStop: () => {}, placeResult: () => {},
      openOwner: (key: string) => { c.opened.push(key); return Promise.resolve(); },
    });
    vm.runInContext(['pushTab', 'reopenResult'].map((n) => fnSource(page, n)).join('\n'), c);
    return { c, entries };
  }

  it('makes each opened tab a step, and the same tab none', () => {
    const { c, entries } = result();
    vm.runInContext("pushTab('plan')", c);
    expect(entries.map((e) => e?.tab)).toEqual(['paths', 'plan']);
    c.state.tab = 'plan';
    vm.runInContext("pushTab('plan')", c);
    expect(entries).toHaveLength(2);
  });

  it('opens the saved result again, and nothing for a question or a result that was not saved', () => {
    const { c } = result();
    expect(vm.runInContext('reopenResult({step:11,saved:true})', c)).toBe(true);
    expect(c.opened).toEqual(['k']);
    expect(vm.runInContext('reopenResult({step:4,back:true})', c)).toBe(false);
    expect(vm.runInContext('reopenResult({step:11})', c)).toBe(false);
    expect(vm.runInContext('reopenResult(null)', c)).toBe(false);
    expect(c.opened).toHaveLength(1);
  });
});
