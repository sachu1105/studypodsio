"use server";

import { and, eq, isNull, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { getDb, schema as s } from "@/db";
import { audit } from "@/lib/audit";
import { getUser } from "@/lib/auth";
import { FEEDBACK_KIND_KEYS, FEEDBACK_MAX_LENGTH } from "@/lib/feedback";

const feedbackSchema = z
  .object({
    kind: z.enum(FEEDBACK_KIND_KEYS),
    rating: z.number().int().min(1).max(5).nullable(),
    message: z.string().trim().max(FEEDBACK_MAX_LENGTH, "That letter is too long."),
    name: z.string().trim().max(80, "That name is too long."),
    email: z.union([z.literal(""), z.email("Check the email address.").max(200)]),
    /** Hidden field that only bots fill in. */
    website: z.string().max(500),
  })
  .refine((v) => v.message || v.rating, "Write a few words or pick a rating first.")
  .refine((v) => v.kind !== "help" || v.message, "Tell us what you need help with.");

const DAILY_LIMIT = 10;
/** Higher when signed out: many phones share one address on mobile networks. */
const DAILY_LIMIT_PER_IP = 20;

/** Open to everyone, signed in or not. */
export async function sendFeedback(input: unknown): Promise<{ ok: boolean; message: string }> {
  const parsed = feedbackSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Please check your letter." };
  const { website, email, ...letter } = parsed.data;
  if (website) return { ok: true, message: "" };

  const user = await getUser();
  const db = getDb();
  const n = sql<number>`count(*)`.mapWith(Number);
  let sent = 0;
  if (user) {
    [{ sent }] = await db
      .select({ sent: n })
      .from(s.feedback)
      .where(and(eq(s.feedback.userId, user.id), sql`${s.feedback.createdAt} > now() - interval '1 day'`));
  } else {
    // The audit log already keeps the address of every action, so the letter itself doesn't have to.
    const h = await headers();
    const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip");
    if (ip) {
      [{ sent }] = await db
        .select({ sent: n })
        .from(s.auditLogs)
        .where(
          and(
            eq(s.auditLogs.category, "student"),
            eq(s.auditLogs.action, "student.feedback.send"),
            eq(s.auditLogs.ip, ip),
            // Signed-in letters have their own limit; they must not use up a shared address.
            isNull(s.auditLogs.actorId),
            sql`${s.auditLogs.createdAt} > now() - interval '1 day'`,
          ),
        );
    }
  }
  if (sent >= (user ? DAILY_LIMIT : DAILY_LIMIT_PER_IP)) {
    return { ok: false, message: "We've had a lot of letters from you today. Please write again tomorrow." };
  }

  const [row] = await db
    .insert(s.feedback)
    .values({ ...letter, userId: user?.id ?? null, email: user ? user.email : email || null })
    .returning({ id: s.feedback.id });
  await audit({
    action: "student.feedback.send",
    target: { type: "feedback", id: row.id },
    summary: `Sent feedback: ${letter.kind}${letter.rating ? `, ${letter.rating}/5` : ""}`,
    meta: { kind: letter.kind, rating: letter.rating },
  });
  return { ok: true, message: "" };
}
