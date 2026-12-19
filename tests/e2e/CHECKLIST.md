# Task 17 manual checklist: diagnostic connected to the engine

Run against the real Pages bundle and a local Supabase:

1. `npx supabase start` (Docker), seed once if empty: `SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… npx tsx scripts/seed.ts`
2. `.dev.vars` (git-ignored, never commit): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (from `npx supabase status`),
   `RATE_LIMIT_SALT`, `AI_ENABLED=true`, `AI_PROVIDER=fake`, `DEV=true`
3. `npm run dev` (= `wrangler pages dev public`), open http://localhost:8788

Automated companions: `tests/app-page.test.ts` (escaping helpers, snapshot roadmap renderer, fallback = legacy
functions, no `window.storage`/Apps Script), `tests/server/fake-ai.test.ts` (fake provider only with `DEV==='true'`).

## Items

| # | Check | How | Result (2026-12-18) |
|---|-------|-----|---------------------|
| 1 | Wrangler bundle serves functions that import JSON (R18) | `GET /api/content/diagnostic?lang=en` via `wrangler pages dev` | PASS (200, countries included) — API |
| 2 | "Other" country: `<select>` of `content/countries.json` codes named with `Intl.DisplayNames`; Continue disabled until chosen; tiles map FR/DE/GB/US | Click Other, pick Belgium | PASS — 250 options, sorted names, Continue enabled after choice — browser |
| 3 | Optional step after question 8: textarea `maxlength=600`, live counter, AI notice, Skip; progress "Question 9 of 9 (optional)" | Type text, read counter | PASS — "48 / 600", maxLength 600 — browser |
| 4 | Full quiz → `POST /api/submissions`, loading animation until the response, results from the snapshot | Finish quiz with free text | PASS — 201, 21 careers rendered, profile card from snapshot — browser |
| 5 | Results header: "Your private link" `/?r=<public_token>` with Copy; "Delete my result" | Read header, click Copy | PASS — link shown; Copy falls back to selecting the link when the clipboard is denied (pane denies `clipboard-write`) — browser |
| 6 | Tokens never in localStorage / sessionStorage / cookies; URL not rewritten with the token | JS: storage lengths, `document.cookie`, `location.href` | PASS — 0 / 0 / "" / `/` — browser |
| 7 | Free text → "Write my personal analysis" → `POST /api/results/:token/analysis` replaces all 5 analysis sections; "Personal analysis" badge when `ai` | Click button (fake provider) | PASS — badge shown, 3 fake next steps, button gone — browser |
| 8 | AI text rendered as plain text (R27) | Fake opening contains `<b>this</b>` | PASS — shown literally, 0 `<b>` elements — browser |
| 9 | Roadmap renders `RoadmapSection`s faithfully; `**x**` → `<strong>` after escaping | Build 90-day strategy | PASS — 10 parts, 12 weeks, tables 4×6 / 7×12 / 4×7, 168 `<strong>`, no literal `**`, "< 10%" shown as text — browser (+ text equality for all 12 fixtures in `tests/app-page.test.ts`) |
| 10 | Saved link opens the same result in a new tab | Open `/?r=<token>` in a second tab | PASS — same profile, 21 careers, saved AI analysis + badge, no delete button (no delete token in that session) — browser |
| 11 | Delete → confirm → `POST /api/delete/:delete_token` → restart | Click Delete (confirm stubbed to record + accept) | PASS — confirm text shown to stub, back to hero, URL clean — browser |
| 12 | Deleted link shows "This result no longer exists" + start button | Reload `/?r=<token>` | PASS — message shown; start button clears `?r` and opens question 1 — browser |
| 13 | Skip → no AI button | Quiz with Skip | PASS — browser |
| 14 | Email box: input, hidden honeypot `website`, required consent with exact text sent as `consent_text`, link to `/privacy.html` | Submit without consent, then with | PASS — "Please tick the box…" then "Thank you. You are on the list."; row stored with exact consent text, lang en, linked submission — browser + DB |
| 15 | Dashboard uses `GET /api/stats`: "≈" counts, `"<5"` as-is, rounding note | 5 clicks on footer dot after seeding 6 submissions | PASS — "≈5 researchers…", buckets "≈5", note shown; `"<5"` renders as `<5` (checked via `approx('<5')`) — browser |
| 16 | API failure → "Could not save, showing your result anyway" + legacy rendering | `fetch` stubbed to 500 for `/api/submissions` | PASS — notice, legacy profile/careers/analysis, legacy roadmap (12 weeks, 3 tables), no private link — browser |
| 17 | `grep -c "window.storage\|script.google.com" public/index.html` → 0 | shell | PASS — 0 |

Not exercised in the browser: the non-404 load error view ("Could not load this result") and the email 400/429
messages (static read only).

# Bright redesign and French by default (feat/bright-fr)

Same setup as above (local Supabase reset + seed, `.dev.vars` with `AI_PROVIDER=fake`, `npx wrangler pages dev public`).
Walked in the built-in browser, French at desktop width, English and French at 375 px.

| # | Check | How | Result (2026-12-19) |
|---|-------|-----|---------------------|
| 18 | French is the default: `<html lang="fr">`, French title/description, FR pill pressed | Fresh load, empty storage | PASS — browser |
| 19 | Intro types one question at a time, marker swipe on the highlighted words, « Passer l'introduction » visible, Escape skips; branch "no" says « J'en ai cartographié cinquante. » | Walk both branches | PASS — browser; sentence height reserved (no jump), intro fits the viewport |
| 20 | Intro answer « En thèse » preselects « En doctorat » at question 2 | Keyboard A + Enter | PASS — browser |
| 21 | Questions 1-8 in French with the route progress and « Question N sur 8 »; letter keys + Enter; « Autre pays » select of 250 Intl names; question 8 has no letter badges (two groups) | Keyboard and clicks | PASS — browser |
| 22 | Optional step « Question 9 sur 9 (facultative) », counter, French AI notice linking /privacy.html | Type text | PASS — "72 / 600" — browser |
| 23 | French results are fully French: profile, analysis, roadmap (10 parts, 12 weeks, 3 tables), community, email | Submit with lang=fr | PASS — browser. Sector chips show the English ids (Academia, Industry…) because the content API has no `sectors` field |
| 24 | Fake AI analysis replaces the sections, markup shown as text | « Rédiger mon analyse personnelle » | PASS — 0 `<b>` — browser |
| 25 | French email consent stored word for word with lang fr | Without consent, then with | PASS — French "tick the box" message, then row in `email_signups` — browser + DB |
| 26 | Switch to EN on results: chrome in English, saved text unchanged, note "stays in the language it was written in (French)"; only `lang` in localStorage | Click EN | PASS — browser |
| 27 | Private link in a second tab, then delete, then reload → « This result no longer exists » | Two tabs | PASS — browser |
| 28 | Save failure in French: French notice saying the result is in English and has no private link; legacy result shown | `fetch` rejected for `/api/submissions` | PASS — browser |
| 29 | Malformed `?r=` → "no longer exists" without any API call | `/?r=bad<x>` | PASS — browser |
| 30 | 375 px: no horizontal scroll on intro, questions, results, open roadmap weeks | `scrollWidth === clientWidth` | PASS after fixes (week KPI badge wraps, link box on its own row) — browser |
| 31 | Privacy page restyled, text unchanged | Visual + text diff outside `<style>` | PASS |

Not exercised in the browser: prefers-reduced-motion (code path renders the full line at once and skips the
auto-advance; not emulated in the pane), and copy-to-clipboard (pane denies `clipboard-write`; falls back to selecting).
