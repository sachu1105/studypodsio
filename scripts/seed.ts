/**
 * Seed the exam structure and sample content.
 *   pnpm db:seed           insert sample data (refuses if the exam already exists)
 *   pnpm db:seed --reset   delete the sample exam (and its attempts/purchases) first. Dev only!
 */
import { existsSync, rmSync } from "node:fs";
import { config } from "dotenv";
import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as s from "../src/db/schema";
import { syncPaperTest } from "../src/lib/pyq-sync";
import * as data from "./seed-data";

config({ path: ".env.local" });

const url = process.env.DATABASE_URL_DIRECT || process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set (see .env.example).");
  process.exit(1);
}

const reset = process.argv.includes("--reset");
const client = postgres(url, { prepare: false, max: 1 });
const db = drizzle(client, { schema: s });

async function main() {
  await db.transaction(async (tx) => {
    const [existing] = await tx.select({ id: s.exams.id }).from(s.exams).where(eq(s.exams.slug, data.exam.slug));

    if (existing) {
      if (!reset) {
        throw new Error(
          `Exam "${data.exam.slug}" already exists. Run "pnpm db:seed --reset" to replace it (deletes its attempts and purchases).`,
        );
      }
      const testIds = (await tx.select({ id: s.tests.id }).from(s.tests).where(eq(s.tests.examId, existing.id))).map(
        (t) => t.id,
      );
      const bundleIds = (
        await tx.select({ id: s.bundles.id }).from(s.bundles).where(eq(s.bundles.examId, existing.id))
      ).map((b) => b.id);
      if (testIds.length) await tx.delete(s.attempts).where(inArray(s.attempts.testId, testIds));
      if (bundleIds.length) await tx.delete(s.purchases).where(inArray(s.purchases.bundleId, bundleIds));
      await tx.delete(s.exams).where(eq(s.exams.id, existing.id));
      console.log("Removed existing sample exam.");
    }

    const [exam] = await tx.insert(s.exams).values(data.exam).returning();

    const topicIdBySlug = new Map<string, string>();
    const subjectIdBySlug = new Map<string, string>();
    /** Verified questions per objective subject, per topic (for building mocks). */
    const questionIdsBySubject = new Map<string, string[][]>();

    for (const [si, subject] of data.subjects.entries()) {
      const [subjectRow] = await tx
        .insert(s.subjects)
        .values({
          examId: exam.id,
          name: subject.name,
          slug: subject.slug,
          kind: subject.kind,
          marks: subject.marks,
          sortOrder: si,
        })
        .returning();
      subjectIdBySlug.set(subject.slug, subjectRow.id);
      const perTopic: string[][] = [];

      for (const [ti, topic] of subject.topics.entries()) {
        const [topicRow] = await tx
          .insert(s.topics)
          .values({
            subjectId: subjectRow.id,
            title: topic.title,
            slug: topic.slug,
            contentMd: topic.content,
            weightageNote: topic.weightageNote ?? "",
            isStaticGk: topic.isStaticGk ?? true,
            sortOrder: ti,
            isPublished: true,
          })
          .returning();
        topicIdBySlug.set(topic.slug, topicRow.id);

        if (topic.questions.length) {
          const rows = await tx
            .insert(s.questions)
            .values(
              topic.questions.map((q) => ({
                topicId: topicRow.id,
                questionText: q.q,
                optionA: q.a,
                optionB: q.b,
                optionC: q.c,
                optionD: q.d,
                correctOption: q.correct,
                explanationMd: q.explanation,
                difficulty: q.difficulty ?? null,
                isImportant: q.important ?? false,
                source: "manual" as const,
                isVerified: true,
                isPublished: true,
              })),
            )
            .returning({ id: s.questions.id });
          perTopic.push(rows.map((r) => r.id));
        }
      }
      if (subject.kind === "objective") questionIdsBySubject.set(subject.slug, perTopic);
    }

    await tx.insert(s.questions).values(
      data.unverifiedAiQuestions.map((q) => ({
        topicId: topicIdBySlug.get(data.unverifiedAiTopicSlugs[q.topicSlug] ?? q.topicSlug)!,
        questionText: q.q,
        optionA: q.a,
        optionB: q.b,
        optionC: q.c,
        optionD: q.d,
        correctOption: q.correct,
        explanationMd: q.explanation,
        source: "ai" as const,
        isVerified: false,
        isPublished: false,
      })),
    );

    const verifiedCount = [...questionIdsBySubject.values()].flat(2).length;

    // The sample paid bundle: it holds the 2024 descriptive paper (bundles only hold previous papers).
    const [bundle] = await tx
      .insert(s.bundles)
      .values({
        examId: exam.id,
        title: data.sampleBundle.title,
        description: data.sampleBundle.description,
        priceInr: data.sampleBundle.priceInr,
      })
      .returning();

    // ── Sample previous-year papers (placeholders) ────────────────────────────
    const pyq = data.samplePyqPaper;
    const [paper] = await tx
      .insert(s.pyqPapers)
      .values({
        examId: exam.id,
        year: pyq.year,
        paperType: pyq.paperType,
        title: pyq.title,
        durationMinutes: pyq.durationMinutes,
        marksPerQuestion: pyq.marksPerQuestion,
        negativeMark: pyq.negativeMark,
        totalMarks: pyq.questions.length * pyq.marksPerQuestion,
        sourceNote: pyq.sourceNote,
        access: "free",
        isPublished: true,
      })
      .returning();
    await tx.insert(s.questions).values(
      pyq.questions.map((q) => ({
        topicId: topicIdBySlug.get(q.topic)!,
        questionText: q.q,
        optionA: q.a,
        optionB: q.b,
        optionC: q.c,
        optionD: q.d,
        correctOption: q.correct,
        explanationMd: q.explanation,
        source: "pyq" as const,
        pyqYear: pyq.year,
        pyqPaperId: paper.id,
        pyqQuestionNo: q.no,
        isOutdated: "outdated" in q ? Boolean(q.outdated) : false,
        isVerified: true,
        isPublished: true,
      })),
    );
    await syncPaperTest(tx, paper.id);

    const dp = data.sampleDescriptivePaper;
    const [dPaper] = await tx
      .insert(s.pyqPapers)
      .values({
        examId: exam.id,
        year: dp.year,
        paperType: dp.paperType,
        title: dp.title,
        durationMinutes: dp.durationMinutes,
        totalMarks: dp.questions.reduce((n, q) => n + q.marks, 0),
        sourceNote: dp.sourceNote,
        access: "bundle",
        bundleId: bundle.id,
        isPublished: true,
      })
      .returning();
    await tx.insert(s.descriptiveQuestions).values(
      dp.questions.map((q) => ({
        examId: exam.id,
        topicId: topicIdBySlug.get(q.writingType)!,
        pyqPaperId: dPaper.id,
        pyqQuestionNo: q.no,
        promptMd: q.prompt,
        passageMd: q.passage,
        wordLimit: q.wordLimit,
        marks: q.marks,
        suggestedMinutes: q.suggestedMinutes,
        modelAnswerMd: q.modelAnswer,
        rubric: q.rubric,
        isImportant: true,
        isPublished: true,
        sortOrder: q.no,
      })),
    );
    await syncPaperTest(tx, dPaper.id);

    await tx.insert(s.writingGuides).values(
      data.writingGuides.map((g, i) => ({
        topicId: topicIdBySlug.get(g.writingType)!,
        title: g.title,
        contentMd: g.content,
        sortOrder: i,
        isPublished: true,
      })),
    );

    await tx
      .insert(s.siteSettings)
      .values({ id: 1, ...data.siteSettings })
      .onConflictDoUpdate({ target: s.siteSettings.id, set: data.siteSettings });

    const topicCount = data.subjects.reduce((n, sub) => n + sub.topics.length, 0);
    console.log(
      `Seeded "${exam.name}": ${data.subjects.length} sections, ${topicCount} topics, ${verifiedCount} verified questions ` +
        `(+${data.unverifiedAiQuestions.length} unverified AI), 1 sample objective paper (${pyq.questions.length} Q), ` +
        `1 sample descriptive paper (${dp.questions.length} Q, in the paid bundle), ` +
        `${data.writingGuides.length} writing guides.`,
    );
  });
}

main()
  .then(() => {
    // Cached content (unstable_cache) from a previous seed would point at deleted rows.
    // Locally it lives in .next/cache; on Vercel use Admin → "Refresh site content".
    for (const dir of [".next/cache/fetch-cache", ".next-e2e/cache/fetch-cache"]) {
      if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
    }
    console.log("Cleared the local Next.js data cache. Restart `pnpm dev`/`pnpm start` if it is running.");
  })
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => client.end());
