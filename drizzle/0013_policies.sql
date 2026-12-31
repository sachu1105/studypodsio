CREATE TABLE "policies" (
	"slug" text PRIMARY KEY NOT NULL,
	"intro" text NOT NULL,
	"body_md" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint

-- Server-only: RLS on and no grants. Students read policies through the site; only the admin panel writes them.
ALTER TABLE public.policies ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON public.policies FROM anon, authenticated;
