/**
 * Add the curated 2026 current affairs (scripts/seed-current-affairs-data.ts) with their MCQs.
 *   pnpm db:seed-ca           publish them (shown on /current-affairs and in Admin → Current affairs)
 *   pnpm db:seed-ca --draft   add them to the admin review queue instead
 * Safe to re-run: items whose source link or title already exists are skipped.
 */
import { existsSync, rmSync } from "node:fs";
import { config } from "dotenv";
import { inArray, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as s from "../src/db/schema";
import { siteConfig } from "../src/lib/site";
import { caSeedItems } from "./seed-current-affairs-data";

config({ path: ".env.local" });

const url = process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set (see .env.example).");
  process.exit(1);
}

const asDraft = process.argv.includes("--draft");
const client = postgres(url, { prepare: false, max: 1 });
const db = drizzle(client, { schema: s });

async function main() {
  const existing = await db
    .select({ title: s.caItems.title, sourceUrl: s.caItems.sourceUrl })
    .from(s.caItems)
    .where(
      or(
        inArray(s.caItems.sourceUrl, caSeedItems.map((i) => i.sourceUrl)),
        inArray(s.caItems.title, caSeedItems.map((i) => i.title)),
      ),
    );
  const seen = new Set(existing.flatMap((e) => [e.title, e.sourceUrl]));
  const todo = caSeedItems.filter((i) => !seen.has(i.title) && !seen.has(i.sourceUrl));

  if (!todo.length) {
    console.log(`All ${caSeedItems.length} current-affairs items are already in the database.`);
    return;
  }

  const status = asDraft ? ("draft" as const) : ("published" as const);
  let mcqCount = 0;

  await db.transaction(async (tx) => {
    for (const { mcqs, ...item } of todo) {
      const [row] = await tx
        .insert(s.caItems)
        .values({
          ...item,
          examTags: [siteConfig.defaultExamSlug],
          createdBy: "admin",
          status,
          publishedAt: asDraft ? null : new Date(),
        })
        .returning({ id: s.caItems.id });

      if (mcqs.length) {
        await tx.insert(s.caQuestions).values(
          mcqs.map((m) => ({
            caItemId: row.id,
            questionText: m.q,
            optionA: m.a,
            optionB: m.b,
            optionC: m.c,
            optionD: m.d,
            correctOption: m.correct,
            explanation: m.explanation,
            status,
          })),
        );
        mcqCount += mcqs.length;
      }
    }
  });

  const skipped = caSeedItems.length - todo.length;
  console.log(
    `Added ${todo.length} current-affairs items (${status}) with ${mcqCount} MCQs.${skipped ? ` Skipped ${skipped} already present.` : ""}`,
  );
}

main()
  .then(() => {
    // Feed pages are cached (unstable_cache). Locally that lives in .next/cache;
    // on Vercel use Admin → "Refresh site content".
    if (existsSync(".next/cache/fetch-cache")) {
      rmSync(".next/cache/fetch-cache", { recursive: true, force: true });
      console.log("Cleared the local Next.js data cache. Restart `pnpm dev`/`pnpm start` if it is running.");
    }
  })
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    if (err instanceof Error && err.cause) console.error("Cause:", err.cause instanceof Error ? err.cause.message : err.cause);
    process.exitCode = 1;
  })
  .finally(() => client.end());
