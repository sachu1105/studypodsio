CREATE TYPE "public"."access_type" AS ENUM('free', 'bundle');--> statement-breakpoint
CREATE TYPE "public"."answer_reveal" AS ENUM('after_submit', 'per_question', 'user_choice');--> statement-breakpoint
CREATE TYPE "public"."attempt_mode" AS ENUM('exam', 'practice');--> statement-breakpoint
CREATE TYPE "public"."difficulty" AS ENUM('easy', 'medium', 'hard');--> statement-breakpoint
CREATE TYPE "public"."paper_type" AS ENUM('objective', 'descriptive');--> statement-breakpoint
CREATE TYPE "public"."question_type" AS ENUM('mcq', 'descriptive');--> statement-breakpoint
CREATE TYPE "public"."report_status" AS ENUM('open', 'resolved', 'dismissed');--> statement-breakpoint
CREATE TYPE "public"."subject_kind" AS ENUM('objective', 'descriptive');--> statement-breakpoint
CREATE TYPE "public"."test_kind" AS ENUM('full_mock', 'pyq_full', 'subject', 'topic', 'important', 'custom', 'weekly_ca');--> statement-breakpoint
CREATE TABLE "descriptive_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"descriptive_question_id" uuid NOT NULL,
	"test_attempt_id" uuid,
	"answer_text" text DEFAULT '' NOT NULL,
	"word_count" integer DEFAULT 0 NOT NULL,
	"time_spent_seconds" integer DEFAULT 0 NOT NULL,
	"rubric_checks" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"self_score" numeric(6, 2),
	"submitted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "descriptive_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"exam_id" uuid NOT NULL,
	"topic_id" uuid NOT NULL,
	"pyq_paper_id" uuid,
	"pyq_question_no" integer,
	"prompt_md" text NOT NULL,
	"passage_md" text DEFAULT '' NOT NULL,
	"instructions_md" text DEFAULT '' NOT NULL,
	"word_limit" integer,
	"marks" numeric(5, 2) DEFAULT 10 NOT NULL,
	"suggested_minutes" integer,
	"model_answer_md" text DEFAULT '' NOT NULL,
	"rubric" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_important" boolean DEFAULT false NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "descriptive_questions_marks_check" CHECK ("descriptive_questions"."marks" > 0),
	CONSTRAINT "descriptive_questions_word_limit_check" CHECK ("descriptive_questions"."word_limit" is null or "descriptive_questions"."word_limit" between 1 and 5000)
);
--> statement-breakpoint
CREATE TABLE "pyq_papers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"exam_id" uuid NOT NULL,
	"year" smallint NOT NULL,
	"paper_type" "paper_type" NOT NULL,
	"title" text NOT NULL,
	"exam_date" date,
	"duration_minutes" integer NOT NULL,
	"total_marks" numeric(8, 2),
	"marks_per_question" numeric(5, 2) DEFAULT 1 NOT NULL,
	"negative_mark" numeric(5, 2) DEFAULT 0 NOT NULL,
	"source_pdf_path" text,
	"source_note" text DEFAULT '' NOT NULL,
	"access" "access_type" DEFAULT 'free' NOT NULL,
	"bundle_id" uuid,
	"is_published" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pyq_papers_year_check" CHECK ("pyq_papers"."year" between 1950 and 2100),
	CONSTRAINT "pyq_papers_duration_check" CHECK ("pyq_papers"."duration_minutes" between 1 and 600),
	CONSTRAINT "pyq_papers_marks_check" CHECK ("pyq_papers"."marks_per_question" > 0 and "pyq_papers"."negative_mark" >= 0)
);
--> statement-breakpoint
CREATE TABLE "question_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"question_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"attempt_id" uuid,
	"reason" text NOT NULL,
	"message" text DEFAULT '' NOT NULL,
	"status" "report_status" DEFAULT 'open' NOT NULL,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "writing_guides" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"topic_id" uuid NOT NULL,
	"title" text NOT NULL,
	"content_md" text DEFAULT '' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_published" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "attempt_answers" ADD COLUMN "time_spent_seconds" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "attempt_answers" ADD COLUMN "revealed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "attempts" ADD COLUMN "mode" "attempt_mode" DEFAULT 'exam' NOT NULL;--> statement-breakpoint
