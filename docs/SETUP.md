# L'Après-Thèse: owner setup guide

This guide puts the site online. Everything is free. **Do not add a payment method to any account** (Supabase, Google AI Studio, Cloudflare). If a page asks for a card, stop and choose the free option, or skip that step.

Commands below are typed in a terminal opened in the project folder. You need Node.js installed.

Keep these values private (never paste them in a chat, an email or a public file): the Supabase **service key** (secret key), the **Google API key**, and **RATE_LIMIT_SALT**.

## 0. Before go-live: check your contact details

`public/privacy.html` names you as the person responsible and gives your contact email. The page tells people to write to this address to erase their email or a result, so it must be an address you read. To change it later (for example to an address on your own domain), search the file for the current address and replace every occurrence (4 places).

## 0b. Get the code and install it

1. On the repository page `github.com/Mo9696-boop/Whats-my-path`, click **Code > Download ZIP** and unzip it (or, if you know git, `git clone`). Open a terminal in that folder.
2. Install Node.js (the **LTS** version) from nodejs.org if `node -v` shows nothing.
3. Run `npm install` once in the folder. This also installs the Supabase and Cloudflare command-line tools used below (they are listed in `package.json`, so `npx supabase` and `npx wrangler` use those exact versions).

## 1. Supabase (the database)

1. Go to supabase.com, sign up (no card), click **New project**.
2. Pick a name, a database password (save it in your password manager), and the region **Europe: Frankfurt or Paris**. Choose the **Free** plan.
3. When the project is ready, copy two values from **Project Settings**:
   - the **Project URL** (Project Settings > Data API, or > API on older dashboards);
   - the **server key**. Newer dashboards show it under **Project Settings > API Keys** as a **Secret key** starting with `sb_secret_` (click "Reveal", or create one). Older dashboards show a **service_role** key, which newer dashboards list under **Legacy API keys**. Either one works: the site passes it to Supabase only as the API key. Never use the publishable / anon key here.

   This key is a secret: it bypasses every access rule. Wherever this guide says `SUPABASE_SERVICE_ROLE_KEY`, paste this key.
4. Link the project from your terminal: `npx supabase login`, then `npx supabase link` and choose your project. It may ask for the database password from step 2.
5. Create all the tables: `npx supabase db push --remote` (`--remote` targets your online project; without it newer versions try a local database). This applies **all** migration files in `supabase/migrations/`, in order. Say yes when asked (it may ask for the database password again).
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
2. **Workers & Pages > Create > Pages > Connect to Git.** Authorize GitHub and pick the repository `Mo9696-boop/Whats-my-path`. Name the project `apres-these` (it matches the `name` in `wrangler.toml`).
3. Build settings: framework **None**, build command **`npm ci`**, output directory **`public`**. The build command is not empty on purpose: the site's API (in `functions/`) imports npm packages, and reports on Cloudflare's docs tracker and in community threads say that with an empty build command the install step can be skipped and the API then fails to build. Running `npm ci` guarantees the packages are installed either way. Save and deploy. The branch to deploy is the one you have merged for production.
4. In the Pages project: **Settings > Variables and Secrets**. Add these as **Secrets** (names exactly as written):
   - `SUPABASE_URL`: the Project URL from step 1
   - `SUPABASE_SERVICE_ROLE_KEY`: the secret key (`sb_secret_...`) or legacy service_role key from section 1
   - `RATE_LIMIT_SALT`: a long random value you generate yourself. Run `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and paste the output. Keep it; changing it later only resets the abuse counters.
   - `AI_ENABLED`: `false` (set to `true` only after the privacy check in step 2 is done)
   - `AI_PROVIDER`: `gemini`
   - `AI_MODEL`: the model name from step 2
   - `AI_API_KEY`: the Google key from step 2

   Also add one plain **Variable** (not a secret): `NODE_VERSION` = `22`, so the build uses a current Node.js. Leave `DEV` unset: it is only for local development. If you skip AI, you can leave the four `AI_*` secrets out. Redeploy after changing secrets (Deployments > Retry, or push a commit).
5. Deploy the daily keep-alive worker: `npx wrangler login`, then `npx wrangler deploy -c workers/keepalive/wrangler.toml` (if it asks you to register a free `workers.dev` subdomain, accept; the worker itself gets no public address, it only runs on its daily schedule). Then set its two secrets: `npx wrangler secret put SUPABASE_URL -c workers/keepalive/wrangler.toml` and `npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY -c workers/keepalive/wrangler.toml` (paste each value when asked).

Why the keep-alive worker matters: Supabase pauses free projects after about a week without activity. This worker pings the database every day so it never pauses, deletes anti-abuse rows older than 24 hours, and anonymises free text older than 24 months. If it fails, Cloudflare shows the run as failed (Workers & Pages > the worker > Logs).

## 4. Check that it works

1. Open `https://<project>.pages.dev` (the address Cloudflare shows).
2. Complete the quiz and reach the results.
3. Copy the private link and open it in a new tab: your result appears. (The **Delete my result** button does not show there.)
4. Go back to the first tab (the results screen) and click **Delete my result**, then reload the private-link tab: it should say the result no longer exists.
5. Open `/privacy.html` and confirm your name and contact email are shown.
6. After this first real use, check the API's CPU time: Cloudflare dashboard > Workers & Pages > `apres-these` > **Functions** (metrics / CPU time). The free plan allows **10 ms of CPU per request**; a cold start was measured at about 14 ms in testing, so an occasional request over the limit can happen. If many requests fail with CPU-limit errors, tell the developer.

