import Link from "next/link";
import { and, count, desc, eq } from "drizzle-orm";
import { Check, RotateCcw, X } from "lucide-react";
import { z } from "zod";
import { InlineAction } from "@/components/admin/form";
import { PageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badge";
import { getDb, schema as s } from "@/db";
import { setReportStatus } from "@/lib/actions/admin/reports";
import { REPORT_REASONS } from "@/lib/test-modes";
import { cn } from "@/lib/utils";

export const metadata = { title: "Question reports" };

const STATUSES = ["open", "resolved", "dismissed"] as const;
const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const status = z.enum(STATUSES).catch("open").parse((await searchParams).status);
  const db = getDb();
  const [rows, counts] = await Promise.all([
    db
      .select({
        id: s.questionReports.id,
        reason: s.questionReports.reason,
        message: s.questionReports.message,
        createdAt: s.questionReports.createdAt,
        questionId: s.questions.id,
        text: s.questions.questionText,
        topic: s.topics.title,
        reporter: s.profiles.fullName,
      })
      .from(s.questionReports)
      .innerJoin(s.questions, eq(s.questions.id, s.questionReports.questionId))
      .innerJoin(s.topics, eq(s.topics.id, s.questions.topicId))
      .leftJoin(s.profiles, eq(s.profiles.id, s.questionReports.userId))
      .where(and(eq(s.questionReports.status, status)))
      .orderBy(desc(s.questionReports.createdAt))
      .limit(200),
    db.select({ status: s.questionReports.status, n: count() }).from(s.questionReports).groupBy(s.questionReports.status),
  ]);
  const n = (st: string) => Number(counts.find((c) => c.status === st)?.n ?? 0);

  return (
    <>
      <PageHeader title="Question reports" description="Problems students reported from tests and results." />
      <nav aria-label="Status" className="mb-4 flex gap-1">
        {STATUSES.map((st) => (
          <Link
            key={st}
            href={st === "open" ? "/admin/reports" : `/admin/reports?status=${st}`}
            aria-current={status === st ? "page" : undefined}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium capitalize",
              status === st ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted",
            )}
          >
            {st} <span className="tabular-nums opacity-80">{n(st)}</span>
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">Nothing here.</div>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-start sm:gap-4 sm:px-4">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <Badge variant="warning">{REPORT_REASONS[r.reason as keyof typeof REPORT_REASONS] ?? r.reason}</Badge>
                  <span className="text-muted-foreground">
                    {r.reporter || "A student"} · {dateFmt.format(r.createdAt)} · {r.topic}
                  </span>
                </p>
                {r.message && <p className="mt-1.5 text-[0.9375rem]">“{r.message}”</p>}
                <Link href={`/admin/questions/${r.questionId}`} className="mt-1.5 line-clamp-2 block text-sm text-muted-foreground hover:text-primary">
                  {r.text}
                </Link>
              </div>
              <div className="flex shrink-0 gap-1">
                {status === "open" ? (
                  <>
                    <InlineAction action={setReportStatus} fields={{ id: r.id, status: "resolved" }} variant="soft">
                      <Check /> Fixed
                    </InlineAction>
                    <InlineAction action={setReportStatus} fields={{ id: r.id, status: "dismissed" }}>
                      <X /> Dismiss
                    </InlineAction>
                  </>
                ) : (
                  <InlineAction action={setReportStatus} fields={{ id: r.id, status: "open" }}>
                    <RotateCcw /> Reopen
                  </InlineAction>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