ALTER TABLE "attempts" ADD COLUMN "layout" jsonb;--> statement-breakpoint
-- Hand-edited: add nullable, backfill from the topic, then require it (a trigger in 0006 keeps it in step).
ALTER TABLE "questions" ADD COLUMN "subject_id" uuid;--> statement-breakpoint
UPDATE "questions" q SET "subject_id" = t."subject_id" FROM "topics" t WHERE t."id" = q."topic_id";--> statement-breakpoint
ALTER TABLE "questions" ALTER COLUMN "subject_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "type" "question_type" DEFAULT 'mcq' NOT NULL;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "difficulty" "difficulty";--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "is_important" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "pyq_paper_id" uuid;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "pyq_question_no" integer;--> statement-breakpoint
ALTER TABLE "questions" ADD COLUMN "is_outdated" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Hand-edited: backfill slugs from names (unique within each exam), then require them.
ALTER TABLE "subjects" ADD COLUMN "slug" text;--> statement-breakpoint
WITH base AS (
  SELECT "id", "exam_id",
    COALESCE(NULLIF(trim(both '-' from regexp_replace(lower("name"), '[^a-z0-9]+', '-', 'g')), ''), 'subject') AS b
  FROM "subjects"
), numbered AS (
  SELECT "id", b, row_number() OVER (PARTITION BY "exam_id", b ORDER BY "sort_order", "id") AS n FROM base
  JOIN "subjects" USING ("id", "exam_id")
)
UPDATE "subjects" s SET "slug" = CASE WHEN numbered.n = 1 THEN numbered.b ELSE numbered.b || '-' || numbered.n END
FROM numbered WHERE numbered."id" = s."id";--> statement-breakpoint
ALTER TABLE "subjects" ALTER COLUMN "slug" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "subjects" ADD COLUMN "kind" "subject_kind" DEFAULT 'objective' NOT NULL;--> statement-breakpoint
ALTER TABLE "subjects" ADD COLUMN "marks" integer;--> statement-breakpoint
ALTER TABLE "tests" ADD COLUMN "kind" "test_kind" DEFAULT 'full_mock' NOT NULL;--> statement-breakpoint
ALTER TABLE "tests" ADD COLUMN "subject_id" uuid;--> statement-breakpoint
ALTER TABLE "tests" ADD COLUMN "topic_id" uuid;--> statement-breakpoint
ALTER TABLE "tests" ADD COLUMN "pyq_paper_id" uuid;--> statement-breakpoint
ALTER TABLE "tests" ADD COLUMN "answer_reveal" "answer_reveal" DEFAULT 'after_submit' NOT NULL;--> statement-breakpoint
ALTER TABLE "tests" ADD COLUMN "sectioned" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tests" ADD COLUMN "shuffle_questions" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tests" ADD COLUMN "shuffle_options" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tests" ADD COLUMN "instructions_md" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "tests" ADD COLUMN "owner_id" uuid;--> statement-breakpoint
ALTER TABLE "topics" ADD COLUMN "weightage_note" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "topics" ADD COLUMN "is_static_gk" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "descriptive_attempts" ADD CONSTRAINT "descriptive_attempts_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "descriptive_attempts" ADD CONSTRAINT "descriptive_attempts_descriptive_question_id_descriptive_questions_id_fk" FOREIGN KEY ("descriptive_question_id") REFERENCES "public"."descriptive_questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "descriptive_attempts" ADD CONSTRAINT "descriptive_attempts_test_attempt_id_attempts_id_fk" FOREIGN KEY ("test_attempt_id") REFERENCES "public"."attempts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "descriptive_questions" ADD CONSTRAINT "descriptive_questions_exam_id_exams_id_fk" FOREIGN KEY ("exam_id") REFERENCES "public"."exams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "descriptive_questions" ADD CONSTRAINT "descriptive_questions_topic_id_topics_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."topics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "descriptive_questions" ADD CONSTRAINT "descriptive_questions_pyq_paper_id_pyq_papers_id_fk" FOREIGN KEY ("pyq_paper_id") REFERENCES "public"."pyq_papers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pyq_papers" ADD CONSTRAINT "pyq_papers_exam_id_exams_id_fk" FOREIGN KEY ("exam_id") REFERENCES "public"."exams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pyq_papers" ADD CONSTRAINT "pyq_papers_bundle_id_bundles_id_fk" FOREIGN KEY ("bundle_id") REFERENCES "public"."bundles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_reports" ADD CONSTRAINT "question_reports_question_id_questions_id_fk" FOREIGN KEY ("question_id") REFERENCES "public"."questions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_reports" ADD CONSTRAINT "question_reports_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_reports" ADD CONSTRAINT "question_reports_attempt_id_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."attempts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "writing_guides" ADD CONSTRAINT "writing_guides_topic_id_topics_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."topics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "descriptive_attempts_user_idx" ON "descriptive_attempts" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "descriptive_attempts_one_per_paper_question" ON "descriptive_attempts" USING btree ("test_attempt_id","descriptive_question_id") WHERE "descriptive_attempts"."test_attempt_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "descriptive_attempts_one_draft" ON "descriptive_attempts" USING btree ("user_id","descriptive_question_id") WHERE "descriptive_attempts"."submitted_at" is null and "descriptive_attempts"."test_attempt_id" is null;--> statement-breakpoint
CREATE INDEX "descriptive_questions_topic_idx" ON "descriptive_questions" USING btree ("topic_id","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "descriptive_questions_pyq_no_unique" ON "descriptive_questions" USING btree ("pyq_paper_id","pyq_question_no") WHERE "descriptive_questions"."pyq_paper_id" is not null and "descriptive_questions"."pyq_question_no" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "pyq_papers_exam_year_type_unique" ON "pyq_papers" USING btree ("exam_id","year","paper_type");--> statement-breakpoint
CREATE INDEX "question_reports_status_idx" ON "question_reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "writing_guides_topic_idx" ON "writing_guides" USING btree ("topic_id","sort_order");--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "questions" ADD CONSTRAINT "questions_pyq_paper_id_pyq_papers_id_fk" FOREIGN KEY ("pyq_paper_id") REFERENCES "public"."pyq_papers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tests" ADD CONSTRAINT "tests_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tests" ADD CONSTRAINT "tests_topic_id_topics_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."topics"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tests" ADD CONSTRAINT "tests_pyq_paper_id_pyq_papers_id_fk" FOREIGN KEY ("pyq_paper_id") REFERENCES "public"."pyq_papers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tests" ADD CONSTRAINT "tests_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "questions_subject_idx" ON "questions" USING btree ("subject_id");--> statement-breakpoint
CREATE INDEX "questions_important_idx" ON "questions" USING btree ("topic_id") WHERE "questions"."is_important";--> statement-breakpoint
CREATE UNIQUE INDEX "questions_pyq_no_unique" ON "questions" USING btree ("pyq_paper_id","pyq_question_no") WHERE "questions"."pyq_paper_id" is not null and "questions"."pyq_question_no" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "subjects_exam_slug_unique" ON "subjects" USING btree ("exam_id","slug");--> statement-breakpoint
CREATE INDEX "tests_kind_idx" ON "tests" USING btree ("kind","is_published");--> statement-breakpoint
CREATE INDEX "tests_owner_idx" ON "tests" USING btree ("owner_id") WHERE "tests"."owner_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "tests_one_per_pyq_paper" ON "tests" USING btree ("pyq_paper_id") WHERE "tests"."pyq_paper_id" is not null;--> statement-breakpoint
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_marks_check" CHECK ("subjects"."marks" is null or "subjects"."marks" between 0 and 1000);