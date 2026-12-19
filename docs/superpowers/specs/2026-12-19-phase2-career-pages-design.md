# Phase 2: one real page per career

Owner approved phase 2 of `.superpowers/research/synthese.md` on 2026-12-19. Evidence: audit F3, F16, B1–B4, D6; pain-points (information gap: 80 % confident with up-to-date information vs 40 % without, RNCD 2023).

## Why
A career is today a title and two sentences. After the diagnostic a doctor asks « OK, biostatisticien… et maintenant ? ». Each career needs a page that answers that concretely, in French first, and that Google can index (searches like « devenir MSL après une thèse »), which is also the site's only free acquisition channel.

## Constraints
Global constraints of the phase 1 spec apply (free, no account, zero cost, French default + English, « je » for the author, « vous » for the reader, French typography, no point médian, never commit `.superpowers/`, `.dev.vars`, `graphify-out/`). Above all: **no invented figure**. A salary, a share or a count appears only with a named public source and year that the writer actually opened (APEC fiches/études, grilles de la fonction publique, conventions collectives, Onisep, SIES/IPDoc, Insee…). When no reliable source is found, the salary block says so plainly (« Je n'ai pas trouvé de source publique fiable pour ce métier ») rather than guessing.

## What a career page holds (fixed structure, FR and EN)
1. Title, sector, the fields it is open to, the short description already in `careers.json`.
2. **En bref**: 2–3 sentences on what the job is for.
3. **Une semaine type**: 4–6 concrete activities.
4. **Compétences et outils**: 5–8 items, with what a doctor already has marked as such.
5. **Intitulés à chercher**: 3–6 real job-ad titles (FR and EN variants as they appear on French job boards).
6. **Comment un docteur y entre**: 2–4 routes (directly after the thesis, via a CDD/postdoc in industry, CIFRE, concours, a short training…), each one line.
7. **Salaire d'embauche**: sourced range with source name, year and link, or the honest « pas de source fiable » line.
8. **Employeurs types en France**: categories (and public well-known names only where obvious and stable).
9. **Ce qui fait la différence au recrutement** and **Les pièges**: 2–4 each.
10. **Ce n'est pas pour vous si…**: 2–3.
11. **Cette semaine**: one small, doable action.
12. **Voir des offres**: prefilled search links built from the job titles: ABG, APEC, France Travail, Welcome to the Jungle, LinkedIn Jobs, EURAXESS (where research-relevant).
13. Related careers (3, from the catalogue), « Faire le diagnostic » call to action, sources list, « Dernière mise à jour ».

## How it is built
- Content: one JSON file per career in `content/careers/<id>.json` (FR and EN), validated by a schema test (all sections present, FR/EN mirror, typography, every figure next to a source).
- Generator: `scripts/build-career-pages.mjs` (Node, no new runtime dependency) writes `public/metiers/<slug>.html` (static, same styling as `methode.html`, FR default with the same language switch), `public/metiers/index.html` (all careers, filter by sector and by field), and updates `public/sitemap.xml`. Generated files are committed so a plain `wrangler pages deploy public` keeps working. Slugs: French, lowercase, hyphenated, stable.
- SEO: unique `<title>` and meta description per page, canonical URL, `og:*` with the global image, JSON-LD `Occupation`.
- Results page: each career card links to its page (new tab not needed); the footer and the méthode page link to `/metiers`.
- Comparator (side by side, 2–3 careers) on `/metiers`: client-side, from the same data.

## Order
First the template, generator, schema test and 10 pages for the careers that most often reach the top 5 across the fixture profiles; owner reviews them; then the remaining 70 in batches.

## Out of scope
Per-profile share pages, testimonials, tools (calendar, skills translator), salary calculator.
