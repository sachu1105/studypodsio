import Link from "next/link";
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronRight,
  Circle,
  ExternalLink,
  FileJson,
  FileText,
  MessageSquareText,
  PenLine,
  Pencil,
  Plus,
} from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { InlineMd } from "@/components/content/inline-md";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { descriptiveSubjects, guidesOfType, questionsOfType, writingTypeRows } from "@/lib/admin/descriptive";
import { cn, fmtNum } from "@/lib/utils";
import { examHref } from "@/lib/site";

export const metadata = { title: "Descriptive test" };

const FILTERS = [
  { key: "all", label: "All" },
  { key: "attention", label: "Needs work" },
  { key: "hidden", label: "Hidden" },
  { key: "pyq", label: "Past papers" },
] as const;
type FilterKey = (typeof FILTERS)[number]["key"];

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });

type WritingType = Awaited<ReturnType<typeof writingTypeRows>>[number];

/** Ready = students can see it and it has something to read and something to write. */
function typeStatus(t: WritingType): { tone: "ready" | "partial" | "hidden"; label: string } {
  if (!t.isPublished) return { tone: "hidden", label: "Hidden from students" };
  if (t.guides === 0 || t.questions === 0) return { tone: "partial", label: t.guides === 0 ? "No guide yet" : "No questions yet" };
  return { tone: "ready", label: "Live" };
}

