/**
 * Copy the site's CONTENT from your local database to a freshly migrated live database:
 * syllabus, notes, questions, previous papers, writing guides, bundles, settings and current affairs.
 * Never copies people: users, attempts, answers, progress, purchases and bookmarks stay behind.
 *
 *   1. Put the live values in .env.target (git-ignored):
 *        TARGET_DATABASE_URL=postgresql://…:5432/postgres     (Session pooler or direct, not 6543)
 *        TARGET_SUPABASE_URL=https://xxxx.supabase.co         (only needed if you have PDFs)
 *        TARGET_SUPABASE_SECRET_KEY=sb_secret_…               (only needed if you have PDFs)
 *   2. Migrate the live database first:  DATABASE_URL_DIRECT="<TARGET_DATABASE_URL>" pnpm db:migrate
 *   3. Check, then copy:                 pnpm db:copy-content --dry-run
 *                                        pnpm db:copy-content
 *
 * The copy runs in one transaction: it all goes in or nothing does. It refuses to run when the live
 * database already has an exam, so it can't duplicate or overwrite anything. Payments are set to Off
 * on the live site; turn them on in Admin → Payments when you're ready.
 */
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";

config({ path: ".env.target" });
config({ path: ".env.local" });

const dryRun = process.argv.includes("--dry-run");
const sourceUrl = process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL;
const targetUrl = process.env.TARGET_DATABASE_URL;

function fail(message: string): never {
  console.error(`\n✗ ${message}\n`);
  process.exit(1);
}

