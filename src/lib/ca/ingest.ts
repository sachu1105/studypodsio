import "server-only";

import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema as s } from "@/db";
import { isAiEnabled } from "@/lib/ai";
import { siteConfig } from "@/lib/site";
import { todayIST } from "@/lib/ca/constants";
import { cleanTriage, isLlmConfigured, triageItem } from "@/lib/ca/llm";
import { fetchFeed } from "@/lib/ca/rss";

/**
 * Daily current-affairs ingestion. Fetching RSS is free and always runs. The AI step runs only when
 * AI_ENABLED=true; otherwise new entries wait in the admin Inbox, where an admin writes the story.
 * Safe to re-run at any time:
 * - feed entries are de-duplicated by guid (unique index), so re-fetching adds nothing new;
 * - pending items are claimed with FOR UPDATE SKIP LOCKED, so overlapping runs never process the same item;
 * - each item gets at most MAX_ATTEMPTS tries; ca_items.raw_item_id is unique, so an item can't be saved twice;
 * - everything the AI produces is a draft. Nothing is published here.
 */

const MAX_ATTEMPTS = 3;
const MAX_AGE_DAYS = 14;
const CONCURRENCY = 4;

export type IngestStats = {
  sources: number;
  fetched: number;
  newItems: number;
  triaged: number;
  relevant: number;
  skipped: number;
  drafts: number;
  questions: number;
  tooOld: number;
  failed: number;
  /** disabled: AI_ENABLED is off (the normal, free mode). not_configured: on, but no API key. */
  llm: "ok" | "disabled" | "not_configured" | "halted";
};

type Claimed = {
  id: string;
  title: string;
  link: string | null;
  published_at: Date | null;
  raw_summary: string;
  source_name: string;
};