## 5. The old GitHub Pages address

The old address (`mo9696-boop.github.io/Whats-my-path/`) now serves only `index.html` at the repository root, which redirects visitors to `https://apres-these.pages.dev/`, so old shared links keep working. If you ever move to your own domain, change the address in that file. To switch the old address off entirely instead: GitHub repository **Settings > Pages > Source: None**.

## 6. Where to see your data

- Supabase dashboard > **Table editor**: `submissions` (results), `email_signups` (emails), `ai_usage` (AI calls).
- To export emails: Table editor > `email_signups` > **Export > CSV**. Only contact people who have consented and have not unsubscribed (`unsubscribed_at` is empty).
- To erase someone's email on request: delete their row in `email_signups`.
- To delete a result on request: ask the person for their private link (it ends with `?r=` followed by a code). In the Table editor open `submissions`, filter the `public_token` column by that code, and delete the row. The linked email and AI usage rows are deleted with it.

## 7. Free-tier limits to watch

- **Supabase free:** about 500 MB of database and 5 GB of egress (data sent out) per month, and the project pauses after a week of inactivity (the keep-alive worker prevents this). If a project does get paused, open the dashboard and click Restore.
- **Database capacity:** each saved result takes about **25 KB** in Postgres, so the 500 MB free database holds roughly **19,000 results**. When it is full, Supabase makes the database read-only: the site keeps working (quiz, results from templates) but stops saving new results and emails. To check the size, open Supabase > **SQL Editor** and run:

  ```sql
  select pg_size_pretty(pg_database_size(current_database()));
  ```

  and, per table:

  ```sql
  select relname, pg_size_pretty(pg_total_relation_size(relid))
  from pg_catalog.pg_statio_user_tables where schemaname = 'public'
  order by pg_total_relation_size(relid) desc;
  ```

  Check it every few months; above about 400 MB, ask the developer what to clean up.
- **Cloudflare free:** the site's API (Pages Functions) counts as Workers requests: **100,000 requests per day**, and 10 ms of CPU per request (see section 4, step 6). Pages builds also have a monthly cap. Check Workers & Pages > Analytics now and then.
- **Gemini free tier:** requests per minute and per day are capped per model. Count AI calls in the `ai_usage` table (Table editor; filter on today's `created_at`; `ok = false` means a failed call). When the quota is exhausted the site falls back to the template analysis.
- Limits change: the provider's current pricing page is the reference.
