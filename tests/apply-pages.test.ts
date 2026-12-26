import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cvPage, interviewPage, ninetyPage, offerPage, toolsPage, trackerPage } from '../scripts/build-apply.mjs';
import { LIMITS } from '../src/server/handlers/tools';

const read = (p: string) => readFileSync(p, 'utf8');
const pages: Record<string, string> = { offre: offerPage(), cv: cvPage(), entretien: interviewPage(), suivi: trackerPage(), bilan: ninetyPage(), 'outils/index': toolsPage() };
const published = JSON.parse(read('content/seed/careers.json')).filter((c: { published: boolean }) => c.published);

describe('application pages', () => {
  it('are built from the current sources', () => {
    for (const [k, html] of Object.entries(pages)) expect(read(`public/${k}.html`), k).toBe(html);
  });
  it('have French typography, a label for every field and the same limits as the server', () => {
    for (const [k, html] of Object.entries(pages)) {
      const fr = [...html.matchAll(/data-l="fr" lang="fr">([^<]*)</g)].map((m) => m[1]).join('\n');
      expect(fr.match(/.{0,20} [;:!?»].{0,10}|« .{0,10}/g), k).toBeNull();
      expect(fr).not.toMatch(/·|\bnous\b/i);
      for (const [, id] of html.matchAll(/<(?:textarea|input|select)[^>]*\bid="([^"]+)"/g)) expect(html, id).toContain(`<label for="${id}">`);
    }
    expect(pages.offre).toContain(`name="ad" rows="8" maxlength="${LIMITS.ad}"`);
    expect(pages.offre).toContain(`name="cv" rows="9" maxlength="${LIMITS.cv}"`);
    expect(pages.offre, 'the file itself is never posted').not.toMatch(/<input type="file"[^>]*name=/);
    expect(pages.cv).toContain(`maxlength="${LIMITS.line}"`);
  });
  it('gives every published career a data sheet and an interview entry, nothing more', () => {
    expect(readdirSync('public/metiers/data').sort()).toEqual(published.map((c: { id: string }) => `${c.id}.json`).sort());
    for (const c of published) expect(pages.entretien).toContain(`<option value="${c.id}"`);
    // suggestions while typing, set up after the page's own script has read the address
    expect(pages.entretien).toContain('<select id="career" name="career" data-combo>');
    expect(pages.entretien.indexOf('/app/combo.js')).toBeGreaterThan(pages.entretien.indexOf('/outils/postuler.js'));
  });
  it('has the same interview questions in both languages', () => {
    const [fr, en] = ['fr', 'en'].map((l) => JSON.parse(read(`content/text/${l}/interview.json`)));
    expect(en).toHaveLength(fr.length);
    for (const x of [...fr, ...en]) expect(Object.keys(x)).toEqual(['q', 'why', 'how', 'avoid']);
  });
  it('is linked from the results page, career pages and sitemap', () => {
    expect(read('public/index.html')).toContain('/metiers/?comparer=');
    expect(read('public/metiers/ingenieur-ia.html')).toContain('/entretien?metier=ai-engineer');
    for (const k of ['offre', 'cv', 'entretien']) expect(read('public/sitemap.xml')).toContain(`/${k}</loc>`);
    expect(existsSync('public/outils/postuler.js')).toBe(true);
  });
});
