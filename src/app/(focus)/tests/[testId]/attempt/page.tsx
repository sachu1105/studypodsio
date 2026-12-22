import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { MarkdownContent } from "@/components/content/markdown";
import { TestRunner } from "@/components/test/test-runner";
import { requireUser } from "@/lib/auth";
import { finaliseExpiredAttempts, getOpenAttempt, revealedExplanations } from "@/lib/tests";

export const metadata: Metadata = { title: "Test in progress", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AttemptPage({ params }: { params: Promise<{ testId: string }> }) {
  const { testId } = await params;
  if (!z.uuid().safeParse(testId).success) notFound();
  const user = await requireUser(`/tests/${testId}`);

  // If time ran out while away, score it now and show the result.
  await finaliseExpiredAttempts(user.id);
  const data = await getOpenAttempt(user.id, testId);
  if (!data) redirect(`/tests/${testId}`);

  // Practice mode: explanations of questions already checked (after a reload), rendered on the server.
  const explanations =
    data.mode === "practice" && Object.keys(data.revealed).length
      ? Object.fromEntries(
          (await revealedExplanations(data.attemptId)).map((r) => [
            r.id,
            r.md.trim() ? <MarkdownContent key={r.id}>{r.md}</MarkdownContent> : null,
          ]),
        )
      : {};

  return <TestRunner data={data} initialExplanations={explanations} />;
}