if (!sourceUrl) fail("No local DATABASE_URL in .env.local.");
if (!targetUrl) fail("Set TARGET_DATABASE_URL in .env.target (see the top of scripts/copy-content.ts).");
if (sourceUrl === targetUrl) fail("TARGET_DATABASE_URL is the same as your local database.");
if (/:6543\//.test(targetUrl)) fail("Use the Session pooler (port 5432) for TARGET_DATABASE_URL, not the transaction pooler (6543).");

/** Tables in the order foreign keys need, with the rows to take. `fix` adjusts rows on the way in. */
const PLAN: { table: string; where?: string; order?: string; fix?: string }[] = [
  { table: "exams" },
  { table: "subjects" },
  // Parent topics before their subtopics.
  { table: "topics", order: "parent_id nulls first" },
  { table: "bundles" },
  { table: "pyq_papers" },
  { table: "questions" },
  { table: "descriptive_questions" },
  { table: "writing_guides" },
  { table: "topic_files" },
  // Only the previous-paper tests: mock tests and students' own tests are no longer used.
  { table: "tests", where: "pyq_paper_id is not null and owner_id is null" },
  {
    table: "test_questions",
    where: "test_id in (select id from tests where pyq_paper_id is not null and owner_id is null)",
  },
  { table: "ca_sources" },
  // Raw feed items are working data for the importer; the stories don't need them.
  { table: "ca_items", fix: "raw_item_id = null" },
  { table: "ca_questions" },
  { table: "ca_weekly_digests", fix: "test_id = null" },
  { table: "ca_year_editions" },
  { table: "bundle_items" },
  { table: "site_settings", fix: "payment_mode = 'off'" },
];

/** Files in storage that rows point to: topic PDFs and scanned papers. */
const STORAGE_PATHS = `
  select storage_path as path from public.topic_files
  union select source_pdf_path from public.pyq_papers where source_pdf_path is not null`;
const BUCKET = "topic-files";

const source = postgres(sourceUrl, { max: 1, prepare: false, onnotice: () => {} });
const target = postgres(targetUrl, { max: 1, prepare: false, onnotice: () => {} });

async function migrationCount(db: postgres.Sql) {
  try {
    const [{ n }] = await db<{ n: number }[]>`select count(*)::int as n from drizzle.__drizzle_migrations`;
    return n;
  } catch {
    return 0;
  }
}

async function columns(db: postgres.Sql | postgres.TransactionSql, table: string) {
  const rows = await db<{ column_name: string }[]>`
    select column_name from information_schema.columns
    where table_schema = 'public' and table_name = ${table} and is_generated = 'NEVER'
    order by ordinal_position`;
  return rows.map((r) => r.column_name);
}

async function main() {
  const host = new URL(targetUrl!).host;
  console.log(`Copying content from your local database to ${host}${dryRun ? " (dry run: nothing is saved)" : ""}\n`);

  // Both sides must be on the same schema version, or columns won't line up.
  const [local, live] = await Promise.all([migrationCount(source), migrationCount(target)]);
  if (live === 0) fail("The live database has no tables yet. Run the migrations first (see the top of this file).");
  if (local !== live) fail(`Schema versions differ: local has ${local} migrations, live has ${live}. Run pnpm db:migrate on both.`);

  const [{ n: liveExams }] = await target<{ n: number }[]>`select count(*)::int as n from public.exams`;
  if (liveExams > 0) fail("The live database already has content (an exam). This script only fills an empty database.");

  const files = (await source.unsafe<{ path: string }[]>(STORAGE_PATHS)).map((r) => r.path);

  const counts: [string, number][] = [];
  try {
    await target.begin(async (tx) => {
      for (const step of PLAN) {
        const where = step.where ? ` where ${step.where}` : "";
        const order = step.order ? ` order by ${step.order}` : "";
        const rows = await source.unsafe<{ row: Record<string, unknown> }[]>(
          `select to_jsonb(t) as row from public.${step.table} t${where}${order}`,
        );
        counts.push([step.table, rows.length]);
        if (!rows.length) continue;

        const cols = await columns(tx, step.table);
        const list = cols.map((c) => `"${c}"`).join(", ");
        // In chunks, and typed by Postgres itself (jsonb_populate_recordset), so dates, enums, arrays and
        // json columns arrive exactly as they were.
        for (let i = 0; i < rows.length; i += 500) {
          const chunk = rows.slice(i, i + 500).map((r) => r.row);
          if (step.table === "site_settings") {
            await tx.unsafe(`delete from public.site_settings`);
          }
          await tx.unsafe(
            `insert into public.${step.table} (${list})
             select ${list} from jsonb_populate_recordset(null::public.${step.table}, $1::text::jsonb)`,
            [JSON.stringify(chunk)],
          );
        }
        if (step.fix) await tx.unsafe(`update public.${step.table} set ${step.fix}`);
      }
      if (dryRun) throw new DryRun();
    });
  } catch (e) {
    if (!(e instanceof DryRun)) throw e;
  }

  for (const [table, n] of counts) console.log(`  ${table.padEnd(24)} ${n}`);

  if (files.length) {
    const url = process.env.TARGET_SUPABASE_URL;
    const key = process.env.TARGET_SUPABASE_SECRET_KEY;
    const localUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const localKey = process.env.SUPABASE_SECRET_KEY;
    if (!url || !key || !localUrl || !localKey) {
      console.warn(
        `\n! ${files.length} PDF file(s) were not copied: set TARGET_SUPABASE_URL and TARGET_SUPABASE_SECRET_KEY in .env.target and run again on an empty database.`,
      );
    } else if (!dryRun) {
      const from = createClient(localUrl, localKey, { auth: { persistSession: false } }).storage.from(BUCKET);
      const to = createClient(url, key, { auth: { persistSession: false } }).storage.from(BUCKET);
      let copied = 0;
      for (const path of files) {
        const { data, error } = await from.download(path);
        if (error || !data) {
          console.warn(`  ! missing locally: ${path}`);
          continue;
        }
        const up = await to.upload(path, data, { contentType: "application/pdf", upsert: true });
        if (up.error) console.warn(`  ! upload failed: ${path}: ${up.error.message}`);
        else copied++;
      }
      console.log(`\n  PDF files copied         ${copied} of ${files.length}`);
    } else {
      console.log(`\n  PDF files to copy        ${files.length}`);
    }
  }

  console.log(
    dryRun
      ? "\n✓ Dry run passed. Run without --dry-run to copy."
      : "\n✓ Done. Payments are Off on the live site. Open Admin → Settings and press Save to refresh the site's cache.",
  );
}

class DryRun extends Error {}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => Promise.all([source.end(), target.end()]));
