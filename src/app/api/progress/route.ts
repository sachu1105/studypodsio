import { and, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb, isDbConfigured, schema as s } from "@/db";
import { getUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const querySchema = z.object({ exam: z.string().min(1).max(100) });

/** Completed topic ids for the signed-in user in one exam (lets the syllabus page stay static). */
export async function GET(request: NextRequest) {
  const headers = { "Cache-Control": "private, no-store" };
  const parsed = querySchema.safeParse({ exam: request.nextUrl.searchParams.get("exam") });
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400, headers });

  const user = await getUser();
  // Signed out is a normal state here, not an error (a 401 would log a console error on every visit).
  if (!user) return NextResponse.json({ signedIn: false, completed: [] }, { headers });
  if (!isDbConfigured) return NextResponse.json({ signedIn: true, completed: [] }, { headers });

  const rows = await getDb()
    .select({ topicId: s.topicProgress.topicId })
    .from(s.topicProgress)
    .innerJoin(s.topics, eq(s.topics.id, s.topicProgress.topicId))
    .innerJoin(s.subjects, eq(s.subjects.id, s.topics.subjectId))
    .innerJoin(s.exams, eq(s.exams.id, s.subjects.examId))
    .where(
      and(
        eq(s.topicProgress.userId, user.id),
        eq(s.topicProgress.completed, true),
        eq(s.exams.slug, parsed.data.exam),
      ),
    );

  return NextResponse.json({ signedIn: true, completed: rows.map((r) => r.topicId) }, { headers });
}
