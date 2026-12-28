import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain browser module, no types
import { clean, LOGO, resultPdf, textWidth, wrap } from '../public/outils/pdf.js';

const career = (n: number, extra = {}) => ({ n, title: `Métier n° ${n} (d'études)`, level: 'Accessible', line: 'Accessible, envie forte', task: 'Une tâche. '.repeat(6), why: ['Vous aimez : le Bâtisseur'], limits: ['Deux ans', 'Effort : un an'], have: n % 9, total: 8, count: `${n % 9} compétences sur 8`, haveText: 'Acquis : Français', missText: 'À acquérir : SQL', missShort: 'À acquérir : SQL', ...extra });
const data = {
  brand: "L'Après-Thèse", site: 'www.laprès-thèse.fr', title: 'Diagnostic',
  templatesTitle: 'Messages', templates: [{ title: 'Modèle 1', text: 'Bonjour,\n\nMerci.' }],
  labels: { result: 'Votre résultat', lead: 'En premier', why: 'Pour', limits: 'Contre', limit: 'Contre :', alts: 'Deux autres pistes', careers: 'Pistes', careersSub: 'Points', plan: 'Plan' },
  lead: career(1), alts: [career(2), career(3)],
  careers: Array.from({ length: 15 }, (_, i) => career(i + 1)), why: 'Pourquoi.',
  weeks: Array.from({ length: 12 }, (_, i) => ({ title: `Semaine ${i + 1}`, goal: 'Cible', blocks: [{ title: 'Contacts', items: [{ text: 'Écrivez à « 10 » personnes → vite. '.repeat(6), done: i === 0 }] }] })),
};

describe('PDF export', () => {
  const bytes: Uint8Array = resultPdf(data);
  const text = Buffer.from(bytes).toString('latin1');

  it('is a well-formed PDF: every xref offset points to its object and every stream has its length', () => {
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    const xref = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(xref, xref + 4)).toBe('xref');
    const offsets = [...text.slice(xref).matchAll(/^(\d{10}) 00000 n /gm)].map((m) => Number(m[1]));
    offsets.forEach((o, i) => expect(text.slice(o).startsWith(`${i + 1} 0 obj`)).toBe(true));
    for (const m of text.matchAll(/\/Length (\d+) >>\nstream\n/g)) expect(text.slice(m.index! + m[0].length + Number(m[1]), m.index! + m[0].length + Number(m[1]) + 10)).toBe('\nendstream');
  });

  it('keeps French accents and escapes parentheses', () => {
    expect(text).toContain('B\xe2tisseur');
    expect(text).toContain("\\(d'\xe9tudes\\)");
  });

  it('spreads over pages and never writes below the margin', () => {
    expect(Number(/\/Count (\d+)/.exec(text)![1])).toBeGreaterThan(2);
    for (const m of text.matchAll(/([\d.-]+) ([\d.-]+) Td/g)) { expect(Number(m[2])).toBeGreaterThanOrEqual(30); expect(Number(m[1])).toBeGreaterThanOrEqual(48); }
  });

  it('wraps within the width and works without known skills, reasons or a plan', () => {
    for (const l of wrap('un deux trois quatre cinq six sept huit '.repeat(5), 10, 120)) expect(textWidth(l, 10)).toBeLessThanOrEqual(120);
    expect(clean('a\u00a0:  **b** → c')).toBe('a\u00a0: b > c');
    expect(resultPdf({ ...data, lead: career(1, { have: null, why: [], limits: [] }), alts: [], careers: data.careers.map((c) => ({ ...c, have: null, total: 0, count: '' })), weeks: [] }).length).toBeGreaterThan(500);
    expect(resultPdf({ ...data, lead: undefined, alts: [], careers: [], weeks: [], templates: [] }).length).toBeGreaterThan(500);
  });

  it('ends the site name with a small .fr, right after it and only once', () => {
    const m = /BT \/B 15 Tf [^\n]*?\(L'Apr\xe8s-Th\xe8se\) Tj \/B ([\d.]+) Tf [\d. ]+rg \(\.\) Tj [\d. ]+rg \(f\) Tj [\d. ]+rg \(r\) Tj ET/g;
    const found = [...text.matchAll(m)];
    expect(found).toHaveLength(1);
    expect(Number(found[0]![1])).toBeLessThan(15);
  });

  it('opens with the logo of the site, in its colours', () => {
    const svg = readFileSync('public/img/logo.svg', 'utf8');
    expect(LOGO).toEqual([...svg.matchAll(/fill="(#\w+)" d="([^"]+)"/g)].map((m) => [m[1], m[2]]));
    expect(LOGO).toHaveLength(8);
    // once at the top, once at the foot of every page
    expect(text.split('0.663 0.545 0.933 rg').length - 1).toBe(Number(/\/Count (\d+)/.exec(text)![1]) + 1);
  });
});
