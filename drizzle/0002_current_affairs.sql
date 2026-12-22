CREATE TYPE "public"."ca_category" AS ENUM('national', 'kerala', 'international', 'economy', 'science_tech', 'awards', 'sports', 'appointments', 'schemes', 'defence', 'environment', 'days_events');--> statement-breakpoint
CREATE TYPE "public"."ca_created_by" AS ENUM('ai', 'admin');--> statement-breakpoint
CREATE TYPE "public"."ca_item_status" AS ENUM('draft', 'published', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."ca_question_status" AS ENUM('draft', 'published');--> statement-breakpoint
CREATE TYPE "public"."ca_source_type" AS ENUM('rss', 'manual');--> statement-breakpoint
CREATE TABLE "ca_bookmarks" (
	"user_id" uuid NOT NULL,
	"ca_item_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ca_bookmarks_user_id_ca_item_id_pk" PRIMARY KEY("user_id","ca_item_id")
);
--> statement-breakpoint
CREATE TABLE "ca_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"raw_item_id" uuid,
	"title" text NOT NULL,
	"summary_md" text NOT NULL,
	"category" "ca_category" NOT NULL,
	"exam_tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"event_date" date NOT NULL,
	"source_name" text NOT NULL,
	"source_url" text,
	"status" "ca_item_status" DEFAULT 'draft' NOT NULL,
	"created_by" "ca_created_by" DEFAULT 'admin' NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ca_items_raw_item_id_unique" UNIQUE("raw_item_id")
);
--> statement-breakpoint
CREATE TABLE "ca_job_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"ok" boolean,
	"stats" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"errors" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ca_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ca_item_id" uuid NOT NULL,
	"question_text" text NOT NULL,
	"option_a" text NOT NULL,
	"option_b" text NOT NULL,
	"option_c" text NOT NULL,
	"option_d" text NOT NULL,
	"correct_option" "answer_option" NOT NULL,
	"explanation" text DEFAULT '' NOT NULL,
	"status" "ca_question_status" DEFAULT 'draft' NOT NULL,
	"question_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ca_questions_question_id_unique" UNIQUE("question_id")
);
--> statement-breakpoint
CREATE TABLE "ca_raw_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_id" uuid NOT NULL,
	"title" text NOT NULL,
	"link" text,
	"published_at" timestamp with time zone,
	"raw_summary" text DEFAULT '' NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	"guid" text NOT NULL,
	"attempts" smallint DEFAULT 0 NOT NULL,
	"processed_at" timestamp with time zone,
	"ai_relevant" boolean,
	"ai_reason" text,
	"last_error" text,
	CONSTRAINT "ca_raw_items_guid_unique" UNIQUE("guid")
);
--> statement-breakpoint
CREATE TABLE "ca_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"type" "ca_source_type" DEFAULT 'rss' NOT NULL,
	"url" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"attribution_text" text DEFAULT '' NOT NULL,
	"is_government" boolean DEFAULT false NOT NULL,
	"last_fetched_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ca_weekly_digests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"week_start" date NOT NULL,
	"week_end" date NOT NULL,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"test_id" uuid,
	"pdf_path" text,
	"item_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ca_weekly_digests_week_start_unique" UNIQUE("week_start"),
	CONSTRAINT "ca_weekly_digests_slug_unique" UNIQUE("slug"),
	CONSTRAINT "ca_weekly_digests_range" CHECK ("ca_weekly_digests"."week_end" = "ca_weekly_digests"."week_start" + 6)
);
--> statement-breakpoint
ALTER TABLE "ca_bookmarks" ADD CONSTRAINT "ca_bookmarks_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ca_bookmarks" ADD CONSTRAINT "ca_bookmarks_ca_item_id_ca_items_id_fk" FOREIGN KEY ("ca_item_id") REFERENCES "public"."ca_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ca_items" ADD CONSTRAINT "ca_items_raw_item_id_ca_raw_items_id_fk" FOREIGN KEY ("raw_item_id") REFERENCES "public"."ca_raw_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ca_questions" ADD CONSTRAINT "ca_questions_ca_item_id_ca_items_id_fk" FOREIGN KEY ("ca_item_id") REFERENCES "public"."ca_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ca_questions" ADD CONSTRAINT "ca_questions_question_id_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."questions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ca_raw_items" ADD CONSTRAINT "ca_raw_items_source_id_ca_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."ca_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ca_weekly_digests" ADD CONSTRAINT "ca_weekly_digests_test_id_tests_id_fk" FOREIGN KEY ("test_id") REFERENCES "public"."tests"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ca_items_feed_idx" ON "ca_items" USING btree ("status","event_date");--> statement-breakpoint
CREATE INDEX "ca_items_category_idx" ON "ca_items" USING btree ("category","status");--> statement-breakpoint
CREATE INDEX "ca_job_runs_recent_idx" ON "ca_job_runs" USING btree ("job","started_at");--> statement-breakpoint
CREATE INDEX "ca_questions_item_idx" ON "ca_questions" USING btree ("ca_item_id");--> statement-breakpoint
CREATE INDEX "ca_raw_items_pending_idx" ON "ca_raw_items" USING btree ("processed_at","attempts");