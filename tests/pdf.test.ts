import { describe, expect, it } from 'vitest';
// @ts-expect-error plain browser module, no types
import { clean, resultPdf, textWidth, wrap } from '../public/outils/pdf.js';

const career = (n: number, extra = {}) => ({ n, title: `Métier n° ${n} (d'études)`, sector: 'Santé', level: 'Très bon choix', have: ['Français'], miss: ['SQL'], x: n / 15, dx: n * 20, dy: n * 12, top: n <= 5, ...extra });
const data = {
  brand: "L'Après-Thèse", site: 'apres-these.pages.dev', title: 'Diagnostic', kicker: 'Votre profil', name: 'Le Bâtisseur de ponts', tagline: 'Des liens', facts: [{ title: 'Atouts', rows: [{ label: 'SQL', count: '3 sur 15', share: 0.2 }] }],
  templatesTitle: 'Messages', templates: [{ title: 'Modèle 1', text: 'Bonjour,\n\nMerci.' }],
  labels: { map: 'Carte', axisX: 'x', axisY: 'y', careers: 'Pistes', have: 'Acquis :', miss: 'Manque :', plan: 'Plan' },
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

  it('wraps within the width and works without a map or a plan', () => {
    for (const l of wrap('un deux trois quatre cinq six sept huit '.repeat(5), 10, 120)) expect(textWidth(l, 10)).toBeLessThanOrEqual(120);
    expect(clean('a\u00a0:  **b** → c')).toBe('a\u00a0: b > c');
    expect(resultPdf({ ...data, careers: data.careers.map((c) => ({ ...c, x: undefined })), weeks: [] }).length).toBeGreaterThan(500);
  });
});