export async function runDailyIngest(opts: { maxItems?: number; timeBudgetMs?: number } = {}) {
  const db = getDb();
  const started = Date.now();
  const maxItems = opts.maxItems ?? (Number(process.env.CA_MAX_ITEMS_PER_RUN) || 40);
  const timeBudgetMs = opts.timeBudgetMs ?? 240_000;
  const errors: string[] = [];
  const stats: IngestStats = {
    sources: 0,
    fetched: 0,
    newItems: 0,
    triaged: 0,
    relevant: 0,
    skipped: 0,
    drafts: 0,
    questions: 0,
    tooOld: 0,
    failed: 0,
    llm: "ok",
  };

  const [run] = await db.insert(s.caJobRuns).values({ job: "daily" }).returning({ id: s.caJobRuns.id });

  try {
    // 1. Fetch every active RSS source.
    const sources = await db
      .select({ id: s.caSources.id, name: s.caSources.name, url: s.caSources.url })
      .from(s.caSources)
      .where(and(eq(s.caSources.isActive, true), eq(s.caSources.type, "rss")));
    stats.sources = sources.length;

    for (const source of sources) {
      if (!source.url) continue;
      try {
        const entries = await fetchFeed(source.url);
        stats.fetched += entries.length;
        if (entries.length) {
          const inserted = await db
            .insert(s.caRawItems)
            .values(
              entries.map((e) => ({
                sourceId: source.id,
                guid: e.guid.slice(0, 1000),
                title: e.title.slice(0, 500),
                link: e.link,
                publishedAt: e.publishedAt,
                rawSummary: e.summary,
              })),
            )
            .onConflictDoNothing({ target: s.caRawItems.guid })
            .returning({ id: s.caRawItems.id });
          stats.newItems += inserted.length;
        }
        await db
          .update(s.caSources)
          .set({ lastFetchedAt: new Date(), lastError: null })
          .where(eq(s.caSources.id, source.id));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        errors.push(`${source.name}: ${message}`);
        await db
          .update(s.caSources)
          .set({ lastFetchedAt: new Date(), lastError: message.slice(0, 500) })
          .where(eq(s.caSources.id, source.id));
      }
    }

    // 2. Old entries (e.g. a newly added feed's backlog) are closed without spending an AI call.
    const tooOld = await db
      .update(s.caRawItems)
      .set({ processedAt: new Date(), aiRelevant: false, aiReason: `Older than ${MAX_AGE_DAYS} days when fetched.` })
      .where(
        and(
          sql`${s.caRawItems.processedAt} is null`,
          sql`${s.caRawItems.publishedAt} < now() - make_interval(days => ${MAX_AGE_DAYS})`,
        ),
      )
      .returning({ id: s.caRawItems.id });
    stats.tooOld = tooOld.length;

    if (!isAiEnabled()) {
      stats.llm = "disabled";
      return finish();
    }
    if (!isLlmConfigured()) {
      stats.llm = "not_configured";
      return finish();
    }

    // 3. Claim a batch of pending items (attempts + 1 up front, so a crash still counts as a try).
    const claimed = (await db.execute(sql`
      with batch as (
        select r.id from public.ca_raw_items r
        where r.processed_at is null and r.attempts < ${MAX_ATTEMPTS}
        order by r.published_at desc nulls last
        limit ${maxItems}
        for update skip locked
      )
      update public.ca_raw_items r set attempts = r.attempts + 1
      from batch, public.ca_sources src
      where r.id = batch.id and src.id = r.source_id
      returning r.id, r.title, r.link, r.published_at, r.raw_summary, src.name as source_name
    `)) as unknown as Claimed[];

    // 4. Triage with limited concurrency, within the time budget.
    const queue = [...claimed];
    let halted = false;
    const unprocessed = new Set(claimed.map((c) => c.id));

    async function worker() {
      while (queue.length && !halted && Date.now() - started < timeBudgetMs) {
        const item = queue.shift()!;
        await processOne(item);
        unprocessed.delete(item.id);
      }
    }

    async function processOne(item: Claimed) {
      const publishedAt = item.published_at ? new Date(item.published_at) : null;
      const outcome = await triageItem({
        sourceName: item.source_name,
        title: item.title,
        link: item.link,
        publishedAt,
        description: item.raw_summary,
      });

      if (outcome.kind === "halt") {
        halted = true;
        stats.llm = "halted";
        errors.push(outcome.error);
        return;
      }
      if (outcome.kind === "error") {
        stats.failed++;
        errors.push(`"${item.title.slice(0, 60)}": ${outcome.error}`);
        await db.update(s.caRawItems).set({ lastError: outcome.error.slice(0, 500) }).where(eq(s.caRawItems.id, item.id));
        return;
      }

      stats.triaged++;
      if (outcome.kind === "declined" || !outcome.result.relevant) {
        stats.skipped++;
        await db
          .update(s.caRawItems)
          .set({
            processedAt: new Date(),
            aiRelevant: false,
            aiReason: (outcome.kind === "declined" ? `Declined: ${outcome.reason}` : outcome.result.reason).slice(0, 500),
            lastError: null,
          })
          .where(eq(s.caRawItems.id, item.id));
        return;
      }

      stats.relevant++;
      const fallbackDate = publishedAt ? todayIST(publishedAt) : todayIST();
      const clean = cleanTriage(outcome.result, fallbackDate);
      await db.transaction(async (tx) => {
        const [created] = await tx
          .insert(s.caItems)
          .values({
            rawItemId: item.id,
            title: clean.title,
            summaryMd: clean.summary,
            category: clean.category,
            examTags: [siteConfig.defaultExamSlug],
            eventDate: clean.eventDate,
            sourceName: item.source_name,
            sourceUrl: item.link,
            status: "draft",
            createdBy: "ai",
          })
          .onConflictDoNothing({ target: s.caItems.rawItemId })
          .returning({ id: s.caItems.id });

        if (created) {
          stats.drafts++;
          if (clean.mcqs.length) {
            await tx.insert(s.caQuestions).values(
              clean.mcqs.map((m) => ({
                caItemId: created.id,
                questionText: m.question,
                optionA: m.option_a,
                optionB: m.option_b,
                optionC: m.option_c,
                optionD: m.option_d,
                correctOption: m.correct,
                explanation: m.explanation,
                status: "draft" as const,
              })),
            );
            stats.questions += clean.mcqs.length;
          }
        }
        await tx
          .update(s.caRawItems)
          .set({ processedAt: new Date(), aiRelevant: true, aiReason: outcome.result.reason.slice(0, 500), lastError: null })
          .where(eq(s.caRawItems.id, item.id));
      });
    }

    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, claimed.length) }, worker));

    // Items we claimed but never got to (halted or out of time) get their attempt back.
    if (unprocessed.size) {
      await db
        .update(s.caRawItems)
        .set({ attempts: sql`greatest(${s.caRawItems.attempts} - 1, 0)` })
        .where(inArray(s.caRawItems.id, [...unprocessed]));
    }

    return finish();
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
    return finish();
  }

  async function finish() {
    const ok = errors.length === 0;
    await db
      .update(s.caJobRuns)
      .set({ finishedAt: new Date(), ok, stats, errors: errors.slice(0, 50) })
      .where(eq(s.caJobRuns.id, run.id));
    if (!ok) console.error("[current-affairs] daily ingest finished with errors", errors);
    return { ok, stats, errors };
  }
}
