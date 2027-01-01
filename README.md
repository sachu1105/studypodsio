# StudyPods

Calm, fast exam prep for Kerala High Court Assistant aspirants: syllabus-wise notes (English and
Malayalam) organised by the real exam pattern, PDFs, practice questions with explanations, mock tests
(full, previous-year, subject, topic, important, build-your-own) in exam or practice mode, previous
year papers with a topic-wise analysis, descriptive-test practice with model answers and self-scoring,
progress tracking, daily current affairs with a weekly quiz, and paid test bundles through Razorpay.
There is an admin panel for content, questions, papers, tests, current affairs, bundles and purchases,
with JSON import/export and paste-to-parse for fast entry. **No AI is needed to run it.**

**Stack:**
- Next.js 15 (App Router, Server Actions), TypeScript strict
- Tailwind CSS v4 with Radix primitives
- Supabase: Postgres, Auth (Google), Storage
- Drizzle ORM, Zod, Razorpay
- Optional: Claude API (Anthropic SDK) for current-affairs triage, off by default (`AI_ENABLED=false`)
- Playwright and axe for end-to-end and accessibility tests

---

## Contents

- [Quick start (local)](#quick-start-local)
- [Environment variables](#environment-variables)
- [Database: migrations, seed, admins](#database-migrations-seed-admins)
- [Auth setup](#auth-setup)
- [Payments (Razorpay)](#payments-razorpay)
- [Deploy: Supabase + Vercel](#deploy-supabase--vercel)
- [Admin guide](#admin-guide)
- [Mocks, previous papers and the descriptive test](#mocks-previous-papers-and-the-descriptive-test)
- [Current affairs](#current-affairs)
- [Constitution](#constitution)
- [Testing](#testing)
- [How it's built](#how-its-built)
- [Project layout](#project-layout)

---

## Quick start (local)

You need **Node 20+**, **pnpm** and **Docker** (for the local Supabase stack).

```bash
pnpm install
npx supabase start          # local Postgres, Auth, Storage and Mailpit (prints keys)
cp .env.example .env.local  # fill in from the output of `supabase start` (see below)
pnpm db:migrate             # tables, RLS policies, functions, storage bucket
pnpm db:seed                # sample exam, notes, questions, tests and a ₹99 bundle
pnpm dev                    # http://localhost:3000
```

Local values for `.env.local`, taken from `npx supabase status`:

```env
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...   # "Publishable key"
SUPABASE_SECRET_KEY=sb_secret_...                         # "Secret key"
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres
```

Sign in at `/login` with any email address. The 6-digit code arrives in **Mailpit** at
<http://127.0.0.1:54324>. This email-code form only appears against the local stack, for development and
the e2e tests; a hosted Supabase project shows Google sign-in only.

For a ready-made **demo admin**, run `pnpm db:demo-admin`. It creates `admin@studypods.test` with the
admin role. Sign in with that address and take the code from Mailpit. This only works against the
local stack and refuses to run anywhere else.

To make your own account an admin:

```bash
pnpm db:make-admin you@example.com      # sign in once first, so the account exists
```

The site still renders without Supabase keys (sign-in shows a "not configured" notice), so you can
review the design without setting anything up.

## Environment variables

| Variable                               | Where it's used | Notes                                                                                                                  |
| -------------------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`                 | public          | Canonical URL for metadata, sitemap, OG tags and auth redirects. No trailing slash.                                    |
| `NEXT_PUBLIC_SUPABASE_URL`             | public          | Supabase project URL.                                                                                                  |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | public          | `sb_publishable_...`. A legacy anon key also works.                                                                    |
| `DATABASE_URL`                         | server          | App runtime. On Vercel use the **Session pooler** (port 5432); the Transaction pooler (6543) can hang.                 |
| `DATABASE_URL_DIRECT`                  | scripts         | Migrations and seed: **Session pooler** or direct connection (port 5432). Falls back to `DATABASE_URL`.                |
| `SUPABASE_SECRET_KEY`                  | server          | `sb_secret_...`. Signs PDF upload and download URLs.                                                                   |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID`          | public          | `rzp_test_...` / `rzp_live_...`. Inlined at build time: **redeploy after changing it**. Payment mode (Off / Demo / Razorpay) is chosen in Admin → Settings → Payments. |
| `RAZORPAY_KEY_SECRET`                  | server          | Creates orders and verifies checkout signatures.                                                                       |
| `RAZORPAY_WEBHOOK_SECRET`              | server          | Verifies webhook signatures.                                                                                           |
| `CRON_SECRET`                          | server          | 16+ random characters. Vercel Cron sends it as `Authorization: Bearer …`. Without it the cron routes refuse everything. |
| `AI_ENABLED`                           | server          | Default `false`: no AI anywhere; new feed items wait in the admin **Inbox**. `true` turns on the optional AI triage.    |
| `ANTHROPIC_API_KEY`                    | server          | Only with `AI_ENABLED=true`: Claude API key for current-affairs triage. Never read otherwise.                          |
| `CA_LLM_MODEL`, `CA_LLM_EFFORT`        | server          | Optional. Default `claude-opus-5-5` at `low` effort. See [Current affairs](#current-affairs).                          |
| `CA_MAX_ITEMS_PER_RUN`                 | server          | Optional. Most new items sent to the AI per daily run (default 40). The rest wait for the next run.                    |

Server-only values are never sent to the browser. Files that read them import `server-only`, so a
mistaken client import fails the build.

## Database: migrations, seed, admins

| Command                            | What it does                                                                                    |
| ---------------------------------- | ----------------------------------------------------------------------------------------------- |
| `pnpm db:migrate`                  | Applies `drizzle/*.sql` (schema, RLS policies, SQL functions, triggers, storage bucket).        |
| `pnpm db:generate`                 | After editing `src/db/schema.ts`: writes a new migration. Review it, then `db:migrate`.         |
| `pnpm db:seed`                     | Adds the sample exam if it's missing. `pnpm db:seed --reset` rebuilds it (deletes its attempts). |
| `pnpm db:make-admin <email>`       | Gives an existing user the admin role. Add `--revoke` to remove it.                             |
| `pnpm db:studio`                   | Drizzle Studio, a database browser.                                                             |

`drizzle/0001_rls_and_functions.sql` is hand-written: row-level security, column grants that hide
answer keys, the `is_admin()` / `has_bundle()` / `can_access_test()` helpers, the new-user profile
trigger and the private `topic-files` storage bucket. Keep it in place when generating new
migrations.

## Auth setup

Sign-in is **Google only**. No password and no emails, so no SMTP provider (Resend etc.) is needed.
Google login is free on both sides; Supabase's free plan covers 50,000 monthly active users.

1. **Authentication → URL Configuration**
   - Site URL: your production URL, e.g. `https://studypods.in`
   - Redirect URLs: `https://YOUR-DOMAIN/auth/callback`, `http://localhost:3000/auth/callback`
2. **Google.** In Google Cloud Console → APIs & Services:
   - **OAuth consent screen:** app name, support email, your domain. Then **publish** it (Testing → In
     production). While in Testing only the test users you list (up to 100) can sign in.
   - **Credentials → OAuth client ID** (*Web application*) with the redirect URI
     `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`.
   - In Supabase enable **Sign In / Providers → Google** with that client ID and secret.
3. **Turn email sign-in off.** In **Sign In / Providers → Email**, disable the provider. The app no
   longer offers email codes, but the Supabase API would still accept them while it's on.

Email-code sign-in remains only for the local stack (`NEXT_PUBLIC_SUPABASE_URL` on `127.0.0.1` or
`localhost`), where codes land in Mailpit. The server actions refuse it anywhere else.

Locally, `supabase/config.jsonc` already sets the redirect URLs and the code template (for the local
email-code sign-in), and raises the email rate limit. Restart the stack (`npx supabase stop && npx supabase start`) after editing it.

## Payments (Razorpay)

How a purchase works:

1. The student taps **Buy** on `/bundles/[id]`. A server action creates a Razorpay **order**. The amount
   comes from the bundle price in the database, never from the browser. It also records a `created`
   purchase. Repeat taps within an hour reuse the same unpaid order.
2. Razorpay Checkout opens (its script loads only when tapped). On success, the browser sends back the
   payment id and signature. The server checks the signature with `RAZORPAY_KEY_SECRET` and unlocks
   the bundle immediately.
3. The **webhook** `POST /api/razorpay/webhook` is the source of truth. It checks the HMAC of the raw
   body with `RAZORPAY_WEBHOOK_SECRET`, then marks the purchase paid even if step 2 never reached us
   (tab closed, network drop).
   - Both paths are idempotent and check the amount charged.
   - `payment.failed` marks the purchase failed. A full `refund.processed` revokes access.
   - A second payment for a bundle the student already owns is kept and labelled "Refund this
     payment".

Setup:

1. Razorpay Dashboard → **Account & Settings → API Keys**. Generate keys and put them in
   `NEXT_PUBLIC_RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`. Start with **test mode**.
2. Dashboard → **Webhooks → Add new webhook**:
   - URL: `https://YOUR-DOMAIN/api/razorpay/webhook`
   - Secret: a long random string, also set as `RAZORPAY_WEBHOOK_SECRET`
   - Events: `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`
3. Test with Razorpay's test cards and UPI ID (`success@razorpay`), then confirm that the purchase shows
   as paid in **/admin/purchases**.
4. Locally, Razorpay can't reach `localhost`, so only the checkout-signature path runs. To test
   webhooks, run a tunnel (e.g. `cloudflared tunnel --url http://localhost:3000`) and register its URL
   as a test-mode webhook.
5. Going live: switch to live keys and add a live-mode webhook (test and live webhooks are separate).
   Then redeploy, because the key id is inlined at build time.

Support cases (paid but not unlocked, offline payments, refunds): **/admin/purchases → Grant access**
or **Revoke**.

## Deploy: Supabase + Vercel

The full step-by-step runbook (PowerShell commands, checkpoints, troubleshooting) is in
[DEPLOY.md](DEPLOY.md). Summary:

1. **Supabase project.** Create one in the Mumbai region (`ap-south-1`) to keep latency low for Kerala.
   - From **Connect**, copy the Session pooler URL (5432) for `DATABASE_URL` and the Session
     pooler URL (5432) for `DATABASE_URL_DIRECT`.
   - From **Project Settings → API Keys**, copy the publishable and secret keys.
2. **Migrate, then copy your content from your machine.** Don't run `db:seed` on the live database: it
   adds placeholder sample papers.
   ```bash
   DATABASE_URL_DIRECT="postgresql://...:5432/postgres" pnpm db:migrate
   ```
   Then put the live connection in `.env.target` (git-ignored) and copy the content you built locally
   (syllabus, notes, questions, papers, guides, bundles, settings, current affairs; never users,
   attempts or purchases). It only fills an empty database, runs in one transaction and turns
   payments Off:
   ```bash
   # .env.target
   TARGET_DATABASE_URL=postgresql://...:5432/postgres
   TARGET_SUPABASE_URL=https://xxxx.supabase.co      # only if you have topic PDFs
   TARGET_SUPABASE_SECRET_KEY=sb_secret_...          # only if you have topic PDFs

   pnpm db:copy-content --dry-run    # shows what would be copied
   pnpm db:copy-content
   ```
3. **Auth.** Follow [Auth setup](#auth-setup) with your production domain: Google sign-in, email provider off.
4. **Vercel.** Import the repository. The framework preset is Next.js, the install command is
   `pnpm install` and the build command is `pnpm build`.
   - Add every variable from the table above for **Production** (and Preview if you use it).
   - Set the function region to Mumbai (**Settings → Functions → Region: bom1**) so it sits next to
     the database.
5. **Domain.** Add it in Vercel, then update `NEXT_PUBLIC_SITE_URL`, the Supabase Site URL and redirect
   URLs, and the Razorpay webhook URL. Redeploy.
6. **Cron jobs.** `vercel.json` schedules the current-affairs jobs (daily 05:30 IST, weekly Monday
   06:00 IST). Set `CRON_SECRET` in Vercel before the first run (and `ANTHROPIC_API_KEY` only if you set `AI_ENABLED=true`).
7. **First admin.** Sign in on the live site, then run
   `DATABASE_URL_DIRECT=... pnpm db:make-admin you@example.com`.
8. **Check.** Open `/robots.txt`, `/sitemap.xml`, sign in with Google, make a test-mode
   purchase, then switch Razorpay to live.

Public pages (home, syllabus) are static with hourly revalidation, and admin edits refresh them
immediately. If content ever looks stale, use **Admin → Dashboard → Refresh site content**.

## Admin guide

Everything is at `/admin` (admins only; everyone else gets a 404).

- **Home page:** change the headlines and the sentences around them. An empty field shows the original.
- **Constitution:** change the explanation, memory trick or text of any Article.
- **Paid bundles → Edit → How it looks:** label, offer text, headline, icon, colour and animation of a pack.
  Display only: the price and who gets access never depend on it.
- **Content:** exams → subjects → topics.
  - Notes are Markdown, with a live preview. Each `##` heading becomes a collapsible section on the
    topic page.
  - Malayalam works as is. PDFs up to 25 MB upload straight to private storage. Students get
    short-lived signed links.
- **Questions:** the editor follows the order you type in: subject → topic (searchable, remembers the
  last one) → question → options → correct answer → explanation → difficulty, important, PYQ paper and
  question number → verified, published. It shows a live preview and warns about near-duplicates.
  **Save & add next** (Ctrl+Enter) keeps the topic and paper and moves to the next question number.
  - **Paste questions** (`/admin/questions/paste`): paste numbered questions with options and
    `Answer: B`; they become editable cards, then import in one go.
  - **Import & export** (`/admin/import`): JSON for questions, a full PYQ paper, descriptive questions,
    topic notes or current-affairs news. **Check** is a dry run with line-numbered errors and a preview; **Import** is
    all-or-nothing. Templates download from the page, and any of the four can be exported. Topics are
    matched by slug (with an option to create missing ones), the answer accepts A–D or 0–3, and a PYQ
    import refreshes the paper's test and the analysis.
  - The older CSV import is still there for spreadsheets.
  - Questions with `source: ai` always arrive **unverified** and can't go into a test until you verify them.
- **PYQ papers:** one per exam, year and type (objective or descriptive). Each becomes a full timed test,
  a browsable paper and a column in the analysis. The list warns about PYQ questions not linked to a
  paper, and a paper page about missing question numbers.
- **Descriptive test:** writing types are the topics of the descriptive section (add one there). Each has
  guides (Markdown with a live preview) and questions with a passage, word limit, marks, a model answer
  and marking points (the rubric builder shows whether the points add up to the marks).
- **Letters** (`/admin/feedback`): suggestions, help requests and star ratings from the public `/feedback` page
  (open to signed-out visitors too), with the average rating, Reply (opens your mail app), Mark read and Delete.
  The newest unread letters also show on the admin's own account page.
- **Question reports:** students' "Report an error" flags, with Fixed / Dismiss.
- **Tests:** set the kind (full mock, subject, topic, important, weekly), duration, marks and negative
  marks, when answers are shown (after submit, after each question, or the student's choice), sections,
  shuffling and instructions; free or part of a bundle.
  - Pick from verified and published questions only (the database enforces this too), then reorder.
  - A test needs at least one question before it can be published. Tests and questions that already
    have attempts can't be deleted, which keeps results intact.
- **Bundles:** title, description and price in whole rupees. Paid tests point at a bundle.
- **Purchases:** filter by status, grant access by email, revoke.
- **Settings:** everything about the site itself, as tabs: the announcement (countdown or own message, with a link and a
  last day) and key dates, home page wording, payments, policies, usage and the activity log.
- **Current affairs:** review queue, manual add, weekly digests and sources. See below.
- **Users** (`/admin/users`): everyone who has registered, with counts (registered, new this week,
  active in the last hour/today/week, paying). Filter by active today, new, never signed in (asked for a
  code but never entered it), paying or admins; search by email or name; sort by newest or most recently
  active. Each user's page shows their signed-in devices, purchases, totals and their activity.
  - *Last seen* is the latest of their sign-in, session refresh (roughly hourly while the site is open)
    and logged action. *Active now* means seen in the last 15 minutes and still signed in.
- **Activity log** (`/admin/activity`): the audit log, newest first, in IST. Filter by kind (sign-in,
  student, admin, payment, system), failures only, dates, or search by email, action, IP or text.
  **Export CSV** downloads up to 20,000 entries (the export is itself logged).

### What the audit log records

Every row has who (user id and email), when, what (`action`, a readable summary and a small JSON of
details), the target, success or failure, the IP and the browser.

| Kind    | Logged                                                                                                    |
| ------- | --------------------------------------------------------------------------------------------------------- |
| Sign-in | code requested, sign-up (first sign-in), sign-in (email code, email link, Google), wrong code, sign-out   |
| Student | test/paper started and submitted (with score), written answer submitted and self-scored, question report, letter sent (not its text), topic done, news saved, PDF opened |
| Admin   | every create, update, delete, move, publish, import and export in the admin, grants and revokes, payment mode, settings |
| Payment | checkout opened, payment confirmed or failed, Razorpay webhooks (paid, failed, refunded), demo purchases |
| System  | the daily and weekly current-affairs jobs                                                                 |

Not logged, on purpose: answer autosaves, per-question answer checks and page views (they would bury
everything else). Secret-looking fields (passwords, tokens, signatures) are never stored.

The table (`audit_logs`) is server-only (RLS on, no grants) and **append-only**: a trigger refuses
updates and deletes. Rows keep the email, so history survives a deleted account. To prune old rows,
in one transaction:

```sql
begin;
set local app.audit_prune = 'on';
delete from public.audit_logs where created_at < now() - interval '1 year';
commit;
```

## Mocks, previous papers and the descriptive test

**Exam pattern.** The objective paper is 100 marks: General English 50, General Knowledge 40, Basic
Maths & Mental Ability 10. Sections carry their marks and order; topics carry a weightage note and a
"static GK" flag (current-affairs topics get an "answers may be outdated" note).

**Mock tests** (`/tests`): tabs for full mocks, previous year papers, subject, topic and important
mocks, **Create your own** (pick subjects or topics, 10/25/50/100 questions, time automatic or custom,
only questions you got wrong or haven't seen) and the weekly current-affairs quiz.
- The intro page shows sections, marking and instructions; the student picks exam or practice mode
  and ticks "I have read the instructions".
- Exam mode: the server holds the deadline (10 s grace), answers autosave, one open attempt per test.
  Practice mode is untimed and shows the answer and explanation after each question.
- The runner has section tabs, a five-state palette, Previous / Mark for review / Clear / Save & Next,
  keys 1–4, N, P and M, and "Report an error in this question".
- Results: score, rank and percentile, sections, topics weakest first with "Practise this topic", time
  per question with slow ones flagged, answer review filters, Retake, **Retake only wrong** and the
  attempt history trend.

**Previous year papers** (`/pyq`): browse a paper with "Show answer" per question or for all (paid
papers need their bundle), attempt it timed, and see `/pyq/analysis`: a heatmap of the share of each
paper per topic and year, the top 10 topics, static GK vs current affairs, and a per-paper analysis.

**Descriptive test** (`/descriptive`): each writing type has guides, important questions, previous
year questions and practice questions. The answer screen autosaves (and keeps a copy on the device when
offline), counts words against the limit, has an optional timer and shows the passage alongside.
After submitting, the model answer appears next to the student's and they score themselves against the
marking points. A whole descriptive paper can be written against the clock. History is on `/account`.

## Current affairs

Public pages: `/current-affairs` (the feed by **edition**: everything published on one day, in IST, grouped
into category cards with jump links; category chips; search), `/current-affairs/week/<monday>`
(weekly digest and quiz), `/current-affairs/revise` (one story per screen) and
`/current-affairs/bookmarks` (signed in). The home page shows this week's stories and the latest quiz.

**Schedule.** A new edition goes up Monday to Friday at 12 noon IST. The page's status line says whether today's
edition is out, still due, or that there is none today, and when the next one is. The hour and days are
`CA_EDITION_HOUR` and `CA_EDITION_DAYS` in `src/lib/ca/constants.ts`; the page only describes the schedule, so
importing at another time works and simply shows that time.

**How a story gets published:**

1. **Daily, 05:30 IST:** `GET /api/cron/current-affairs` fetches every active RSS source. New entries
   are stored once (unique `guid`), so re-running the job never duplicates anything.
2. **Without AI (the default):** new entries wait in **Admin → Current affairs → Inbox**. **Write story**
   opens the add form prefilled with the title, link, source and date; the admin writes the summary
   and optional MCQs in their own words. **Dismiss** clears entries that aren't exam-relevant.
   **With `AI_ENABLED=true`:** each new entry goes to Claude with a strict JSON schema. Claude decides
   if it is exam-relevant, writes a title and a summary of at most 80 words in its own words, picks a
   category and the event date, and drafts 0–2 MCQs. Irrelevant entries are skipped with a reason. The
   feed text is treated as data, never as instructions.
   **By hand, in bulk:** **Import JSON** (`/admin/current-affairs/import`) takes a file of news items,
   typically one per day (format below).
3. Stories become **drafts**. Nothing is ever published automatically.
4. An admin reviews them at **Admin → Current affairs**: the original title and link sit next to the AI
   summary, so checking takes seconds. Edit inline, then approve (which also publishes the MCQs) or
   reject. Bulk approve is in the sticky bar.
5. **Weekly, Monday 06:00 IST:** `GET /api/cron/current-affairs-weekly` builds last week's digest from
   published stories. It also builds a free mock test from that week's approved MCQs, using the normal
   tests engine. The questions are copied into a hidden, unpublished topic, so they never appear in
   topic practice. The digest publishes itself when it has 10 or more stories; otherwise it waits as a
   draft for an admin.

Every run is logged; see **Sources → Recent runs**. Failures are recorded per source (for example a
feed that is down) and don't stop the other sources.

**JSON import.** One file, usually one day. `date` and `source` at the top are defaults; any item can
override them with its own `event_date` and `source`. **Copy prompt for Claude** on the page gives a
prompt that turns pasted news into this format, with summaries in Claude's own words.

```json
{
  "date": "2026-12-21",
  "source": "PIB",
  "news": [
    {
      "title": "Short factual headline",
      "summary": "3–5 lines in your own words. **Bold** one or two key facts.",
      "category": "national",
      "source_url": "https://pib.gov.in/…",
      "mcqs": [{ "question": "…", "options": ["…", "…", "…", "…"], "answer": "B", "explanation": "…" }]
    }
  ]
}
```

`category` is one of `national`, `kerala`, `international`, `economy`, `science_tech`, `awards`, `sports`,
`appointments`, `schemes`, `defence`, `environment`, `days_events` (friendly spellings such as
"Science & Tech" are accepted). With **Publish right away** on, every item needs a `source_url`;
untick it to import drafts and approve them in Stories. News already there (same title on the same date,
or the same link with a similar title) is skipped, so re-uploading a file is safe. `mcqs` and `tags` are optional; at most 300
items per file.

**Rules the code enforces:**
- Every story shows "Source: …" with a link to the original. An item can't be approved without a
  link.
- Summaries are written in our own words. The feed's own text is kept for admins only and is never
  shown publicly.

**Sources.** A PIB source is added by migration. PIB's servers currently answer automated requests
with HTTP 403, and the bot doesn't try to get around that. If it keeps failing, it shows under
**Sources** as "Last check failed". In that case, add other official feeds, or use **Add manually**
(handy for Kerala news anyway).

**Run the jobs by hand:**
```bash
curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/current-affairs
curl -H "Authorization: Bearer $CRON_SECRET" "http://localhost:3000/api/cron/current-affairs-weekly?week=2026-12-07"
```
Admins can also use **Sources → Run ingestion now** and **Weekly digests → Build digest**.

**Optional AI setup.** Set `AI_ENABLED=true`, then locally `ant auth login` (or set `ANTHROPIC_API_KEY`
in `.env.local`); on Vercel, set `ANTHROPIC_API_KEY`. With the flag off, no AI code is loaded.
- The default is `claude-opus-5-5` at `low` effort: it's classification and short summaries, and a
  person reviews every result anyway.
- Server-side refusal fallbacks are on.
- Cost is roughly a few cents per item. `CA_LLM_MODEL` switches to a cheaper model if you prefer.

**PDF.** The digest page has **Print or save as PDF**, which uses a print-friendly layout with the
site chrome hidden. A server-generated PDF in Storage (the `pdf_path` column) isn't built yet.

## Constitution

`/constitution` searches all Articles, the Schedules and the amendments. Each Article has its own page.

- **Text and amendment history** come from the Government of India's official PDF edition (Legislative Department), never from another website. The date of the edition is `asOf` in `src/lib/constitution/data.json`.
- **Explanations, search words and memory tricks** are our own: `scripts/constitution/notes-*.txt`, `src/lib/constitution/memory.ts` and `extras.ts`.
- **Small changes** need no code: Admin → Constitution. Only what you write is stored (`constitution_edits`); an empty field shows the built-in version.

When a new official edition is published, download the PDF and run (needs Python and `pymupdf`):

```bash
pip install --target <pylib> pymupdf
python -I scripts/constitution/extract.py <pylib> <official.pdf> <raw.json>
cd scripts/constitution && python -I build.py <raw.json> extra.json ../../src/lib/constitution/data.json
```

`build.py` prints anything it could not read. Compare those Articles with the PDF, put corrections in `extra.json`, and set the new `asOf` date at the end of `build.py`.

**107th Amendment (2026):** the edition of 10 September 2026 is older than it, so Articles 54, 55, 81, 82, 170, 330, 332 and 334A show the earlier wording with a notice. Pasting the new text in Admin → Constitution removes the notice.

## Testing

```bash
pnpm typecheck && pnpm lint
pnpm test:e2e     # needs the local Supabase stack running and seeded
```

`test:e2e` builds into `.next-e2e` and serves it on port 3123, so it runs next to `pnpm dev`. The
suites run on a Pixel 7 viewport:

- `student.spec.ts`: sign in with an emailed code, notes, practice, mark complete, a full timed test
  (autosave, refresh keeps the timer, palette, submit), results filters, account.
- `admin.spec.ts`: access control, settings, import with validation and duplicates, the AI-question
  rule, test builder, PDF upload and download, manual grant.
- `payments.spec.ts`: bundle pages, webhook signature rejection, wrong-amount rejection, idempotent
  unlock, refund revokes access.
- `mocks.spec.ts`: a previous-year paper in exam mode (sections, palette, keys, mark for review,
  submit, results, Retake only wrong), practice mode reveal surviving a reload, and Create your own.
- `descriptive.spec.ts`: hub, writing type and guide; write → autosave → reload → offline copy →
  submit → model answer → self-score → account history; the timed descriptive paper.
- `current-affairs.spec.ts`: a local RSS feed through the daily cron (the e2e server turns on the
  optional AI with a fake, `AI_ENABLED=true` and `CA_LLM_STUB=1`),
  cron auth and idempotency, the review queue (edit, approve, bulk approve, reject, MCQ edit, delete
  and add), manual add, the public feed, filters and search, bookmarks, the weekly digest and quiz,
  quick revise and the home widget. Cleans up its own rows.
- `feedback.spec.ts`: a letter from a signed-out visitor and from a student, the envelope animation, reduced motion,
  and the admin inbox. Cleans up its own rows.
- `a11y.spec.ts`: axe WCAG 2.1 AA checks on public, student and admin pages, the test runner, the
  confirm dialog and results, in light and dark mode.

Every page visited also fails the test if anything makes it scroll sideways on a phone.

## How it's built

**Security**

- Authorization happens on the server, in every page, route and server action. Admin is a role in
  `profiles`, checked with `requireAdmin()`. Row-level security is a second layer for anything that
  uses the public key.
- Answer keys never leave the server before submission. Postgres column grants hide `correct_option`
  and `explanation` from the public API roles.
- Scoring is server-only. Each attempt's deadline is fixed when it starts, and late answers are
  rejected after a 10-second grace period. Submitting takes a row lock, so scoring is idempotent.
- Paid test questions are visible only to students who own the bundle, enforced in the app and in RLS.
- Every input is validated with Zod. Markdown renders without raw HTML.

**Performance**

- Home and syllabus pages are statically generated with ISR. Per-user bits (header avatar, progress
  ticks) load from tiny JSON endpoints, so pages stay cacheable.
- Radix packages are imported individually. The Razorpay script loads only when Buy is tapped.
- Fonts are self-hosted through `next/font`.

**Design**

- One accent colour, 1px borders rather than shadows, 16–18px text at line-height ~1.7, and about 70
  characters per line for notes.
- Mobile first: a bottom tab bar, sticky actions, and a bottom-sheet question palette.
- Dark mode, visible focus rings, and reduced motion respected. Inter and Noto Sans Malayalam.

## Project layout

```
src/
  app/
    (site)/                 public + signed-in pages (header, footer, mobile tab bar)
      exams/[examSlug]/     syllabus (static) and [topicSlug] topic pages
      tests/                test list and intro          results/[attemptId]  review
      bundles/              bundle list and [bundleId] purchase page
      account/
    (focus)/tests/[id]/attempt   distraction-free test runner
    (auth)/login/           Google sign-in (email code on the local stack only)
    admin/                  admin panel
    api/                    me, progress, files/[id] (signed PDF links), razorpay/webhook
    sitemap.ts robots.ts manifest.ts opengraph-image.tsx icon.svg apple-icon.tsx
  components/               ui/ (primitives), layout/, content/, practice/, test/, admin/, bundles/
  db/                       Drizzle schema and client
  lib/
    actions/                server actions (student, admin, payments)
    content.ts tests.ts practice.ts bundles.ts razorpay.ts auth.ts ...
  middleware.ts             session refresh and sign-in redirect for protected routes
drizzle/                    SQL migrations (generated, plus hand-written RLS)
scripts/                    seed, make-admin
supabase/                   local stack config and email template
e2e/                        Playwright suites
```
