import { and, eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { audit, q } from "@/lib/audit";
import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Signed-in users only: redirects to a short-lived signed URL for a topic PDF. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new NextResponse("Not found", { status: 404 });

  const user = await getUser();
  if (!user) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", request.nextUrl.searchParams.get("from") ?? "/");
    return NextResponse.redirect(login);
  }

  const [file] = await getDb()
    .select({ title: s.topicFiles.title, path: s.topicFiles.storagePath })
    .from(s.topicFiles)
    .innerJoin(s.topics, eq(s.topics.id, s.topicFiles.topicId))
    .where(and(eq(s.topicFiles.id, id), eq(s.topics.isPublished, true)));
  if (!file) return new NextResponse("Not found", { status: 404 });

  const download = request.nextUrl.searchParams.has("download");
  const filename = `${file.title.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "notes"}.pdf`;

  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from("topic-files")
    .createSignedUrl(file.path, 60 * 5, download ? { download: filename } : undefined);

  if (error || !data?.signedUrl) {
    return new NextResponse("This file is temporarily unavailable. Please try again.", { status: 502 });
  }
  await audit({
    action: download ? "student.file.download" : "student.file.open",
    target: { type: "topic_file", id },
    summary: `${download ? "Downloaded" : "Opened"} PDF ${q(file.title)}`,
  });
  return NextResponse.redirect(data.signedUrl, { headers: { "Cache-Control": "private, no-store" } });
}
