-- StudyPods: security layer (hand-written).
--
-- Model:
--   * The Next.js server talks to Postgres through Drizzle as the database owner and enforces
--     authorization in code (it always filters by the verified Supabase user id).
--   * Everything reachable with the public/publishable key (anon + authenticated roles through
--     the Supabase Data API) is locked down here with column grants + Row Level Security.
--   * Correct answers and explanations are never readable by anon/authenticated.

-- ── Lock down defaults ──────────────────────────────────────────────────────────
-- Supabase grants every new table in "public" to anon/authenticated. Remove that, for these
-- tables and for tables created by later migrations, and grant back only what is needed.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;--> statement-breakpoint
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;--> statement-breakpoint
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated, public;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated, public;--> statement-breakpoint

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.topics ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.topic_files ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.bundles ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.tests ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.test_questions ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.attempts ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.attempt_answers ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.topic_progress ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

-- ── Helper functions ────────────────────────────────────────────────────────────
-- SECURITY DEFINER so policies can consult profiles/purchases without recursive RLS checks.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin'
  );
$$;--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.has_bundle(p_bundle_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.purchases pu
    WHERE pu.user_id = (SELECT auth.uid())
      AND pu.bundle_id = p_bundle_id
      AND pu.status = 'paid'
  );
$$;--> statement-breakpoint

-- A user may see a test's question list only if it is published and free, or they bought its bundle.
CREATE OR REPLACE FUNCTION public.can_access_test(p_test_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tests t
    WHERE t.id = p_test_id
      AND t.is_published
      AND (t.is_free OR (t.bundle_id IS NOT NULL AND public.has_bundle(t.bundle_id)))
  ) OR public.is_admin();
$$;--> statement-breakpoint

-- anon needs is_admin() too: it appears in policies that apply to anonymous visitors.
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.has_bundle(uuid) TO authenticated;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.can_access_test(uuid) TO authenticated;--> statement-breakpoint

-- ── Profiles ────────────────────────────────────────────────────────────────────
GRANT SELECT ON public.profiles TO authenticated;--> statement-breakpoint
-- Users may rename themselves but never change their role.
GRANT UPDATE (full_name) ON public.profiles TO authenticated;--> statement-breakpoint
CREATE POLICY "profiles: read own or admin" ON public.profiles
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()) OR public.is_admin());--> statement-breakpoint
CREATE POLICY "profiles: update own" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));--> statement-breakpoint

-- Create a profile for every new auth user.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (
    NEW.id,
    NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name', '')), '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;--> statement-breakpoint

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;--> statement-breakpoint
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();--> statement-breakpoint

-- Backfill users who signed up before this migration (e.g. while testing step 1).
INSERT INTO public.profiles (id, full_name)
SELECT u.id, NULLIF(TRIM(COALESCE(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', '')), '')
FROM auth.users u
ON CONFLICT (id) DO NOTHING;--> statement-breakpoint

-- ── Public content ──────────────────────────────────────────────────────────────
GRANT SELECT ON public.exams, public.subjects, public.tests, public.bundles, public.site_settings
  TO anon, authenticated;--> statement-breakpoint

CREATE POLICY "exams: read active" ON public.exams
  FOR SELECT TO anon, authenticated
  USING (is_active OR public.is_admin());--> statement-breakpoint

CREATE POLICY "subjects: read for active exams" ON public.subjects
  FOR SELECT TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.exams e WHERE e.id = exam_id AND e.is_active) OR public.is_admin());--> statement-breakpoint

-- Topic titles are public (SEO); the notes body (content_md) is for signed-in users only.
GRANT SELECT (id, subject_id, title, slug, sort_order, is_published, created_at, updated_at)
  ON public.topics TO anon;--> statement-breakpoint
GRANT SELECT ON public.topics TO authenticated;--> statement-breakpoint
CREATE POLICY "topics: read published" ON public.topics
  FOR SELECT TO anon, authenticated
  USING (is_published OR public.is_admin());--> statement-breakpoint

GRANT SELECT ON public.topic_files TO authenticated;--> statement-breakpoint
CREATE POLICY "topic_files: signed-in read for published topics" ON public.topic_files
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.topics t WHERE t.id = topic_id AND t.is_published) OR public.is_admin());--> statement-breakpoint

