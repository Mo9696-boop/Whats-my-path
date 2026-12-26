import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { buildResult } from '../src/engine/result';
import type { Answers } from '../src/engine/types';
import { loadSeedContent } from './helpers/content';

// Runs public/app/{texts,fit}.js with the few helpers of index.html they lean on: every code the engine can send must
// become a sentence, in both languages, and nothing from the data may reach the page unescaped.
const content = loadSeedContent();
const pages = JSON.parse(readFileSync('public/metiers/pages.json', 'utf8')) as Record<string, string>;
const src = (f: string) => readFileSync(`public/app/${f}`, 'utf8');

function pageFor(lang: 'fr' | 'en', snapshot: unknown, kept: Record<string, { s: string }> = {}) {
  const store = { careers: kept };
  const c = vm.createContext({
    LANG: lang, content: { ...content, careers: content.careers.map((x) => ({ id: x.id, title: x.title[lang] })) }, careerPages: pages, Store: { read: () => store, write: (p: object) => Object.assign(store, p) },
    ev: () => {}, document: { addEventListener() {}, getElementById: () => null }, render() {}, resultSnap: () => snapshot, shownSnap: () => snapshot,
    state: { deleteToken: 'k', answers: { location: 'FR' }, fbMsg: '', target: null },
  });
  vm.runInContext(`${src('texts.js')}
    const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[m]);
    const tx=s=>String(s??''),t=(k,...a)=>{const v=UI_RESULT[LANG][k]??'['+k+']';return typeof v==='function'?v(...a):v;},tt=(k,...a)=>esc(t(k,...a));
    const optLabel=(set,id)=>{const o=content.options[set].find(x=>x.id===id);if(!o)throw new Error(set+' '+id);return o.label[LANG];};
    const opts=set=>content.options[set].map(o=>({id:o.id,l:o.label[LANG]})),qText=id=>content.quiz.questions.find(q=>q.id===id).prompt[LANG];
    const catInfo=id=>({label:content.categories.find(x=>x.id===id).label[LANG]}),knowName=id=>esc(optLabel('know',id)),sectorLabel=s=>s,lacks=j=>j.skills?.missing||j.asks||[];
    ${src('fit.js')}`, c);
  return c;
}
const people = (JSON.parse(readFileSync('tests/eval/cases-working.json', 'utf8')) as { answers: Record<string, unknown> }[]).map(
  (x) => ({ ...x.answers, lead: Array.isArray(x.answers.lead) ? (x.answers.lead.includes('team') ? 'team' : 'none') : x.answers.lead }) as unknown as Answers,
);

describe.each(['fr', 'en'] as const)('result cards (%s)', (lang) => {
  it('puts every reason, limit, requirement and next step into words', () => {
    for (const [i, a] of [...people, { ...people[0], know: undefined, exp: undefined, spec: undefined }].entries()) {
      const snap = buildResult(a, content, lang).snapshot;
      const c = pageFor(lang, snap);
      const html = (vm.runInContext('pathsHTML', c)(snap.careers) as string) + snap.careers.map((j, k) => vm.runInContext('fitRowHTML', c)(j, k)).join('') + vm.runInContext('refineHTML', c)(snap.careers);
      // one path in full, two alternatives
      expect(html.match(/<article class="lead"/g), `case ${i}`).toHaveLength(1);
      expect(html.match(/<article class="alt"/g), `case ${i}`).toHaveLength(2);
      // [key] marks a text that does not exist in the table; skHave, skMiss, skHead and seePage live in index.html
      expect(html.replace(/\[(skHave|skMiss|skHead|seePage)\]/g, ''), `case ${i}`).not.toMatch(/undefined|null|NaN|\[[a-zA-Z]+\]|=>/);
      expect(html.replace(/href="[^"]*"/g, '')).not.toMatch(/\d\s?%/); // no probability
      // missing experience never reads « a targeted preparation »: a first post, and its beginner ads
      const lead = snap.careers[0].fit!;
      if (lead.first && lead.next !== 'check') expect(html, `case ${i}`).toContain('experience=debutant');
    }
  });

  it('escapes what comes from the data and leaves out the careers set aside', () => {
    const snap = buildResult(people[0], content, lang).snapshot;
    const first = snap.careers[0];
    const bad = { ...snap, careers: [{ ...first, title: '<img src=x onerror=1>' }, ...snap.careers.slice(1)] };
    const c = pageFor(lang, bad);
    expect(vm.runInContext('pathsHTML', c)(bad.careers)).not.toContain('<img');
    const c2 = pageFor(lang, snap, { [first.id]: { s: 'rejected' } });
    const { first: three, aside } = vm.runInContext('splitCareers', c2)(snap.careers) as { first: { id: string }[]; aside: { id: string }[] };
    expect(three.map((x) => x.id)).toEqual(snap.careers.slice(1, 4).map((x) => x.id));
    expect(aside.map((x) => x.id)).toEqual([first.id]);
  });

  it('shows in full the alternative the reader opens, and the first path again once it is set aside', () => {
    const snap = buildResult(people[0], content, lang).snapshot;
    const c = pageFor(lang, snap);
    const lead = () => /data-aim="([^"]+)"/.exec(vm.runInContext('pathsHTML', c)(snap.careers) as string)![1];
    expect(lead()).toBe(snap.careers[0].id);
    vm.runInContext(`state.lead=${JSON.stringify(snap.careers[1].id)}`, c);
    expect(lead()).toBe(snap.careers[1].id);
    vm.runInContext('state.lead="gone"', c);
    expect(lead()).toBe(snap.careers[0].id);
  });
});

