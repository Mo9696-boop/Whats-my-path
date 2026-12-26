# External services: plan, choices and limits

Checked on 26 December 2026. "Tested live" means a real call was made that day and its answer read.
Everything is free, without a payment card, and none of these services can send a bill.

| Service | Where on the site | Access | State |
|---|---|---|---|
| ROME 4.0 (France Travail) | /explorer, Mes compétences | open file, no account | working, tested live |
| ESCO (European Commission) | /explorer, vocabulaire européen | open web service, no key | working, tested live |
| BMO 2026 (France Travail) | /explorer, Où travailler ? | open file, no account | working, tested live |
| Recherche d'entreprises (State) | /explorer, Entreprises à explorer | no key | working, tested live |
| Mon Compte Formation (Caisse des Dépôts) | /explorer, Trouver une formation | no key | working, tested live |
| Apprenticeship catalogue (Carif-Oref) | /explorer, Trouver une formation | no key | working, tested live |
| HAL, Crossref | /publications | no key | working, tested live |
| ORCID public API | /publications, optional | no key for public data | working, tested live |
| France Travail job offers | /explorer, Offres pour vous | **approval required** | built, tested with made-up answers only, off |

## How it is put together

- One page per career, `/explorer?metier=<id>`, with five blocks opened on demand (`#competences`, `#regions`, `#entreprises`,
  `#offres`, `#formations`), and one page for publications. They are linked from the result, the 90-day plan, the career pages,
  the interview tool, the tools page and Mon suivi.
- Reference data (ROME, ESCO, BMO) is downloaded, reduced and served by this site. No call to the provider when a page is read.
- Employers, training and publications are asked **by the visitor's browser**, directly. The site's server sees nothing, uses no
  Cloudflare or Supabase quota, and the providers' limits apply per visitor. The privacy page says what is sent.
- What the reader marks or chooses stays in the browser (`suivi` in localStorage: `know`, `marks`, `pubs`, `dep`, `apps`).
- When a service is down, its block says so, offers to try again, and the rest of the page works.
- **Nothing here changes the matching scores.** Using ROME or ESCO in the ranking would need its own evaluation first (docs/evaluation.md).

## The mapping, and what it is worth

`content/referentiels/mapping.txt` links the 208 careers to a ROME sheet, an ESCO occupation, a BMO job family, types of
employer and a training keyword. No official table links ROME to ESCO, or was found linking ROME to the BMO families: **these
links are the author's choice**, and the pages say so. Levels: `e` exact, `c` close, `r` to review.

- ROME: 74 exact, 119 close, 15 to review. A sheet marked `r` is shown with a warning.
- ESCO: 78 exact, 84 close, 46 to review. An occupation marked `r` is **not shown**.
- BMO: 17 careers have no suitable family; the block is hidden for them. Families are wide (for example all R&D engineers in industry).

## Service by service

**ROME 4.0.** 1,923 job sheets with definition, skills, knowledge, other names and neighbouring jobs. Licence Ouverte. Version 63,
published 10 December 2026. French only. The file runs sentences together: the build puts back missing full stops, nothing else.

**ESCO 1.2.1.** Titles, other names and skills in French and English. Free reuse with the credit line shown on the page. The full
download asks for an email address, so the web service is read once at refresh time instead.

**BMO 2026.** Yearly survey of employers' hiring plans (autumn 2025), by département. Licence Ouverte. Small numbers are hidden (`*`): they
are counted apart and never replaced, so totals are minimums. "Difficult" is a share of the plans for which both numbers are
published, shown from 50 plans up. State administrations are outside the survey. The page always says these are not open positions.

**Recherche d'entreprises.** 7 calls a second. Search by activity (NAF codes grouped in `naf.json`), département and size. The page shows the
establishment in the chosen département, never the names of directors, and says that nothing proves the company is hiring.
Universities, CNRS, Inserm, INRAE, Inria and Ined are removed: the site is about careers outside academic research.

**Training.** The Carif-Oref catalogue covers **apprenticeships only**, and the page says so with the official age conditions.
Continuing education comes from the Mon Compte Formation open data (Licence Ouverte 2.0, updated daily, 50,000 calls a day).
Only bachelor's level and up, or short certified courses, are shown; at most two results per provider. No course has been assessed.

**HAL, ORCID, Crossref.** Search by idHAL, HAL number, ORCID iD or DOI, never by name. The reader ticks their own papers. Missing years,
journals or authors are left out of the reference or shown as missing. A title is never turned into a skill.
HAL: source credited, no commercial use of extracted data. ORCID: the public API is for non-commercial use.
**Assumption:** the site is free, sells nothing and has no booking, so it qualifies. If it ever becomes commercial, remove ORCID and review HAL.

**France Travail job offers.** Open to companies, associations and administrations after a request is reviewed, not to private individuals.
The code is written from their public documentation and has **never been run against the real service**. Until then the page explains why
and gives searches already filled in on APEC, France Travail, Welcome to the Jungle, LinkedIn, ABG and EURAXESS.

**Considered, not used.** Choisir le Service Public (public-sector ads): open file of about 150 MB whose last version was a month old, too old to be shown as current.

## Turning job offers on

1. With an organisation (company or association), ask for « API Offres d'emploi » through https://francetravail.io/contact and describe the use.
2. Read the reuse terms they send, in particular how the source must be shown and how long offers may be kept (here: 15 minutes, in memory).
3. Store the two values as secrets, never in a file of the repository:
   `npx wrangler pages secret put FT_CLIENT_ID --project-name apres-these`, then the same with `FT_CLIENT_SECRET`.
4. Redeploy, open `/explorer?metier=data-scientist#offres`, and check one offer against its page on France Travail before announcing it.

## Refreshing the data

```
node scripts/refresh-data.mjs          # or: rome, esco, bmo
node scripts/build-explorer.mjs
npx vitest run tests/explorer.test.ts
```

- ROME: published several times a year. ESCO: change `ESCO.version` in the script when a new version is out.
- BMO: each spring, change `BMO.year` and `BMO.url` (file on francetravail.org, « Open data », BMO).
- The script stops without writing when a code of `mapping.txt` no longer exists: fix the line, run it again.
- After editing `mapping.txt` or `naf.json` only: `node scripts/build-explorer.mjs`.
