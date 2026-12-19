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

const answerSets = JSON.parse(readFileSync('tests/fixtures/answer-sets.json', 'utf8')) as Record<string, unknown>[];

function snapshotFor(set: Record<string, unknown>) {
  const content = loadSeedContent();
  const { id: _id, ...answers } = set;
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
    for (const name of ['getProfileType', 'getOpening', 'getStrengths', 'getCareerFit', 'getChallenge', 'getNextSteps', 'scoreJobs']) {
      expect(fnSource(page, name), name).toBe(fnSource(legacy, name));
    }
  });

  it('keeps the legacy roadmap builder body unchanged (renamed legacyRoadmapHTML)', () => {
    const body = (s: string) => s.slice(s.indexOf('\n'));
    expect(body(fnSource(page, 'legacyRoadmapHTML'))).toBe(body(fnSource(legacy, 'buildRoadmapHTML')));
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
    expect(block('/fonts/*')).toContain('Cache-Control: public, max-age=31536000, immutable');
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
      expect(t, f).toContain('/fonts/fonts.css');
    }
    expect(readFileSync('public/fonts/fonts.css', 'utf8')).not.toMatch(/https?:/);
  });

  it('gives the save request 30 s', () => {
    expect(html).toMatch(/api\('POST','\/api\/submissions',\{[^\n]*\},30000\)/);
  });

  it('shows the conservative AI notice (Google may use the text) on the free-text step', () => {
    const step = fnSource(page, 'freeTextHTML');
    expect(step).toContain('improve its products');
    expect(step).toContain("/privacy.html");
  });
});
