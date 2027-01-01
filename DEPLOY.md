# Deploying StudyPods to Vercel

A step-by-step runbook for taking this app live: **GitHub → Supabase → Google sign-in → Vercel**.
Written so a coding assistant (e.g. Copilot) and a person can follow it together. The person does the
dashboard clicks; the assistant runs commands and checks results.

---

## Rules for the assistant (read before doing anything)

1. **The shell is Windows PowerShell.** Set an env var for one command like this, with *single* quotes
   (a `$` in a password breaks double quotes):
   ```powershell
   $env:DATABASE_URL_DIRECT = 'postgresql://...'; pnpm db:migrate; Remove-Item Env:DATABASE_URL_DIRECT
   ```
   Never use the bash form `VAR=value command`; it does not work in PowerShell.
2. **Never commit secrets.** `.env*` files are git-ignored (except `.env.example`). Never paste keys,
   passwords or connection strings into code, commits, issues or chat logs. Ask the person to paste
   them directly into dashboards or into `.env.local` / `.env.target`.
3. **Never run `pnpm db:seed` against the live database.** It inserts placeholder sample content.
4. **Never run `pnpm db:generate`** during deploy. The migrations in `drizzle/` are final.
5. **Stop at every ✅ Checkpoint.** If it fails, use [Troubleshooting](#troubleshooting) before going
   on. Don't improvise workarounds that change app code.
6. Dashboard steps (Supabase, Google Cloud, Vercel, GitHub website) can only be done by the person.
   Tell them exactly which page and which field.

---

## What lives where

| Service          | What it does for this app                                        | Cost to start                                  |
| ---------------- | ---------------------------------------------------------------- | ---------------------------------------------- |
| **GitHub**       | Holds the code. Vercel deploys from it on every push.            | Free (use a **private** repo)                  |
| **Supabase**     | Postgres database, Google login (Auth), PDF storage              | Free plan (500 MB database)                    |
| **Google Cloud** | The "Continue with Google" OAuth client                          | Free                                           |
| **Vercel**       | Runs the Next.js site and the two daily/weekly cron jobs         | Hobby is free but **non-commercial only**. Selling bundles needs **Pro** (~$20/month). |
| **Razorpay**     | Payments. Optional on day one: payments start **Off**.            | Per-transaction fee                            |

No email service (Resend/SMTP) is needed: sign-in is Google only.

---

## Part 0: On the machine that has the local database (do this first)

The site's content (syllabus, notes, questions, papers, guides, bundles, current affairs) lives in the
**local Supabase database running in Docker on the development machine**. It can only be copied to the
live database **from that machine**. If you are reading this on a different laptop, do Part 0 on the
development machine first, or the live site will be empty.

### 0.1 Commit and push the code to GitHub

```powershell
git status                      # review what will be committed
git add -A
git commit -m "Prepare for deploy"
```

Create a **private** GitHub repository and push. Either with the GitHub CLI:

```powershell
gh auth login                   # once, if not logged in
gh repo create studypods --private --source . --push
```

or on github.com → **New repository** (private, no README) and then:

```powershell
git remote add origin https://github.com/YOUR-USER/studypods.git
git push -u origin main
```

✅ **Checkpoint:** the repo page on github.com shows the code, and `.env.local` is **not** in it.

### 0.2 Create the Supabase project

The person does this at <https://supabase.com/dashboard>:

1. **New project.** Region: **South Asia (Mumbai) `ap-south-1`**. Set a strong database password and
   save it in a password manager. It is needed below.
2. When it's ready, collect these values (keep them private):

| Value                     | Where in Supabase                                                         | Looks like                                                                       |
| ------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Project URL               | Project Settings → Data API (or API Keys page)                            | `https://abcdxyz.supabase.co`                                                    |
| Publishable key           | Project Settings → API Keys                                               | `sb_publishable_...`                                                             |
| Secret key                | Project Settings → API Keys (create one if only legacy keys are shown)    | `sb_secret_...`                                                                  |
| **Transaction pooler** URL | **Connect** button (top bar) → Transaction pooler                        | `postgresql://postgres.abcdxyz:PASSWORD@aws-0-ap-south-1.pooler.supabase.com:6543/postgres` |
| **Session pooler** URL    | **Connect** → Session pooler                                              | same host, port **5432**                                                         |

Notes:
- Replace `[YOUR-PASSWORD]` in the URLs with the real password. If the password has special characters
  (`@ : / # ? % &`), URL-encode them (e.g. `@` → `%40`), or reset the password to letters and digits only.
- Use the **pooler** URLs, not the "Direct connection" (`db.xxx.supabase.co`). The direct one is
  IPv6-only and fails on most home networks.

### 0.3 Create the tables in the live database

Use the **Session pooler (5432)** URL:

```powershell
$env:DATABASE_URL_DIRECT = 'postgresql://postgres.abcdxyz:PASSWORD@aws-0-ap-south-1.pooler.supabase.com:5432/postgres'; pnpm db:migrate; Remove-Item Env:DATABASE_URL_DIRECT
```

✅ **Checkpoint:** the command ends without errors, and Supabase → **Table Editor** shows tables such as
`exams`, `profiles`, `bundles`, `pyq_papers`, `ca_items`, `audit_log`. Supabase → **Storage** shows a
`topic-files` bucket.

### 0.4 Copy the content from local to live

The local Supabase stack must be running (`npx supabase start`), with `.env.local` pointing at it as usual.

Create a file named `.env.target` in the project root (it's git-ignored):

```env
TARGET_DATABASE_URL=postgresql://postgres.abcdxyz:PASSWORD@aws-0-ap-south-1.pooler.supabase.com:5432/postgres
TARGET_SUPABASE_URL=https://abcdxyz.supabase.co
TARGET_SUPABASE_SECRET_KEY=sb_secret_...
```

(`TARGET_SUPABASE_*` is only needed if topics have uploaded PDFs; keeping them doesn't hurt.)

```powershell
pnpm db:copy-content --dry-run   # shows what would be copied; changes nothing
pnpm db:copy-content
```

It copies content only (never users, attempts or purchases), runs in one transaction, refuses to run if
the live database already has content, and sets payments to **Off** on the live site.

✅ **Checkpoint:** Supabase → Table Editor → `exams`, `pyq_papers`, `questions` have rows.

Part 0 is done. Everything below can be done from any computer.

---

## Part 1: Google sign-in (Google Cloud Console)

The person does this at <https://console.cloud.google.com>:

1. Create a project (e.g. "StudyPods") or pick an existing one.
2. **APIs & Services → OAuth consent screen** (may be called **Google Auth Platform → Branding**):
   - User type **External**. App name `StudyPods`, support email, developer contact email.
   - Scopes: only the defaults (`email`, `profile`, `openid`). Nothing else.
   - **Audience → Publish app** (move from *Testing* to *In production*). While in Testing, only
     up to 100 listed test users can sign in. Basic scopes don't need Google's long review.
3. **Clients (Credentials) → Create OAuth client ID** → type **Web application**:
   - **Authorized redirect URIs:** `https://abcdxyz.supabase.co/auth/v1/callback`
     (your Supabase project URL + `/auth/v1/callback`).
   - Leave "Authorized JavaScript origins" empty.
4. Copy the **Client ID** and **Client secret**.

## Part 2: Supabase Auth settings

In the Supabase dashboard of the live project:

1. **Authentication → Sign In / Providers → Google:** enable, paste the Client ID and Client secret, save.
2. **Authentication → Sign In / Providers → Email:** **disable** it. The app offers Google only; leaving
   email on lets anyone request codes through the API.
3. **Authentication → URL Configuration:** fill in after Part 3 gives you the Vercel URL (see Part 4).

---

## Part 3: Vercel

The person does this at <https://vercel.com>:

1. **Add New → Project → Import** the GitHub repository (grant Vercel access to it if asked).
2. Settings on the import screen:
   - Framework preset: **Next.js** (auto-detected). Root directory: `./`.
   - Install command `pnpm install`, build command `pnpm build` (auto-detected from `pnpm-lock.yaml`).
3. **Environment Variables**: add these for **Production** (and Preview, if you'll use preview links):

| Name                                   | Value                                                                                       |
| -------------------------------------- | ------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`                 | For now `https://studypods.vercel.app` (the URL Vercel will give; fix it after the first deploy if different). No trailing slash. |
| `NEXT_PUBLIC_SUPABASE_URL`             | `https://abcdxyz.supabase.co`                                                               |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...`                                                                        |
| `DATABASE_URL`                         | The **Session pooler** URL, port **5432** (not 6543: see Troubleshooting)                   |
| `SUPABASE_SECRET_KEY`                  | `sb_secret_...`                                                                             |
| `CRON_SECRET`                          | 64 random hex characters, generated with the command below                                  |
| `AI_ENABLED`                           | `false`                                                                                     |

   Generate `CRON_SECRET` (the assistant can run this and show the person the output once):

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   Not needed now: `DATABASE_URL_DIRECT` (only for scripts on your machine), the three `RAZORPAY_*`
   variables (Part 7), `ANTHROPIC_API_KEY` (AI stays off), `GOOGLE_SITE_VERIFICATION` (Part 8).

4. Click **Deploy** and wait for the build (2–4 minutes).
5. After it succeeds: **Settings → Functions → Function Region → Mumbai, India (`bom1`)**, so the
   server sits next to the database. Then **Deployments → ⋯ → Redeploy**.

✅ **Checkpoint:** the deployment shows *Ready*. Opening its URL shows the StudyPods home page with your
content. Note the exact production URL (e.g. `https://studypods.vercel.app` or `https://studypods-abc.vercel.app`).

If the URL differs from what you put in `NEXT_PUBLIC_SITE_URL`, fix that variable and **Redeploy**.
`NEXT_PUBLIC_*` values are baked in at build time, so a redeploy is required after changing them.

## Part 4: Point Supabase back at the site

Supabase → **Authentication → URL Configuration**:

- **Site URL:** `https://studypods.vercel.app` (your production URL)
- **Redirect URLs** (add each):
  - `https://studypods.vercel.app/auth/callback`
  - `http://localhost:3000/auth/callback` (for local development)
  - Optional, for Vercel preview links: `https://*-YOUR-VERCEL-TEAM.vercel.app/**`

✅ **Checkpoint:** on the live site open `/login` → **Continue with Google** → choose an account → you
land back on the site signed in (your avatar/menu appears). Signing out and in again is one click.

## Part 5: Make yourself admin

Sign in on the live site once (Part 4), then from the project folder on any machine with the repo and
`pnpm install` done, using the **Session pooler (5432)** URL:

```powershell
$env:DATABASE_URL_DIRECT = 'postgresql://postgres.abcdxyz:PASSWORD@aws-0-ap-south-1.pooler.supabase.com:5432/postgres'; pnpm db:make-admin you@gmail.com; Remove-Item Env:DATABASE_URL_DIRECT
```

Use the same Google address you signed in with. Then reload the site; `/admin` opens.

✅ **Checkpoint:** `/admin` loads. **Admin → Audit log** shows your sign-in.

## Part 6: Final checks

- [ ] Home, syllabus, previous papers and current affairs pages show real content.
- [ ] `/robots.txt` and `/sitemap.xml` show your production URL (not localhost).
- [ ] Sign in with Google works on a phone too.
- [ ] Vercel → project → **Settings → Cron Jobs** lists two jobs. Click **Run** on the daily one; it
      should succeed (a 401 means `CRON_SECRET` is missing). On Hobby, crons run once a day at an
      approximate time within the scheduled hour.
- [ ] Admin → Settings → Payments shows **Off** (expected until Part 7).

The site is live.

---

## Part 7: Payments (when ready to sell)

Selling makes the site commercial: **move the Vercel project to the Pro plan** first (Hobby is for
non-commercial use only).

1. Razorpay Dashboard → **Account & Settings → API Keys** → generate **test** keys.
2. Vercel env vars: `NEXT_PUBLIC_RAZORPAY_KEY_ID` (`rzp_test_...`), `RAZORPAY_KEY_SECRET`,
   `RAZORPAY_WEBHOOK_SECRET` (a new random string, generated like `CRON_SECRET`). **Redeploy.**
3. Razorpay → **Webhooks → Add new webhook**: URL `https://YOUR-DOMAIN/api/razorpay/webhook`, the
   same secret, events `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`.
4. Admin → Settings → Payments → **Razorpay**. Buy a bundle with test UPI `success@razorpay`; check
   **/admin/purchases** shows it paid.
5. Going live: live keys + a separate **live-mode** webhook, update the env vars, **Redeploy**.

Details: README → "Payments (Razorpay)".

## Part 8: Custom domain (optional)

1. Vercel → project → **Settings → Domains** → add `studypods.in` (and `www`). Add the DNS records Vercel
   shows at your domain registrar. Wait until Vercel shows it as valid.
2. Update **everywhere the URL appears**, then redeploy:
   - Vercel env `NEXT_PUBLIC_SITE_URL` → `https://studypods.in` → **Redeploy**
   - Supabase → Auth → URL Configuration: Site URL + add `https://studypods.in/auth/callback`
   - Razorpay webhook URL (if set up)
   - Google Cloud: nothing to change (its redirect goes to Supabase)
   - Once `NEXT_PUBLIC_SITE_URL` names the new domain, pages on `studypodsio.vercel.app` redirect there
     permanently by themselves (`legacyHostRedirects` in `next.config.ts`). `/api` and `/auth` are left
     alone, so a webhook still pointing at the old URL keeps working until you update it.
3. Google Search Console: add a **Domain** property for `studypods.in` and verify it with the TXT record it
   gives you (add it in the registrar's DNS). Submit `https://studypods.in/sitemap.xml`. If the vercel.app
   address was verified before, use **Settings → Change of address** on that property.

---

## Shipping updates later

- **Code changes:** `git push` to `main`. Vercel builds and deploys automatically.
- **Database changes** (a new file appears in `drizzle/`): run Part 0.3's migrate command against the
  live database **before** pushing the code that needs it.
- **Env var changes:** edit in Vercel, then **Redeploy** (always needed for `NEXT_PUBLIC_*`).
- **Content:** edit through `/admin` on the live site. `db:copy-content` is a one-time tool; it refuses
  to run once the live database has content.

---

## Troubleshooting

| Symptom                                                                 | Cause and fix                                                                                                                                  |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Build fails: `Invalid server environment variables … CRON_SECRET`       | `CRON_SECRET` is shorter than 16 characters. Regenerate it with the `node -e` command.                                                          |
| Google shows **Error 400: redirect_uri_mismatch**                       | The OAuth client's redirect URI must be exactly `https://abcdxyz.supabase.co/auth/v1/callback`.                                               |
| Google shows **"Access blocked: app has not completed verification"** or only some accounts can sign in | The consent screen is still in *Testing*. Publish it (Part 1, step 2).                                                       |
| After Google, you land on `localhost:3000` or see "Sign-in didn't complete" | Supabase Site URL / Redirect URLs don't include the live URL (Part 4).                                                                     |
| Login page says "Sign-in is not configured yet"                         | `NEXT_PUBLIC_SUPABASE_URL` / `..._PUBLISHABLE_KEY` missing in Vercel, or added after the build. Add them and **Redeploy**.                      |
| Links do nothing, pages hang or show "Something went wrong"; Supabase shows queries stuck in `ClientRead` | `DATABASE_URL` points at the Transaction pooler (6543), which can hang when a page sends several queries at once. Use the **Session pooler, port 5432**, and redeploy. |
| `password authentication failed`                                        | Wrong password, or special characters not URL-encoded in the connection string.                                                               |
| `getaddrinfo ENOTFOUND db.xxxx.supabase.co` or a connect timeout from scripts | You used the Direct connection (IPv6). Use the **Session pooler (5432)** URL.                                                           |
| `db:copy-content` says the live database already has an exam            | Content was already copied. Nothing to do. Don't force it.                                                                                     |
| `db:copy-content` says `TARGET_DATABASE_URL is the same as your local database` | `DATABASE_URL_DIRECT` is still set to the live URL in this shell. Run `Remove-Item Env:DATABASE_URL_DIRECT` and retry.               |
| `db:make-admin` says "No profile found"                                 | Sign in on the live site with that Google account first, then rerun.                                                                          |
| Cron run returns **401**                                                | `CRON_SECRET` not set in Vercel Production. Add it and redeploy.                                                                              |
| Site suddenly can't reach the database after a quiet week                | Supabase's free plan pauses inactive projects. Restore it from the Supabase dashboard; the daily cron normally keeps it active.               |
| Changed an env var but nothing changed                                  | Vercel only applies env changes to new deployments. **Redeploy**.                                                                              |