it('has the same texts in both languages, in the first person singular', () => {
  const T = vm.runInContext(`${src('texts.js')};UI_RESULT`, vm.createContext({})) as Record<string, Record<string, unknown>>;
  const keys = (o: object): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? [k, ...keys(v).map((x) => `${k}.${x}`)] : [k])).sort();
  expect(keys(T.fr)).toEqual(keys(T.en));
  expect(src('texts.js')).not.toMatch(/\b(nous|notre|nos)\b|\b(we|our|us)\b|—|·/i);
});

describe.each(['fr', 'en'] as const)('does it help (%s)', (lang) => {
  const page = (kept: object, count = true) => {
    const c = pageFor(lang, { careers: [] });
    const sent: unknown[] = [];
    Object.assign(c, { canCount: () => count, ev: (n: unknown) => sent.push(n), location: { origin: 'https://www.xn--laprs-thse-26ae.fr' } });
    (vm.runInContext('Store', c) as { write(p: object): void }).write({ key: 'k', ...kept });
    return { c, sent, html: () => vm.runInContext('afterHTML()', c) as string };
  };

  it('asks again only the person who answered before, and sends both answers together, once', () => {
    expect(page({}).html()).not.toContain('data-after');
    const { c, sent, html } = page({ measure: { b: 2 } });
    expect(html().match(/data-after=/g)).toHaveLength(5);
    vm.runInContext('answerAfter(4);answerAfter(1)', c);
    expect(JSON.parse(JSON.stringify(sent))).toEqual([['before_two', 'after_four', 'clear_up']]);
    expect(html()).not.toContain('data-after');
    vm.runInContext("answerNew('no');answerNew('yes')", c);
    expect(sent.slice(1)).toEqual(['new_no']);
    expect(html()).not.toMatch(/data-new|\[[a-zA-Z]+\]|undefined/);
  });

  it('asks nothing of a reader of a shared link, or when the browser refuses to be counted', () => {
    expect(page({ key: 'other', measure: { b: 2 } }).html()).toBe('');
    expect(page({ measure: { b: 2 } }, false).html()).toBe('');
  });

  it('writes a valid calendar event 90 days ahead, without any trace of the result', () => {
    const { c } = page({});
    const ics = vm.runInContext("reminderICS(new Date('2026-12-26T10:00:00'))", c) as string;
    for (const l of ics.split('\r\n')) expect(Buffer.byteLength(l), l).toBeLessThanOrEqual(75);
    const text = ics.replace(/\r\n /g, '');
    expect(text).not.toMatch(/[^\r]\n|undefined|#k=|#r=/);
    for (const x of ['DTSTART;VALUE=DATE:20270326', 'DTEND;VALUE=DATE:20270327', 'URL:https://www.xn--laprs-thse-26ae.fr/bilan', 'TRIGGER:PT9H']) expect(text).toContain(x);
    expect(text.trim()).toMatch(/^BEGIN:VCALENDAR[^]*END:VCALENDAR$/);
  });
});
