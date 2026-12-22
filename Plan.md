You are building "StudyPods" — a simple, fast, beautifully designed exam-prep website for Kerala High Court Assistant aspirants (more exams later). Keep the scope small, the code clean, and the UX excellent.

## Tech stack
- Next.js 15 (App Router) + TypeScript (strict), deployed on Vercel
- Tailwind CSS + shadcn/ui (customised, not default-looking)
- Supabase: Postgres database, Auth (Google + email OTP), Storage (PDFs)
- Drizzle ORM for schema + migrations
- Razorpay for payments (orders API + webhook signature verification; server-side only)
- Zod for all input validation; Server Actions / Route Handlers for mutations
- Markdown (with GFM) for topic content, rendered safely (no raw HTML injection)

## Design direction
- Clean, calm, study-focused. Light theme default, optional dark mode.
- Minimal shadows — use 1px borders, soft background tints, and spacing for hierarchy.
- Highly readable: body 16–18px, line-height ~1.7, max reading width ~70ch.
- Fonts: Inter (English) + Noto Sans Malayalam (Malayalam content must render well; content may be bilingual).
- One accent colour (e.g. deep teal or indigo), neutral greys, clear green/red for correct/wrong.
- Mobile-first — most users are on phones. Large tap targets, sticky bottom actions on mobile.
- Shallow navigation: everything reachable in ≤3 taps. Breadcrumbs on content pages.
- Respect accessibility: WCAG AA contrast, keyboard navigable, focus states visible.

## Access rules
- PUBLIC (no login, good for SEO): home page, exam overview, syllabus tree, topic titles.
- LOGIN REQUIRED: topic notes/PDFs, practice questions, mock tests, results, purchases.
- ADMIN ONLY: /admin (role stored in a profiles table; enforce on server + Supabase RLS).

## Data model (Postgres)
- exams (id, slug, name, description, is_active)
- subjects (id, exam_id, name, order)
- topics (id, subject_id, title, slug, content_md, order, is_published)
- topic_files (id, topic_id, title, storage_path)  — PDFs
- questions (id, topic_id, question_text, option_a..d, correct_option, explanation_md,
  source enum['manual','ai','pyq'], pyq_year nullable, is_verified bool, is_published bool)
- tests (id, exam_id, title, description, duration_minutes, marks_per_question,
  negative_mark (configurable, default 0), is_free bool, bundle_id nullable, is_published)
- test_questions (test_id, question_id, order)
- bundles (id, exam_id, title, description, price_inr, is_active)  — e.g. "Previous Year Questions Pack"
- purchases (id, user_id, bundle_id, razorpay_order_id, razorpay_payment_id, status, amount, created_at)
- attempts (id, user_id, test_id, started_at, submitted_at, score, correct, wrong, unanswered)
- attempt_answers (attempt_id, question_id, selected_option nullable, is_marked_for_review)
- topic_progress (user_id, topic_id, completed bool) — optional, light
Write RLS policies so users can read only their own attempts/purchases, and paid tests only if purchased.

## User features
1. Home: what the exam is, key dates (admin-editable), "Start studying" CTA, free mock CTA.
2. Syllabus: subject → topic tree with expand/collapse; progress tick per topic.
3. Topic page: markdown notes with expandable sections (accordion), attached PDFs (view/download),
   then "Practice questions" — one at a time or list mode; reveal answer + explanation after choosing.
4. Mock tests list: free tests + locked paid tests (lock icon, price, "Unlock bundle" button).
5. Test-taking screen:
   - Countdown timer (auto-submit at 0; survives page refresh — store started_at server-side).
   - Question palette (answered / not answered / marked for review / current) — drawer on mobile.
   - Next / Previous / Mark for review / Clear response.
   - Confirm dialog before submit showing counts.
   - Autosave answers to server every change (debounced).
6. Result page: score, correct/wrong/unanswered, time taken, then full review with
   the user's answer vs answer key and explanation. Filter: all / wrong / unanswered.
7. My account: attempts history with scores, purchased bundles.
8. Purchase flow: Razorpay checkout → verify signature server-side → webhook as source of truth → unlock.

## Admin panel (/admin)
- Dashboard: counts (users, attempts, purchases, revenue).
- CRUD for exams, subjects, topics (markdown editor with live preview), PDF upload.
- Questions: CRUD, filter by topic/source/verified, and BULK IMPORT from CSV/JSON
  (columns: topic_slug, question, a, b, c, d, correct, explanation, source, pyq_year).
  Show a preview + validation errors before import. Imported AI questions default to is_verified=false.
- Only verified + published questions can be added to tests.
- Tests: create test, set duration/marks/negative mark, pick questions (search + filter by topic),
  reorder, mark free or attach to a bundle, publish.
- Bundles: create, set price, toggle active.
- Purchases: list with status; manual grant access (for support cases).
- Site settings: exam key dates text, announcement banner.

## Quality requirements
- Server-side scoring only (never trust client for correct answers; never send correct_option
  to the client during a test).
- Loading skeletons, empty states, friendly error messages.
- SEO: metadata per page, sitemap.xml, robots.txt, OG image.
- Fast: static/ISR for public pages, Lighthouse 90+ on mobile.
- Seed script with 1 exam, 3 subjects, 6 topics, 30 sample questions, 2 free tests.
- .env.example, README with setup + Vercel/Supabase deploy steps.

## Build order
1. Project setup, design tokens, layout, auth.
2. Schema + RLS + seed.
3. Public pages + syllabus + topic pages.
4. Practice questions.
5. Mock test engine + results.
6. Admin panel (content, questions, bulk import, tests).
7. Bundles + Razorpay.
8. Polish: a11y, SEO, performance, README.

Work step by step. After each step, summarise what was built and what to test before moving on.