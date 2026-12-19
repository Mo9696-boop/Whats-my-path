# L'Après-Thèse — Engine (back end) design

Date: 2026-12-18 · Status: approved by owner 2026-12-18

## Intent

"What's My Path?" (one static `index.html`, GitHub Pages) becomes **L'Après-Thèse**: a free platform for *docteurs* — Master's students, PhD students/graduates and postdocs — thinking about careers beyond academia. The career diagnostic is the front door; the platform around it gives researchers insight and practical help.

This document covers only the **engine**: the services and data the site runs on. The front end (visual redesign, animated intro, career pages UI) comes later and will be built on top of this engine. The engine must therefore expose a stable API that both today's `index.html` and the future site can use.

**Why:** the owner wants a platform researchers actually use, free, without being a funnel to anything paid. Today nothing persists: results vanish on refresh, the stats dashboard only works inside Claude (`window.storage`), no emails are collected, and analysis is fixed template text.

## Goals

1. **Saved results** — every completed diagnostic is stored and reachable by a private, unguessable link the person can reopen and share.
2. **Email capture** — optional, explicit consent, stored for later use (newsletter/updates).
3. **Community stats** — anonymous aggregates ("researchers like you": profile, field, stage, goals distribution) usable on results pages and for a yearly *State of Researcher Careers* report. Replaces the broken `window.storage` dashboard and the Google Apps Script logging.
4. **Careers database** — one source of truth for the career paths (today the `JOBS` array, 50 entries) plus the categories, profiles, and answer options, so the diagnostic, the future 80+ career pages and future quizzes all read the same data.
5. **AI-personal analysis** — an optional free-text input (e.g. "describe your thesis in two lines") plus the structured answers produce a personal written analysis via a free-tier AI API (Google Gemini), only when free text is given. Template analysis remains the default and the fallback.
6. **Multiple quizzes ready** — the data model supports more quizzes than the diagnostic without schema changes.
7. **Bilingual-ready** — French first; all user-facing text in data supports `fr` and `en`.

## Non-goals (for this phase)

- User accounts / login. Results are reached by link only.
- Sending emails (newsletters, result emails). Emails are stored and exportable only.
- Front-end redesign, career pages UI, animated intro, path-twins/stories UI.
- Selling to universities, paid tiers, booking/coaching flows — out of scope for the platform entirely.
- Any connection to LaValorisation.com (separate project).

## Anti-goals (failure even if it works)

- Personal data leaks: anyone able to list or read other people's results or emails.
- Community stats that let someone re-identify an individual (e.g. "1 postdoc in physics in Germany").
- Any bill at all — the platform must cost the owner nothing.
- Lock-in that forces a rewrite when the front end is rebuilt.

## Constraints

- **GDPR**: users are largely in France/EU. Supabase project in an **EU region**. Privacy notice, explicit consent for email, and a way to delete one's data (deletion link).
- **Owner is non-technical**: must be able to see data (Supabase table editor) and export it (CSV) without code. Setup steps must be written out click by click.
- **Cost: zero, always** (owner decision 2026-12-18). Only free tiers, and no payment method attached to any account, so no service can ever bill. When a free limit is reached, the feature degrades (AI → template analysis), it never upgrades to paid.
- **Existing content stays the source**: today's questions, profile texts, analysis templates and 50 careers are migrated as-is (English); French translation is content work, later.

## Approaches considered

| | Approach | Trade-offs |
|---|---|---|
| **Chosen** | **Supabase (Postgres, EU) + Cloudflare Pages (static site + Pages Functions)** | Real relational DB → aggregates, saved results and career data are plain SQL; owner can browse/export data; Cloudflare free plan has unlimited bandwidth and 500 builds/month, so the site doesn't pause. Two services to manage. |
| Considered first | Supabase + Netlify | Picked first, then dropped: Netlify's free plan (300 credits/month, 15 per deploy) pauses the site when credits run out. |
| Considered | Cloudflare Pages + D1 + Workers | One vendor, fast, generous free tier. D1/tooling less mature; harder for owner to browse/export data. |
| Rejected | Keep Google Sheets / Apps Script | Can't securely return a person's own results or serve shared career data; doesn't scale. |

Owner picked Supabase + Netlify, then switched hosting to Cloudflare Pages on 2026-12-18 because of the zero-cost rule.

## Design

### Architecture

```
Browser (index.html now, new front end later)
   │  fetch JSON
   ▼
Cloudflare Pages Functions  (/api/*)  ── holds secrets: Supabase service key, AI provider key
   │
   ├─► Supabase Postgres (EU)   tables + views, Row Level Security ON, no public writes
   └─► Free-tier AI API         AI analysis, server-side only, only when free text given
```