export default async function AdminDescriptivePage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; show?: string }>;
}) {
  const { type: typeParam, show } = await searchParams;
  const [types, subjects] = await Promise.all([writingTypeRows(), descriptiveSubjects()]);
  const current = types.find((t) => t.slug === typeParam) ?? types[0];
  const [guides, questions] = current
    ? await Promise.all([guidesOfType(current.id), questionsOfType(current.id)])
    : [[], []];

  const needsWork = (q: (typeof questions)[number]) => !q.hasModel || q.rubricPoints === 0;
  const counts: Record<FilterKey, number> = {
    all: questions.length,
    attention: questions.filter(needsWork).length,
    hidden: questions.filter((q) => !q.isPublished).length,
    pyq: questions.filter((q) => q.paperYear).length,
  };
  const filter: FilterKey = FILTERS.some((f) => f.key === show) ? (show as FilterKey) : "all";
  const visible = questions.filter((q) =>
    filter === "attention" ? needsWork(q) : filter === "hidden" ? !q.isPublished : filter === "pyq" ? !!q.paperYear : true,
  );

  const liveGuides = guides.filter((g) => g.isPublished).length;
  const liveQuestions = questions.filter((q) => q.isPublished).length;
  const totalAnswers = questions.reduce((n, q) => n + q.answers, 0);

  const newQuestionHref = current ? `/admin/descriptive/questions/new?type=${current.id}` : "";
  const newGuideHref = current ? `/admin/descriptive/guides/new?type=${current.id}` : "";
  const typeHref = (slug: string, s?: FilterKey) =>
    `/admin/descriptive?type=${slug}${s && s !== "all" ? `&show=${s}` : ""}`;

  const checklist = current
    ? [
        { done: liveGuides > 0, label: "Publish a writing guide", href: guides.length ? `/admin/descriptive/guides/${guides[0].id}` : newGuideHref },
        { done: liveQuestions > 0, label: "Publish at least one question", href: questions.length ? typeHref(current.slug, "hidden") : newQuestionHref },
        { done: counts.attention === 0 && questions.length > 0, label: "Give every question a model answer and marking points", href: typeHref(current.slug, "attention") },
        { done: current.isPublished, label: "Show this type to students", href: `/admin/topics/${current.id}` },
      ]
    : [];
  const checklistDone = checklist.filter((c) => c.done).length;

  return (
    <>
      <PageHeader
        title="Descriptive test"
        description="Writing types, their guides, and questions with model answers and marking points."
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/admin/import?type=descriptive">
                <FileJson /> Import JSON
              </Link>
            </Button>
            {current && (
              <Button asChild size="sm">
                <Link href={newQuestionHref}>
                  <Plus /> New {current.title.toLowerCase()} question
                </Link>
              </Button>
            )}
          </>
        }
      />

      {subjects.length === 0 ? (
        <p className="rounded-xl bg-warning-soft p-4 text-sm text-warning-soft-foreground">
          There is no descriptive section yet. Add a section of kind &quot;Descriptive&quot; to the exam in{" "}
          <Link href="/admin/exams" className="font-medium underline">
            Syllabus &amp; notes
          </Link>
          ; its topics become the writing types.
        </p>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
          {/* ── Writing types ─────────────────────────────── */}
          <nav aria-label="Writing types" className="rounded-xl border bg-card lg:sticky lg:top-6">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <h2 className="text-sm font-medium">Writing types</h2>
              <span className="text-xs tabular-nums text-muted-foreground">{types.length}</span>
            </div>
            <ul className="space-y-0.5 p-2">
              {types.map((t) => {
                const active = t.id === current?.id;
                const st = typeStatus(t);
                return (
                  <li key={t.id}>
                    <Link
                      href={typeHref(t.slug)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors",
                        active ? "bg-primary-soft text-primary-soft-foreground" : "hover:bg-muted",
                      )}
                    >
                      <span
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          st.tone === "ready" && "bg-success",
                          st.tone === "partial" && "bg-review",
                          st.tone === "hidden" && "bg-muted-foreground/40",
                        )}
                        title={st.label}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1">
                        <span className={cn("block truncate text-sm", active && "font-medium")}>{t.title}</span>
                        <span
                          className={cn(
                            "block truncate text-xs tabular-nums",
                            active ? "text-primary-soft-foreground/80" : "text-muted-foreground",
                          )}
                        >
                          {t.guides} guide{t.guides === 1 ? "" : "s"} · {t.questions} question{t.questions === 1 ? "" : "s"}
                          <span className="sr-only">. {st.label}</span>
                        </span>
                      </span>
                      <ChevronRight
                        className={cn("size-4 shrink-0 opacity-0 transition-opacity group-hover:opacity-60", active && "opacity-60")}
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="space-y-1 border-t p-2">
              {subjects.map((s) => (
                <Button key={s.id} asChild variant="ghost" size="sm" className="w-full justify-start text-muted-foreground">
                  <Link href={`/admin/topics/new?subject=${s.id}`}>
                    <Plus /> Add writing type{subjects.length > 1 ? ` (${s.examName})` : ""}
                  </Link>
                </Button>
              ))}
            </div>
            <ul className="flex flex-wrap gap-x-3 gap-y-1 border-t px-4 py-3 text-xs text-muted-foreground" aria-label="Legend">
              <li className="flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-success" aria-hidden="true" /> Live
              </li>
              <li className="flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-review" aria-hidden="true" /> Incomplete
              </li>
              <li className="flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-muted-foreground/40" aria-hidden="true" /> Hidden
              </li>
            </ul>
          </nav>

          {current ? (
            <div className="min-w-0 space-y-6">
              {/* ── Type header ─────────────────────────────── */}
              <section className="rounded-xl border bg-card">
                <div className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:gap-3 sm:p-5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-medium tracking-tight">{current.title}</h2>
                      {current.isPublished ? (
                        <Badge variant="success">Visible to students</Badge>
                      ) : (
                        <Badge variant="warning">Hidden from students</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {current.subjectName}
                      {subjects.length > 1 ? ` · ${current.examName}` : ""}
                    </p>
                  </div>
                  <div className="-ml-3 flex gap-1 sm:ml-0">
                    <Button asChild variant="ghost" size="sm">
                      <Link href={`/admin/topics/${current.id}`}>
                        <Pencil /> Edit type
                      </Link>
                    </Button>
                    <Button asChild variant="ghost" size="sm">
                      <a href={`${examHref()}/${current.slug}`} target="_blank" rel="noreferrer">
                        <ExternalLink /> Student view
                      </a>
                    </Button>
                  </div>
                </div>

                <dl className="grid grid-cols-2 border-t sm:grid-cols-4 [&>div:nth-child(-n+2)]:border-b [&>div:nth-child(odd)]:border-r sm:[&>div:nth-child(-n+2)]:border-b-0 sm:[&>div:not(:last-child)]:border-r">
                  {[
                    { label: "Guides", value: guides.length, sub: `${liveGuides} published`, icon: BookOpen },
                    { label: "Questions", value: questions.length, sub: `${liveQuestions} published`, icon: PenLine },
                    {
                      label: "Need work",
                      value: counts.attention,
                      sub: counts.attention ? "missing answer or points" : "all complete",
                      icon: AlertTriangle,
                      warn: counts.attention > 0,
                    },
                    { label: "Student answers", value: totalAnswers, sub: "submitted", icon: MessageSquareText },
                  ].map(({ label, value, sub, icon: Icon, warn }) => (
                    <div key={label} className="px-4 py-3 sm:px-5">
                      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Icon className="size-3.5" aria-hidden="true" /> {label}
                      </dt>
                      <dd className={cn("mt-0.5 text-2xl font-semibold tabular-nums", warn && "text-warning-soft-foreground")}>
                        {fmtNum(value)}
                      </dd>
                      <dd className="text-xs text-muted-foreground">{sub}</dd>
                    </div>
                  ))}
                </dl>
              </section>

              {/* ── Setup checklist (only while incomplete) ─── */}
              {checklistDone < checklist.length && (
                <section aria-labelledby="setup-heading" className="rounded-xl border bg-card p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-3">
                    <h3 id="setup-heading" className="font-medium">
                      Get {current.title.toLowerCase()} ready for students
                    </h3>
                    <span className="text-sm tabular-nums text-muted-foreground">
                      {checklistDone} of {checklist.length} done
                    </span>
                  </div>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${(checklistDone / checklist.length) * 100}%` }}
                    />
                  </div>
                  <ol className="mt-4 grid gap-2 sm:grid-cols-2">
                    {checklist.map((c) => (
                      <li key={c.label}>
                        <Link
                          href={c.href}
                          className={cn(
                            "flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm transition-colors",
                            c.done ? "text-muted-foreground" : "hover:bg-muted",
                          )}
                        >
                          {c.done ? (
                            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-success-soft text-success-soft-foreground">
                              <Check className="size-3" aria-hidden="true" />
                            </span>
                          ) : (
                            <Circle className="size-5 shrink-0 text-muted-foreground/50" aria-hidden="true" />
                          )}
                          <span className={cn("flex-1", c.done && "line-through decoration-muted-foreground/40")}>{c.label}</span>
                          <span className="sr-only">{c.done ? "(done)" : "(to do)"}</span>
                          {!c.done && <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                        </Link>
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              {/* ── Guides ──────────────────────────────────── */}
              <section aria-labelledby="guides-heading" className="rounded-xl border bg-card">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 sm:px-5">
                  <div>
                    <h3 id="guides-heading" className="font-medium">
                      Guides <span className="font-normal text-muted-foreground tabular-nums">({guides.length})</span>
                    </h3>
                    <p className="text-sm text-muted-foreground">Structure, do&apos;s and don&apos;ts, common mistakes, a sample.</p>
                  </div>
                  {guides.length > 0 && (
                    <Button asChild size="sm" variant="outline">
                      <Link href={newGuideHref}>
                        <Plus /> New guide
                      </Link>
                    </Button>
                  )}
                </div>
                {guides.length === 0 ? (
                  <EmptyState
                    icon={BookOpen}
                    title={`No ${current.title.toLowerCase()} guide yet`}
                    body="Students read the guide before they write. Explain the format, show a sample, and list the mistakes that cost marks."
                  >
                    <Button asChild size="sm">
                      <Link href={newGuideHref}>
                        <Plus /> Write the guide
                      </Link>
                    </Button>
                  </EmptyState>
                ) : (
                  <ul className="divide-y">
                    {guides.map((g) => (
                      <li key={g.id}>
                        <Link
                          href={`/admin/descriptive/guides/${g.id}`}
                          className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50 sm:px-5"
                        >
                          <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium group-hover:text-primary">{g.title}</span>
                            <span className="text-xs text-muted-foreground">Updated {dateFmt.format(g.updatedAt)}</span>
                          </span>
                          {g.isPublished ? <Badge variant="success">Live</Badge> : <Badge variant="warning">Draft</Badge>}
                          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* ── Questions ───────────────────────────────── */}
              <section aria-labelledby="questions-heading" className="rounded-xl border bg-card">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
                  <h3 id="questions-heading" className="font-medium">
                    Questions <span className="font-normal text-muted-foreground tabular-nums">({questions.length})</span>
                  </h3>
                  {questions.length > 0 && (
                    <nav aria-label="Filter questions" className="-mx-1 max-w-full overflow-x-auto px-1">
                      <div className="flex w-max gap-1 rounded-lg bg-muted p-1">
                        {FILTERS.map((f) => (
                          <Link
                            key={f.key}
                            href={typeHref(current.slug, f.key)}
                            aria-current={filter === f.key ? "true" : undefined}
                            className={cn(
                              "flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                              filter === f.key ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                            )}
                          >
                            {f.label}
                            <span
                              className={cn(
                                "tabular-nums",
                                f.key === "attention" && counts.attention > 0 ? "text-warning-soft-foreground" : "opacity-70",
                              )}
                            >
                              {counts[f.key]}
                            </span>
                          </Link>
                        ))}
                      </div>
                    </nav>
                  )}
                </div>

                {questions.length === 0 ? (
                  <EmptyState
                    icon={PenLine}
                    title={`No ${current.title.toLowerCase()} questions yet`}
                    body="Add a question with a model answer and marking points, so students can compare their writing and score themselves."
                  >
                    <Button asChild size="sm">
                      <Link href={newQuestionHref}>
                        <Plus /> Write a question
                      </Link>
                    </Button>
                    <Button asChild size="sm" variant="outline">
                      <Link href="/admin/import?type=descriptive">
                        <FileJson /> Import from JSON
                      </Link>
                    </Button>
                  </EmptyState>
                ) : visible.length === 0 ? (
                  <div className="px-4 py-10 text-center text-sm text-muted-foreground sm:px-5">
                    Nothing here.{" "}
                    <Link href={typeHref(current.slug)} className="font-medium text-primary hover:underline">
                      Show all questions
                    </Link>
                  </div>
                ) : (
                  <ol className="divide-y">
                    {visible.map((q, i) => {
                      const issues = [!q.hasModel && "No model answer", q.rubricPoints === 0 && "No marking points"].filter(
                        (x): x is string => Boolean(x),
                      );
                      return (
                        <li key={q.id}>
                          <Link
                            href={`/admin/descriptive/questions/${q.id}`}
                            className="group flex gap-3 px-4 py-3.5 sm:gap-4 transition-colors hover:bg-muted/50 sm:px-5"
                          >
                            <span className="mt-0.5 w-6 shrink-0 text-right text-sm tabular-nums text-muted-foreground">{i + 1}</span>
                            <span className="min-w-0 flex-1">
                              <span className="line-clamp-2 text-sm group-hover:text-primary">
                                <InlineMd text={q.promptMd.split("\n")[0]} />
                              </span>
                              <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                                {q.paperYear && (
                                  <Badge variant="primary">
                                    {q.paperYear}
                                    {q.pyqQuestionNo ? ` · Q${q.pyqQuestionNo}` : ""}
                                  </Badge>
                                )}
                                {q.isImportant && <Badge variant="review">Important</Badge>}
                                {issues.map((issue) => (
                                  <Badge key={issue} variant="warning">
                                    <AlertTriangle aria-hidden="true" /> {issue}
                                  </Badge>
                                ))}
                                <span className="tabular-nums">
                                  <span className="sm:hidden">
                                    {fmtNum(q.marks)} marks · {q.isPublished ? "Live" : "Hidden"} ·{" "}
                                  </span>
                                  {q.wordLimit ? `${q.wordLimit} words · ` : ""}
                                  {q.rubricPoints} point{q.rubricPoints === 1 ? "" : "s"} · {q.answers} answer{q.answers === 1 ? "" : "s"}
                                </span>
                              </span>
                            </span>
                            <span className="hidden shrink-0 flex-col items-end gap-1.5 sm:flex">
                              <span className="text-sm font-medium tabular-nums">{fmtNum(q.marks)} marks</span>
                              {q.isPublished ? <Badge variant="success">Live</Badge> : <Badge variant="warning">Hidden</Badge>}
                            </span>
                            <ChevronRight className="mt-0.5 size-4 shrink-0 self-center text-muted-foreground" aria-hidden="true" />
                          </Link>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </section>
            </div>
          ) : (
            <EmptyState
              icon={PenLine}
              title="No writing types yet"
              body="Add one (Essay, Précis, Letter…) to get started. Each type gets its own guides and questions."
              className="rounded-xl border border-dashed"
            />
          )}
        </div>
      )}
    </>
  );
}

function EmptyState({
  icon: Icon,
  title,
  body,
  children,
  className,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  body: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-10 text-center", className)}>
      <span className="grid size-11 place-items-center rounded-full bg-primary-soft text-primary-soft-foreground">
        <Icon className="size-5" />
      </span>
      <p className="mt-3 font-medium">{title}</p>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{body}</p>
      {children && <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}
