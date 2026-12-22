-- StudyPods v2: triggers, row level security and the PYQ analysis view (hand-written).
-- The app reads and writes through the server (Drizzle, as the owner) and checks auth in code.
-- These grants and policies are defence in depth for anything using the public API keys.
-- Default privileges (0001) already give anon/authenticated nothing on new tables and views.

-- ── questions.subject_id always follows the topic ───────────────────────────────
CREATE OR REPLACE FUNCTION public.questions_sync_subject()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  SELECT t.subject_id INTO NEW.subject_id FROM public.topics t WHERE t.id = NEW.topic_id;
  RETURN NEW;
END;
$$;--> statement-breakpoint

DROP TRIGGER IF EXISTS questions_sync_subject ON public.questions;--> statement-breakpoint
CREATE TRIGGER questions_sync_subject
  BEFORE INSERT OR UPDATE OF topic_id, subject_id ON public.questions
  FOR EACH ROW EXECUTE FUNCTION public.questions_sync_subject();--> statement-breakpoint

-- Moving a topic to another subject moves its questions with it.
CREATE OR REPLACE FUNCTION public.topics_propagate_subject()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.subject_id IS DISTINCT FROM OLD.subject_id THEN
    UPDATE public.questions SET subject_id = NEW.subject_id WHERE topic_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

DROP TRIGGER IF EXISTS topics_propagate_subject ON public.topics;--> statement-breakpoint
CREATE TRIGGER topics_propagate_subject
  AFTER UPDATE OF subject_id ON public.topics
  FOR EACH ROW EXECUTE FUNCTION public.topics_propagate_subject();--> statement-breakpoint

-- ── Existing data ───────────────────────────────────────────────────────────────
-- Weekly current-affairs quizzes built before v2.
UPDATE public.tests t SET kind = 'weekly_ca', answer_reveal = 'user_choice'
WHERE EXISTS (SELECT 1 FROM public.ca_weekly_digests d WHERE d.test_id = t.id);--> statement-breakpoint
-- PYQ questions already tagged with a year keep it; nothing else to backfill.

-- ── Row level security for the new tables ───────────────────────────────────────
ALTER TABLE public.pyq_papers ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.descriptive_questions ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.writing_guides ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.descriptive_attempts ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.question_reports ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

-- Papers: the list is public (good for SEO); questions and answers are gated elsewhere.
GRANT SELECT ON public.pyq_papers TO anon, authenticated;--> statement-breakpoint
DROP POLICY IF EXISTS "pyq_papers: read published" ON public.pyq_papers;--> statement-breakpoint
CREATE POLICY "pyq_papers: read published" ON public.pyq_papers
  FOR SELECT TO anon, authenticated
  USING (is_published OR public.is_admin());--> statement-breakpoint

-- Descriptive questions: never the model answer or the rubric (shown by the server after submit).
GRANT SELECT (id, exam_id, topic_id, pyq_paper_id, pyq_question_no, prompt_md, passage_md, instructions_md,
  word_limit, marks, suggested_minutes, is_important, is_published, sort_order, created_at, updated_at)
  ON public.descriptive_questions TO authenticated;--> statement-breakpoint
DROP POLICY IF EXISTS "descriptive_questions: signed-in read published" ON public.descriptive_questions;--> statement-breakpoint
CREATE POLICY "descriptive_questions: signed-in read published" ON public.descriptive_questions
  FOR SELECT TO authenticated
  USING (is_published OR public.is_admin());--> statement-breakpoint

GRANT SELECT ON public.writing_guides TO authenticated;--> statement-breakpoint
DROP POLICY IF EXISTS "writing_guides: signed-in read published" ON public.writing_guides;--> statement-breakpoint
CREATE POLICY "writing_guides: signed-in read published" ON public.writing_guides
  FOR SELECT TO authenticated
  USING (is_published OR public.is_admin());--> statement-breakpoint

-- Written answers: each student reads only their own. Writes go through the server.
GRANT SELECT ON public.descriptive_attempts TO authenticated;--> statement-breakpoint
DROP POLICY IF EXISTS "descriptive_attempts: read own" ON public.descriptive_attempts;--> statement-breakpoint
CREATE POLICY "descriptive_attempts: read own" ON public.descriptive_attempts
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_admin());--> statement-breakpoint

-- question_reports: no grants, server only.

-- ── Questions: the new columns are readable; the answer key still is not ─────────
GRANT SELECT (subject_id, type, difficulty, is_important, pyq_paper_id, pyq_question_no, is_outdated)
  ON public.questions TO authenticated;--> statement-breakpoint

-- ── Tests a student generated for themselves are private ────────────────────────
DROP POLICY IF EXISTS "tests: read published" ON public.tests;--> statement-breakpoint
CREATE POLICY "tests: read published" ON public.tests
  FOR SELECT TO anon, authenticated
  USING ((is_published AND (owner_id IS NULL OR owner_id = (SELECT auth.uid()))) OR public.is_admin());--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.can_access_test(p_test_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tests t
    WHERE t.id = p_test_id
      AND t.is_published
      AND (t.owner_id IS NULL OR t.owner_id = (SELECT auth.uid()))
      AND (t.is_free OR (t.bundle_id IS NOT NULL AND public.has_bundle(t.bundle_id)))
  ) OR public.is_admin();
$$;--> statement-breakpoint

-- ── PYQ analysis ────────────────────────────────────────────────────────────────
-- Topic share of each published objective paper. A plain view, so it is always current:
-- no refresh step to forget after an import or an edit. Server-only (no grants).
CREATE OR REPLACE VIEW public.pyq_topic_stats AS
WITH q AS (
  SELECT p.id AS paper_id, p.exam_id, p.year, q.subject_id, q.topic_id
  FROM public.pyq_papers p
  JOIN public.questions q ON q.pyq_paper_id = p.id
  WHERE p.is_published AND p.paper_type = 'objective'
), totals AS (
  SELECT paper_id, count(*) AS n FROM q GROUP BY paper_id
)
SELECT q.year,
       q.paper_id,
       q.exam_id,
       q.subject_id,
       q.topic_id,
       count(*)::int AS question_count,
       totals.n::int AS total_in_paper,
       round(100.0 * count(*) / totals.n, 2)::float8 AS percentage
FROM q
JOIN totals USING (paper_id)
GROUP BY q.year, q.paper_id, q.exam_id, q.subject_id, q.topic_id, totals.n;--> statement-breakpoint

REVOKE ALL ON public.pyq_topic_stats FROM anon, authenticated;