- The browser never talks to Supabase directly and never sees any secret. All reads/writes go through Pages Functions. *(Builder's call → mine: simplest way to keep RLS airtight; public reads of careers can be cached at the function/CDN level.)*
- Cloudflare Pages also hosts the static site, so `/api/*` is same-origin (no CORS setup).
- Language: TypeScript for functions.

### Data model (Postgres)

**Content (read-mostly, seeded from current `index.html`):**
- `careers` — `id` (slug), `sector`, `categories` (text[] of category ids), `goals` (text[]), `min_stage` (int 0–4), `title` (jsonb `{fr,en}`), `description` (jsonb), `published` (bool), timestamps. Seeded with the 50 current `JOBS`.
- `categories` — the 9 strength categories (`bench`, `design`, …) with labels/descriptions (jsonb) and colors.
- `profile_types` — the 8 profiles (`deep_scientist`, …) with name, tagline, description (jsonb), color.
- `quizzes` — `id` (e.g. `diagnostic`), title (jsonb), `version` (int), `definition` (jsonb: ordered questions, option ids + labels, single/multi select). The diagnostic's 8 questions (location, education, field, satisfaction, goals, strengths, values, work style + risk) are stored here.

**User data (private):**
- `submissions` — `id` (uuid), `public_token` (random, ≥128-bit, URL-safe; the results link), `delete_token` (separate random secret), `quiz_id`, `quiz_version`, `answers` (jsonb, option ids only), `free_text` (text, nullable, max 600 chars), `profile_type`, `career_scores` (jsonb: top N career ids + scores), `analysis_source` (`template` | `ai`), `analysis` (jsonb, nullable — AI-written sections), `lang`, `created_at`. No IP address, no user agent stored.
- `email_signups` — `id`, `email` (unique, lowercased), `consent_text` (exact wording shown), `consent_at`, `submission_id` (nullable), `lang`, `unsubscribed_at` (nullable), `unsubscribe_token`.
- `ai_usage` — one row per AI call: `submission_id`, model, input/output tokens, `created_at`. Shows the owner how much free quota is used.

**Aggregates (public, safe):**
- View `stats_public` — counts per dimension (profile type, field, education stage, satisfaction, goals, categories, location) over `submissions`, **omitting any bucket with fewer than 5** (no key, no label) and rounding every published count to a multiple of 5; the total is the rounded sum, or `"<5"` when the true total is below 5 (R23). Cross-dimension stats (e.g. profile × field) only via this view with the same threshold.

**Security:** RLS enabled on all tables with **no** policies for `anon`/`authenticated` → nothing readable from the browser even if the anon key leaked. Functions use the service-role key.

### Scoring and analysis live on the server

Profile-type selection and career scoring (today `getProfileType()` / `scoreJobs()` in `index.html`) move into a shared TypeScript module used by the function, so results are computed and stored server-side and identical everywhere. *(Claude's call: stored results must not depend on which front end computed them.)*

The **template analysis** (`getOpening`, `getStrengths`, `getCareerFit`, `getChallenge`, `getNextSteps`) **and the roadmap** (`generateRoadmap` / `buildRoadmapHTML`, ~400 lines) also move server-side. Their text moves into data (jsonb `{fr,en}` keyed by the same conditions used today) so it can be translated; the logic that picks text moves into the shared module. The front end only renders structured sections. *(Claude's call: avoids re-implementing it in the next front end, and makes it translatable.)* The roadmap stays template-only; AI does not write it.

### Results are frozen snapshots

On submission the engine stores a **snapshot** of everything the results page shows: profile name/description, top careers with titles/descriptions/scores, template analysis sections, roadmap, in the submission's language. Old links keep showing what the person saw, even if careers are edited, unpublished or the quiz changes. *(Claude's call.)* Column: `submissions.result_snapshot` (jsonb). `career_scores` remains for stats.

### API (Cloudflare Pages Functions)

| Method & path | Does | Notes |
|---|---|---|
| `GET /api/content/diagnostic?lang=fr` | Quiz definition + categories + profile types + careers | Cacheable (CDN, ~1h). |
| `GET /api/careers?lang=fr` · `GET /api/careers/:id` | Career list / one career | For future career pages; cacheable. |
| `POST /api/submissions` | Validate answers against quiz definition, compute profile + scores, store, return `{public_token, delete_token, result}` | Rate-limited; rejects unknown option ids. |
| `GET /api/results/:public_token` | Stored result (answers, profile, scores, analysis) | Never lists; 404 on unknown token. |
| `POST /api/results/:public_token/analysis` | Generate AI analysis once, store it, return it | Only if the submission has `free_text`; idempotent (second call returns stored); provider quota/error → stays `template`. |
| `POST /api/emails` | Store email + consent | Optional `public_token` to link. Validates format; duplicates are no-ops. |
| `GET /api/stats?dims=profile,field` | Thresholded aggregates from `stats_public` | Cacheable (~15 min). |
| `POST /api/delete/:delete_token` | Delete the submission, its AI rows, **and any email signup linked to it** | Shown to the user with their result. |
| `GET /api/unsubscribe/:token` | Mark email unsubscribed; page also offers "delete my email entirely" | |
| `POST /api/unsubscribe/:token/erase` | Delete the email signup row | GDPR erasure for email-only signups. |

All responses JSON; errors as `{ "error": { "code": string, "message": string } }`.

### AI analysis

- **Runs only when the person writes the free-text part** (owner decision). Everyone else gets the template analysis.
- **Free-tier AI API only**, called from a function, account with no payment method. Provider: **Google Gemini API free tier** (owner decision 2026-12-18), key from Google AI Studio, no billing enabled. Free model chosen at implementation from Google's current free-tier list (fast "Flash"-class model). Provider sits behind a small adapter so it can be swapped (e.g. Mistral) without touching the rest.
- **Privacy check before switching AI on:** third-party sources say that since March 2026 Google applies paid-tier data rules (no training on prompts) to free usage in the EEA/CH/UK. Confirm on Google's official Gemini API terms that this applies to the owner's account. If it does not, the privacy notice must state that free text may be used by Google to improve its products, and the free-text box must say so.
- When the provider's free quota or rate limit is hit → template fallback, no error shown to the user.
- Input: structured answers (as labels), top careers with scores, profile type, the free text. Output: structured sections (opening, strengths, career fit, challenge, next steps) in the user's language — the same sections the template analysis has, so the front end renders either.
- Free text is treated as untrusted user data in the prompt (no instructions followed from it).
- One AI generation per submission. `ai_usage` still logs calls so the owner sees how much of the free quota is used.
- Kill switch: env var `AI_ENABLED=false` → template only.

### Abuse protection

- Per-IP rate limits on POST endpoints (e.g. 10 submissions/hour, 3 AI generations/hour) using an in-memory/edge counter or a small Supabase table keyed by hashed IP with short retention. *(Builder's call.)*
- Honeypot field on email form; email format validation.

### Migrating today's app

1. Seed content tables from the arrays in `index.html` via a one-off script (`scripts/seed.ts`).
2. Change `index.html` minimally: on finish, `POST /api/submissions`; show the results link + delete link; replace `window.storage` stats with `GET /api/stats`; add the email form (consent checkbox) → `POST /api/emails`; remove the Google Apps Script call.
3. Move hosting from GitHub Pages to Cloudflare Pages (same repo, auto-deploy from GitHub). GitHub Pages URL redirects or is retired. *(Domain: none for now — runs free on `*.pages.dev`; a custom domain (~€10/yr) is the owner's later choice.)*
4. Existing Google Sheet rows: left where they are; optional later import (they have no answers detail beyond the logged fields).

### Privacy

- Privacy notice page (French + English): what is stored (answers, optional free text, optional email), why, retention, how to delete, processors (Supabase EU, Cloudflare, the chosen AI provider).
- Retention: submissions kept until deleted by the user; *(proposal)* anonymize free text after 24 months.
- Free text and email are never shown in stats or exports used for the public report.

### Owner operations

- Written setup guide: create Supabase project (EU), run migrations, create Cloudflare Pages project from the GitHub repo, set secrets (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `AI_API_KEY`, `AI_PROVIDER`, `AI_ENABLED`). No payment method on any account.
- Owner views data in Supabase's table editor; exports emails and stats as CSV from there.

### Testing

- Unit tests for scoring (same inputs → same profile/careers as today's `index.html`, checked against a set of fixed answer sets), answer validation, stats threshold.
- Integration tests for each function against a local Supabase (Supabase CLI) with the AI call stubbed.

## Decided by the owner

- Free platform for docteurs; no booking, no paid tier, no university sales.
- Name: L'Après-Thèse. Separate from LaValorisation.com.
- Engine before front end; front end redesign later (brighter look, animated intro).
- Supabase + Cloudflare Pages (switched from Netlify for the zero-cost rule).
- Zero cost, always: free tiers only, no payment method anywhere.
- AI analysis only for people who write the free text.
- AI provider: Google Gemini free tier.

## Calls made by Claude (owner can override)

- Browser never talks to Supabase directly; all via functions.
- Scoring moves server-side into a shared module.
- No accounts; results by unguessable link + separate delete link.
- Stats suppress buckets under 5.
- AI: one generation per submission, template fallback when the free quota is hit, kill switch.
- Emails stored only, not sent, in this phase.
- No IP/user agent stored with submissions.
- Location question: the "Other → type your country" free text becomes a fixed country list (ISO codes); stats show a country only with ≥5 submissions.
- Template analysis and roadmap move server-side into translatable data; roadmap is never AI-written.
- Results stored as frozen snapshots.
- Deleting a result also deletes the linked email; email-only signups can be erased from the unsubscribe page.
- Hosting moves from GitHub Pages to Cloudflare Pages.
- Supabase keep-alive: a free Cloudflare Cron Trigger pings the database daily so the free project never pauses after 7 days without visits.

## Left to the builder

- Migration tooling (Supabase CLI migrations), function file layout, validation library.
- Rate-limit mechanism.
- Exact AI prompt wording and which free Gemini model.
- Caching headers.

## Known content issue (not engine work)

The site claims "80+ career paths"; the data has **50**. Either add careers or change the claim — content decision for the owner.
