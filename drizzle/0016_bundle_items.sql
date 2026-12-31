CREATE TABLE "bundle_items" (
	"kind" text NOT NULL,
	"ref" text DEFAULT '' NOT NULL,
	"bundle_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bundle_items_kind_ref_pk" PRIMARY KEY("kind","ref")
);
--> statement-breakpoint
ALTER TABLE "bundle_items" ADD CONSTRAINT "bundle_items_bundle_id_bundles_id_fk" FOREIGN KEY ("bundle_id") REFERENCES "public"."bundles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bundle_items_bundle_idx" ON "bundle_items" USING btree ("bundle_id");--> statement-breakpoint

-- Server-only: RLS on and no grants. The site and the admin panel read and write it through the server.
ALTER TABLE public.bundle_items ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
REVOKE ALL ON public.bundle_items FROM anon, authenticated;--> statement-breakpoint

-- Current affairs can be paid now, so their text must not be readable straight from the database API.
-- The site always reads them through the server.
REVOKE SELECT ON public.ca_items FROM anon, authenticated;
