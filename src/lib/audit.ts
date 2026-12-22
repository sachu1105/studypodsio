import "server-only";

import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { after } from "next/server";
import { getDb, isDbConfigured, schema } from "@/db";
import { AUDIT_CATEGORIES, type AuditCategory } from "@/db/schema";
import { getUser } from "@/lib/auth";

/*
 * The audit log: one row per meaningful action (sign-ins, student actions, every admin change,
 * payments, scheduled jobs). Writing it must never break the action it records, so every failure
 * here is caught and logged to the console, and the insert runs after the response is sent.
 *
 * Not logged on purpose: autosaves and per-question answer checks (they fire every few seconds and
 * would bury everything else) and read-only page views.
 */

export type AuditActor = { id: string | null; email: string | null };

export type AuditEvent = {
  /** Dotted name; the first part is the category unless one is given: "admin.topic.delete". */
  action: string;
  category?: AuditCategory;
  target?: { type: string; id?: string | null };
  /** One readable line for the activity list, e.g. `Deleted topic "Fundamental Rights"`. */
  summary?: string;
  meta?: Record<string, unknown>;
  /** false for refused or failed attempts (wrong code, failed payment). */
  ok?: boolean;
  /** Who did it, when that isn't the signed-in user: the sign-in itself, webhooks (null = no one). */
  actor?: AuditActor | null;
};

const SECRET_KEY = /pass(word)?|secret|token|signature|otp|code_verifier|authorization|cookie|api[_-]?key/i;
const MAX_STRING = 500;
const MAX_ITEMS = 50;

/** Keeps metadata small and free of secrets: long strings cut, big arrays capped, secret-looking keys dropped. */
function clean(value: unknown, depth = 0): unknown {
  if (value == null || typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "string") return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value;
  if (value instanceof Date) return value.toISOString();
  if (depth > 3) return "[…]";
  if (Array.isArray(value)) {
    const items = value.slice(0, MAX_ITEMS).map((v) => clean(v, depth + 1));
    return value.length > MAX_ITEMS ? [...items, `…and ${value.length - MAX_ITEMS} more`] : items;
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined) continue;
      out[k] = SECRET_KEY.test(k) ? "[hidden]" : clean(v, depth + 1);
    }
    return out;
  }
  return String(value);
}

async function requestInfo() {
  try {
    const h = await headers();
    const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
    return {
      ip: forwarded || h.get("x-real-ip") || null,
      userAgent: h.get("user-agent")?.slice(0, 400) || null,
    };
  } catch {
    // Outside a request (scripts, tests).
    return { ip: null, userAgent: null };
  }
}

async function currentActor(): Promise<AuditActor | null> {
  try {
    const user = await getUser();
    return user ? { id: user.id, email: user.email } : null;
  } catch {
    return null;
  }
}

function categoryOf(action: string): AuditCategory {
  const head = action.split(".")[0] as AuditCategory;
  return AUDIT_CATEGORIES.includes(head) ? head : "system";
}

/** Record an action. Never throws, and never delays the response. */
export async function audit(event: AuditEvent): Promise<void> {
  if (!isDbConfigured) return;
  try {
    const [actor, req] = await Promise.all([
      event.actor !== undefined ? Promise.resolve(event.actor) : currentActor(),
      requestInfo(),
    ]);
    const row = {
      actorId: actor?.id ?? null,
      actorEmail: actor?.email?.toLowerCase() ?? null,
      category: event.category ?? categoryOf(event.action),
      action: event.action,
      targetType: event.target?.type ?? null,
      targetId: event.target?.id ?? null,
      summary: (event.summary ?? "").slice(0, 300),
      metadata: (clean(event.meta ?? {}) ?? {}) as Record<string, unknown>,
      ok: event.ok ?? true,
      ...req,
    };
    const write = () =>
      getDb()
        .insert(schema.auditLogs)
        .values(row)
        .then(
          () => undefined,
          (err) => console.error("[audit] write failed", event.action, err),
        );
    try {
      after(write);
    } catch {
      // after() only works inside a request; write straight away elsewhere.
      await write();
    }
  } catch (err) {
    console.error("[audit] failed", event.action, err);
  }
}

/** Quotes a name for a summary line, trimmed to stay readable. */
export function q(name: string | null | undefined) {
  if (!name) return "";
  const t = name.trim().replace(/\s+/g, " ");
  return `"${t.length > 80 ? `${t.slice(0, 80)}…` : t}"`;
}

type SignedInUser = {
  id: string;
  email?: string | null;
  created_at?: string;
  email_confirmed_at?: string | null;
};

/**
 * A successful sign-in. A first sign-in is logged as "auth.sign_up": the account was just created
 * (Google) or its email was just confirmed (email code, where the account is made when the code is sent).
 */
export async function auditSignIn(user: SignedInUser, method: "email_code" | "magic_link" | "google", next?: string) {
  const recent = (iso?: string | null) => Boolean(iso) && Date.now() - new Date(iso!).getTime() < 2 * 60 * 1000;
  let isNew = recent(user.created_at) || recent(user.email_confirmed_at);
  if (isNew && isDbConfigured) {
    // A second sign-in a minute later (another device) is still a sign-in, not another sign-up.
    try {
      const [prior] = await getDb()
        .select({ id: schema.auditLogs.id })
        .from(schema.auditLogs)
        .where(and(eq(schema.auditLogs.actorId, user.id), eq(schema.auditLogs.action, "auth.sign_up")))
        .limit(1);
      if (prior) isNew = false;
    } catch {
      // Keep the guess.
    }
  }
  await audit({
    action: isNew ? "auth.sign_up" : "auth.sign_in",
    actor: { id: user.id, email: user.email ?? null },
    target: { type: "user", id: user.id },
    summary: isNew ? `New account registered (${methodLabel[method]})` : `Signed in with ${methodLabel[method]}`,
    meta: { method, next },
  });
}

const methodLabel = { email_code: "email code", magic_link: "email link", google: "Google" } as const;
