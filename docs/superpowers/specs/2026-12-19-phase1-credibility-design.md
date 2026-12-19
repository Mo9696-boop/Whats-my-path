# Phase 1: a sharper, more credible, French-anchored result

Owner approved "phase 1" of `.superpowers/research/synthese.md` on 2026-12-19. Evidence: `.superpowers/research/audit.md` (sections F1–F17, A–E). This document fixes what gets built.

## Why
The diagnostic ignores the research field, returns ~40 "matching" careers with ex-aequo 95 % scores, ships a US-style 90-day plan that is unrealistic during a thesis, and shows signals that cost trust (“<5 chercheurs”, private link/delete first, duplicates, mistranslations, 8 vs 9 questions). Phase 1 fixes these without new content-heavy pages (career pages are phase 2).

## Constraints (unchanged)
Free, no account, no paid funnel or coaching, zero running cost, one maintainer. French default, English switch. First person singular for the author (« je », never « nous »); the reader is « vous ». No unsourced statistics anywhere in user-facing copy. French typography: non-breaking space before « ; : ! ? » and inside « », no point médian. Never commit `.superpowers/`, `.dev.vars`, `graphify-out/`.

## Task 1: engine and catalogue (src/engine, content/seed, public/index.html quiz flow)
1. **Field affinity.** Each career gets `fields: string[]` using the existing field option ids (`life_sci, medicine, chemistry, physics, cs_data, env_sci, social, math, other`) or `["any"]` when the career is open to every discipline. Scoring: +10 when the user's field is listed or the career is `any`; when the career is field-specific and the user's field is not listed, −30. `other` (interdisciplinary) is never penalised.
2. **Score formula.** Replace the category term `mc/jobCats × 60` (which favours careers with few categories) with `60 × mc / sqrt(jobCats × userCats)`. Keep goal, stage and value terms. Ties are broken by goal match, then value bonus, then catalogue order.
3. **Result shape.** The UI shows a top 5 (“Vos 5 pistes les plus solides”), then up to 10 more collapsed under « 10 autres pistes à explorer ». Percentages are replaced by a level: « Très bon choix », « Bon choix », « À explorer » (thresholds chosen so a typical profile gets 1–3 « Très bon choix »).
4. **New question `timeline`** (single, after `edu`): « Quand votre contrat ou votre thèse se termine-t-il ? » options `lt6` (moins de 6 mois), `m6_18` (6 à 18 mois), `gt18` (plus de 18 mois), `done` (c'est déjà fini / je suis disponible). English equivalents. Optional in validation so old submissions stay valid; default `m6_18`. Feeds the roadmap rhythm (task 2).
5. **Multi-select caps.** `goals`, `cats`, `values`: at most 3 choices each, with copy that says so (« Choisissez-en 3 au maximum : c'est l'arbitrage qui rend le résultat précis »). Server validation enforces the cap for new submissions.
6. **Goal option `phd`** (« Faire un doctorat ») is hidden for `ps`, `pg`, `pd`.
7. **Catalogue cleanup.** Merge the duplicate strategy consultant (keep one id; keep the other id resolvable if referenced). « Research Fellow » must not be translated « Chargé de recherche »: use « Chercheur contractuel (Research Fellow) » or equivalent and describe it as a fixed-term research post. Make the academic careers match the French system (MCF via qualification CNU, CR/DR via concours CNRS/Inserm/INRAE, IR/IGE via concours ITRF, ATER, postdoc) and remove contradictions such as « Enseignant-chercheur » vs « Maître de conférences » scoring differently for the same job.
8. **Legacy parity tests** may be updated: the old scores are intentionally changed. Replace them with tests that pin the new behaviour (field bonus/penalty, no few-category bias, top-5 levels, caps, timeline default).

## Task 2: roadmap (content/text/{fr,en}/roadmap.json, src/engine/roadmap.ts)
1. **Three rhythms from `timeline` and `edu`:** « Exploration », about 2 h per week (`gt18`); « Préparation », about 4 h per week (`m6_18`); « Recherche active », 1 to 3 h per day (`lt6` or `done`). Only the last keeps the intensive daily plan. The title and intro say which rhythm and why.
2. **French anchoring** in the steps (France-located users; a generic variant elsewhere): ABG (offres, Doctoriales), APEC (conseil gratuit), France Travail and the ARE at the end of a contrat doctoral, the CIR « jeunes docteurs » argument for small companies, CIFRE, the doctoral school's career training, CNU qualification / Galaxie and the CNRS/Inserm/INRAE/ITRF concours for the academic track, the « recherche d'emploi ou création d'entreprise » residence permit for foreign doctors. Names and mechanisms only, no figures that need sourcing.
3. **Remove unsourced numbers** (« 4 fois plus souvent », « 30 % », « 500 réactions », fixed application counts presented as facts) and any example that invites inventing a figure.
4. **Honest loading text:** no theatre (« Angles morts identifiés »); say « Je prépare votre plan à partir de vos réponses ».

## Task 3: page, trust, visibility (public/*)
1. **Results order:** profile → top 5 → « Vos 3 prochaines actions » → analysis → 10 other paths → roadmap → email/share → private link and delete in a small box at the bottom.
2. **Community stats** hidden until at least 200 submissions in the shown group.
3. **Consistency:** the question count shown everywhere matches the real flow (count the optional free text as optional); the free-text privacy note names Google (Gemini) and, as backup, Cloudflare (Workers AI), matching privacy.html; the EN switch shows profile name/description and career titles/descriptions in English (content already exists in the seeds); the Q6 help text matches what is on screen; tap targets ≥ 44 px in the footer and the language switch.
4. **Méthode et auteur page** (`/methode`, FR/EN): who I am (docteur en oncologie, in first person; owner removed any mention of his own transition), how the result is computed in plain words, what it is not (not a validated psychometric test), sources policy, last update date. Linked from footer and results.
5. **Visibility:** real `robots.txt` and `sitemap.xml` (home, methode, privacy); unknown paths return a real 404 page instead of the SPA; a global `og:image` (1200×630 PNG, the prism logo and the site promise) and `twitter:card` `summary_large_image`; the LinkedIn share button shares the site URL with a proper preview.

## Out of scope for phase 1
Career detail pages, per-profile share pages, new tools (calendar, skills translator), testimonials, new careers for SHS (noted for phase 2).

## Verification
Full `npx vitest run` and `npx tsc --noEmit -p .` green; a live walk-through in FR and EN on desktop and 375 px; one real submission created and deleted.
