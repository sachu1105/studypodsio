import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, isDbConfigured, schema as s } from "@/db";
import { audit } from "@/lib/audit";
import { getUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store" };

/** The signed-in user's bookmarked item ids (lets the public pages stay cached). */
export async function GET() {
  const user = await getUser();
  // Signed out is normal here, not an error.
  if (!user || !isDbConfigured) return NextResponse.json({ signedIn: Boolean(user), ids: [] }, { headers });
  const rows = await getDb()
    .select({ id: s.caBookmarks.caItemId })
    .from(s.caBookmarks)
    .where(eq(s.caBookmarks.userId, user.id));
  return NextResponse.json({ signedIn: true, ids: rows.map((r) => r.id) }, { headers });
}

const bodySchema = z.object({ id: z.uuid(), bookmarked: z.boolean() });

export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Sign in to save items." }, { status: 401, headers });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400, headers });
  const { id, bookmarked } = parsed.data;
  const db = getDb();

  if (bookmarked) {
    // Only published items can be saved.
    const [item] = await db
      .select({ id: s.caItems.id })
      .from(s.caItems)
      .where(and(eq(s.caItems.id, id), eq(s.caItems.status, "published")));
    if (!item) return NextResponse.json({ error: "Item not found" }, { status: 404, headers });
    await db.insert(s.caBookmarks).values({ userId: user.id, caItemId: id }).onConflictDoNothing();
  } else {
    await db.delete(s.caBookmarks).where(and(eq(s.caBookmarks.userId, user.id), eq(s.caBookmarks.caItemId, id)));
  }
  await audit({
    action: bookmarked ? "student.ca.bookmark" : "student.ca.unbookmark",
    target: { type: "ca_item", id },
    summary: bookmarked ? "Saved a current-affairs item" : "Removed a saved current-affairs item",
  });
  return NextResponse.json({ ok: true, bookmarked }, { headers });
}
