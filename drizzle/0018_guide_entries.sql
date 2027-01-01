CREATE TABLE "guide_entries" (
	"guide" text NOT NULL,
	"id" text NOT NULL,
	"content" jsonb NOT NULL,
	"is_hidden" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guide_entries_guide_id_pk" PRIMARY KEY("guide","id")
);

--> statement-breakpoint

-- Server-only: RLS on and no grants. Students read the guide through the site; only the admin panel writes here.
ALTER TABLE public.guide_entries ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON public.guide_entries FROM anon, authenticated;
