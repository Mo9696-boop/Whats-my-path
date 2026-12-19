# L'Après-Thèse: owner setup guide

This guide puts the site online. Everything is free. **Do not add a payment method to any account** (Supabase, Google AI Studio, Cloudflare). If a page asks for a card, stop and choose the free option, or skip that step.

Commands below are typed in a terminal opened in the project folder. You need Node.js installed.

Keep these values private (never paste them in a chat, an email or a public file): the Supabase **service role key**, the **Google API key**, and **RATE_LIMIT_SALT**.

## 0. Before go-live: fill in the placeholders

Open `public/privacy.html` and replace every placeholder with your real details: `[NOM DU RESPONSABLE]`, `[CONTACT NAME]`, `[ADRESSE DE CONTACT]`, `[CONTACT EMAIL]` (the French and English versions each have one of each; search the file for `[`). The page tells people to write to this address to erase their email, so it must be an address you read. Do not go live while a `[...]` is left. You may want a lawyer or your institution's data-protection officer to read the page: it is written in good faith but is not legal advice.

## 1. Supabase (the database)

1. Go to supabase.com, sign up (no card), click **New project**.
2. Pick a name, a database password (save it in your password manager), and the region **Europe: Frankfurt or Paris**. Choose the **Free** plan.
3. When the project is ready: **Project Settings > API**. Copy the **Project URL** and the **service_role** key (click "Reveal"). The service role key is a secret.
4. Link the project from your terminal: `npx supabase login`, then `npx supabase link` and choose your project.
5. Create all the tables: `npx supabase db push`. This applies **all** migration files in `supabase/migrations/`, in order. Say yes when asked.
6. Load the careers content (replace the two values; keep the quotes):
   - PowerShell: `$env:SUPABASE_URL="https://xxxx.supabase.co"; $env:SUPABASE_SERVICE_ROLE_KEY="..."; npx tsx scripts/seed.ts`
   - Git Bash: `SUPABASE_URL="https://xxxx.supabase.co" SUPABASE_SERVICE_ROLE_KEY="..." npx tsx scripts/seed.ts`

   It can be run again safely.

**Warning: do not create tables or functions by hand in the Supabase dashboard.** Objects created there are readable and writable by the public (anon) key by default. Everything must come from the migration files, which lock the data down. If you need a change, ask for a new migration.

## 2. Google AI Studio (optional AI analysis)

The site works without AI (it writes the analysis from templates). Do this step only if you want AI-written analyses.

1. Go to aistudio.google.com and sign in with a Google account. Create an API key on a project where **billing is not enabled** (the free tier).
2. Choose a model from the free-tier list on Google's pricing page and note its name (for example `gemini-2.5-flash`): this is `AI_MODEL`. Watch the daily limits; free-tier models change over time.
3. **Privacy check (required before turning AI on).** The privacy page currently says "Google may use this text to improve its products", which is the cautious assumption. Open Google's official Gemini API additional terms of service, find the section about **unpaid services** (free tier), and read what it says about how your prompts and responses are used, **for your region** (the rules can differ in the EU, EEA, Switzerland and UK). Only if Google's official page clearly confirms that free-tier content is not used to improve its products in your region may you soften that sentence, in two places: `public/privacy.html` (both languages) and the note under the free-text box in `public/index.html`. Until then, keep the wording as is, and keep `AI_ENABLED=false`.

## 3. Cloudflare (hosting)

1. Go to dash.cloudflare.com and sign up (no card needed for Pages and Workers free plans).
2. **Workers & Pages > Create > Pages > Connect to Git.** Authorize GitHub and pick the repository `Mo9696-boop/Whats-my-path`.
3. Build settings: framework **None**, build command **empty**, output directory **`public`**. Save and deploy. The branch to deploy is the one you have merged for production.
4. In the Pages project: **Settings > Variables and Secrets**. Add these as **Secrets** (names exactly as written):
   - `SUPABASE_URL`: the Project URL from step 1
   - `SUPABASE_SERVICE_ROLE_KEY`: the service_role key from step 1
   - `RATE_LIMIT_SALT`: a long random value you generate yourself. Run `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and paste the output. Keep it; changing it later only resets the abuse counters.
   - `AI_ENABLED`: `false` (set to `true` only after the privacy check in step 2 is done)
   - `AI_PROVIDER`: `gemini`
   - `AI_MODEL`: the model name from step 2
   - `AI_API_KEY`: the Google key from step 2

   Leave `DEV` unset: it is only for local development. If you skip AI, you can leave the four `AI_*` secrets out. Redeploy after changing secrets (Deployments > Retry, or push a commit).
5. Deploy the daily keep-alive worker: `npx wrangler login`, then `npx wrangler deploy -c workers/keepalive/wrangler.toml`, then set its two secrets: `npx wrangler secret put SUPABASE_URL -c workers/keepalive/wrangler.toml` and `npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY -c workers/keepalive/wrangler.toml` (paste each value when asked).

Why the keep-alive worker matters: Supabase pauses free projects after about a week without activity. This worker pings the database every day so it never pauses, deletes anti-abuse rows older than 24 hours, and anonymises free text older than 24 months. If it fails, Cloudflare shows the run as failed (Workers & Pages > the worker > Logs).

## 4. Check that it works

1. Open `https://<project>.pages.dev` (the address Cloudflare shows).
2. Complete the quiz and reach the results.
3. Open the private link in a new tab: your result appears.
4. Click **Delete my result**, then reload the private link: it must say the result no longer exists.
5. Open `/privacy.html` and confirm no `[...]` placeholder is left.

## 5. Switch the old GitHub Pages site off

Only after step 4 passes: GitHub repository **Settings > Pages > Source: None**.

## 6. Where to see your data

- Supabase dashboard > **Table editor**: `submissions` (results), `email_signups` (emails), `ai_usage` (AI calls).
- To export emails: Table editor > `email_signups` > **Export > CSV**. Only contact people who have consented and have not unsubscribed (`unsubscribed_at` is empty).
- To erase someone's email on request: delete their row in `email_signups`. To delete a result someone could not delete themselves, delete its row in `submissions` (the linked email and AI usage rows go with it).

## 7. Free-tier limits to watch

- **Supabase free:** about 500 MB of database, and the project pauses after a week of inactivity (the keep-alive worker prevents this). If a project does get paused, open the dashboard and click Restore.
- **Cloudflare free:** Pages builds and Workers requests have daily and monthly caps (Workers: 100,000 requests per day). Check Workers & Pages > Analytics now and then.
- **Gemini free tier:** requests per minute and per day are capped per model. Count AI calls in the `ai_usage` table (Table editor; filter on today's `created_at`; `ok = false` means a failed call). When the quota is exhausted the site falls back to the template analysis.
- Limits change: the provider's current pricing page is the reference.
