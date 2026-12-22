-- Current affairs: row level security and grants.
-- The app reads and writes through the server (Drizzle, which bypasses RLS) and checks auth in code.
-- These policies are defence in depth for anything using the public API keys.
-- Default privileges (0001) already give anon/authenticated nothing on new tables.

ALTER TABLE public.ca_sources ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.ca_raw_items ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.ca_items ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.ca_questions ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.ca_weekly_digests ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.ca_bookmarks ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.ca_job_runs ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

-- Published items and digests are public (the pages are public and indexed).
GRANT SELECT ON public.ca_items, public.ca_weekly_digests TO anon, authenticated;--> statement-breakpoint

DROP POLICY IF EXISTS "ca_items: read published" ON public.ca_items;--> statement-breakpoint
CREATE POLICY "ca_items: read published" ON public.ca_items
  FOR SELECT TO anon, authenticated
  USING (status = 'published' OR public.is_admin());--> statement-breakpoint

DROP POLICY IF EXISTS "ca_weekly_digests: read published" ON public.ca_weekly_digests;--> statement-breakpoint
CREATE POLICY "ca_weekly_digests: read published" ON public.ca_weekly_digests
  FOR SELECT TO anon, authenticated
  USING (is_published OR public.is_admin());--> statement-breakpoint

-- Bookmarks: each user sees and manages only their own.
GRANT SELECT, INSERT, DELETE ON public.ca_bookmarks TO authenticated;--> statement-breakpoint

DROP POLICY IF EXISTS "ca_bookmarks: own rows" ON public.ca_bookmarks;--> statement-breakpoint
CREATE POLICY "ca_bookmarks: own rows" ON public.ca_bookmarks
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));--> statement-breakpoint

-- ca_sources, ca_raw_items, ca_questions (answer keys) and ca_job_runs: no grants, server only.
