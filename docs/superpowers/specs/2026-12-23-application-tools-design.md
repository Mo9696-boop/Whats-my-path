# Application tools (job ad, CV line, interview, comparison, live offers)

Goal: the site helps a researcher choose a career; these tools help them apply. Free, no account, French first.

- **/offre**: paste a job ad and a few lines about yourself. Returns fit, matches, gaps, keywords for the CV.
- **/cv**: paste an academic CV line. Returns two or three company versions, the terms translated, the facts to add.
- **/entretien**: common questions for PhDs, points taken from the career page, and generated questions for that career.
- **/metiers/?comparer=a,b,c**: the existing comparison, now a topic-by-topic table with more rows and a shareable link.
- **Live offers** on career pages, from Adzuna, loaded on click. Off until ADZUNA_APP_ID / ADZUNA_APP_KEY exist
  (`LIVE_JOBS` in scripts/build-career-pages.mjs). France Travail's API is closed to individuals.

Approaches considered for the AI: the analysis chain (Gemini first) or a separate chain. Picked: separate, Groq then
Workers AI, never Google, because job ads and CV text are more personal and Google may reuse what it receives.

Grounding, enforced in code and not only in the prompt:
- keywords must appear in the ad; a match whose quote is not in the reader's text is shown as "to check";
- a rewritten CV line with a number absent from the original is rejected.

Nothing typed in these tools is stored. E-mails, phone numbers and links are removed before the AI call.
Limit: 10 AI calls an hour per connection. Career data comes from `public/metiers/data/<id>.json`, built from content/careers.
