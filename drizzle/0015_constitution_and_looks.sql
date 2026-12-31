CREATE TABLE "constitution_edits" (
	"article_id" text PRIMARY KEY NOT NULL,
	"gist" text DEFAULT '' NOT NULL,
	"keys" text DEFAULT '' NOT NULL,
	"tip" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"body_text" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bundles" ADD COLUMN "look" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "home_copy" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint

-- Server-only: RLS on and no grants. Students read the Constitution pages through the site; only the admin panel writes here.
ALTER TABLE public.constitution_edits ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON public.constitution_edits FROM anon, authenticated;
