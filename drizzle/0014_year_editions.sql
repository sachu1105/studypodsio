CREATE TABLE "ca_year_editions" (
	"year" smallint PRIMARY KEY NOT NULL,
	"content" jsonb NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ca_year_editions_year" CHECK ("ca_year_editions"."year" between 2000 and 2100)
);
--> statement-breakpoint

-- Server-only: RLS on and no grants. Students read editions through the site; only the admin panel writes them.
ALTER TABLE public.ca_year_editions ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON public.ca_year_editions FROM anon, authenticated;
