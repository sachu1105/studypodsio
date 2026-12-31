ALTER TABLE "topics" ADD COLUMN "links" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint

-- The first link, asked for with this feature. Editable in Admin → Syllabus → the topic.
UPDATE "topics" SET "links" = '[{"label":"Read the Articles","href":"/constitution"}]'::jsonb WHERE "slug" = 'indian-constitution-polity';