CREATE POLICY "tests: read published" ON public.tests
  FOR SELECT TO anon, authenticated
  USING (is_published OR public.is_admin());--> statement-breakpoint

CREATE POLICY "bundles: read active" ON public.bundles
  FOR SELECT TO anon, authenticated
  USING (is_active OR public.is_admin());--> statement-breakpoint

CREATE POLICY "site_settings: read" ON public.site_settings
  FOR SELECT TO anon, authenticated
  USING (true);--> statement-breakpoint

-- ── Questions: never expose the answer key ──────────────────────────────────────
-- No grant on correct_option or explanation_md. The server reveals them only after the user
-- answers (practice) or submits (tests).
GRANT SELECT (id, topic_id, question_text, option_a, option_b, option_c, option_d, source, pyq_year)
  ON public.questions TO authenticated;--> statement-breakpoint
CREATE POLICY "questions: signed-in read verified + published" ON public.questions
  FOR SELECT TO authenticated
  USING ((is_published AND is_verified) OR public.is_admin());--> statement-breakpoint

-- Paid tests: question list visible only to buyers.
GRANT SELECT ON public.test_questions TO authenticated;--> statement-breakpoint
CREATE POLICY "test_questions: free or purchased" ON public.test_questions
  FOR SELECT TO authenticated
  USING (public.can_access_test(test_id));--> statement-breakpoint

-- Only verified + published questions may be added to tests.
CREATE OR REPLACE FUNCTION public.check_test_question()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.questions q
    WHERE q.id = NEW.question_id AND q.is_verified AND q.is_published
  ) THEN
    RAISE EXCEPTION 'Only verified and published questions can be added to tests (question %)', NEW.question_id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

DROP TRIGGER IF EXISTS test_questions_verified ON public.test_questions;--> statement-breakpoint
CREATE TRIGGER test_questions_verified
  BEFORE INSERT OR UPDATE OF question_id ON public.test_questions
  FOR EACH ROW EXECUTE FUNCTION public.check_test_question();--> statement-breakpoint

-- ── User-owned data ─────────────────────────────────────────────────────────────
-- Purchases, attempts and answers are written only by the server (payment verification,
-- server-side scoring), so users get read access to their own rows and nothing else.
GRANT SELECT ON public.purchases, public.attempts, public.attempt_answers TO authenticated;--> statement-breakpoint

CREATE POLICY "purchases: read own" ON public.purchases
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_admin());--> statement-breakpoint

CREATE POLICY "attempts: read own" ON public.attempts
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_admin());--> statement-breakpoint

CREATE POLICY "attempt_answers: read own" ON public.attempt_answers
  FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.attempts a WHERE a.id = attempt_id AND a.user_id = (SELECT auth.uid()))
    OR public.is_admin()
  );--> statement-breakpoint

GRANT SELECT, INSERT, UPDATE, DELETE ON public.topic_progress TO authenticated;--> statement-breakpoint
CREATE POLICY "topic_progress: own rows" ON public.topic_progress
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));--> statement-breakpoint

-- ── Seed the settings singleton ─────────────────────────────────────────────────
INSERT INTO public.site_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;--> statement-breakpoint

-- ── Storage: private bucket for topic PDFs ──────────────────────────────────────
-- Admins upload through the server with the secret key. Signed-in users get short-lived
-- signed URLs created by the server.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('topic-files', 'topic-files', false, 26214400, ARRAY['application/pdf'])
ON CONFLICT (id) DO NOTHING;--> statement-breakpoint

DROP POLICY IF EXISTS "topic-files: signed-in read" ON storage.objects;--> statement-breakpoint
CREATE POLICY "topic-files: signed-in read" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'topic-files');
