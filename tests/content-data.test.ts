import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The catalogue as a whole: each list names the offenders, so a failure says what to correct.
const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
type Ad = { name: string; url: string; consulted: string };
type Salary = { items: { text: string; source: number }[]; note: string };
type Sheet = { id: string; slug: string; updated: string; related: string[]; sources: { name: string; url: string }[]; jobAdSources: Ad[]; fr: { salary: Salary }; en: { salary: Salary } };
const sheets: Sheet[] = readdirSync('content/careers').filter((f) => f.endsWith('.json') && f !== 'career.schema.json').map((f) => read(`content/careers/${f}`));
const published: { id: string }[] = read('content/seed/careers.json').filter((c: { published: boolean }) => c.published);
const ids = sheets.map((s) => s.id);
const twice = (xs: string[]) => xs.filter((x, i) => xs.indexOf(x) !== i);

describe('the 204 sheets together', () => {
  it('match the published careers one for one, with no slug used twice', () => {
    expect([...ids].sort()).toEqual(published.map((c) => c.id).sort());
    expect([...twice(ids), ...twice(sheets.map((s) => s.slug))]).toEqual([]);
  });
  it('point only to careers that exist, and never to themselves', () => {
    expect(sheets.flatMap((s) => s.related.filter((r) => r === s.id || !ids.includes(r)).map((r) => `${s.id} > ${r}`))).toEqual([]);
  });
  it('give a source to every salary, and the same figures in both languages', () => {
    expect(sheets.flatMap((s) => s.fr.salary.items.filter((i) => !s.sources[i.source]).map((i) => `${s.id}: ${i.text}`))).toEqual([]);
    expect(sheets.filter((s) => s.fr.salary.items.length !== s.en.salary.items.length || s.fr.salary.items.some((i, k) => i.source !== s.en.salary.items[k].source)).map((s) => s.id)).toEqual([]);
  });
  it('rest on at least one job ad, each with an https link and the day it was read', () => {
    expect(sheets.filter((s) => !s.jobAdSources.length || s.jobAdSources.some((a) => !a.url.startsWith('https://') || !/^\d{4}-\d\d-\d\d$/.test(a.consulted))).map((s) => s.id)).toEqual([]);
  });
  it('do not say that an ad is both open and closed', () => {
    expect(sheets.flatMap((s) => s.jobAdSources.filter((a) => /offre ouverte/.test(a.name) && /retirée|expirée|clôturée/.test(a.name)).map((a) => a.name))).toEqual([]);
  });
});
describe('the number of careers written on the pages', () => {
  it('is the number of published careers', () => {
    const wrong = readdirSync('public', { recursive: true }).map(String).filter((f) => f.endsWith('.html')).flatMap((f) =>
      [...readFileSync(`public/${f}`, 'utf8').matchAll(/\b(\d{3})[\s\u00a0](?:métiers|careers)\b/g)].filter((m) => Number(m[1]) !== published.length).map((m) => `${f}: ${m[0]}`));
    expect(wrong).toEqual([]);
  });
});
