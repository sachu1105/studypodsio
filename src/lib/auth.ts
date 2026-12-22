import "server-only";

import { eq } from "drizzle-orm";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { getDb, isDbConfigured, schema } from "@/db";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export type Role = "user" | "admin";

export type Profile = {
  id: string;
  fullName: string | null;
  role: Role;
};

export type SessionUser = {
  id: string;
  email: string | null;
  user_metadata: Record<string, unknown>;
};

/**
 * The signed-in user, from a verified JWT. getClaims() checks the signature locally with the
 * project's public keys (no network round trip), falling back to the Auth server for legacy
 * symmetric secrets. Deduplicated per request.
 */
export const getUser = cache(async (): Promise<SessionUser | null> => {
  if (!isSupabaseConfigured) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;
  return {
    id: claims.sub,
    email: claims.email ?? null,
    user_metadata: (claims.user_metadata ?? {}) as Record<string, unknown>,
  };
});

/**
 * The signed-in user's profile row. The role lives here (never in user-editable auth metadata),
 * and a database trigger creates the row when the user first signs up.
 */
export const getProfile = cache(async (): Promise<Profile | null> => {
  const user = await getUser();
  if (!user || !isDbConfigured) return null;
  const [row] = await getDb()
    .select({ id: schema.profiles.id, fullName: schema.profiles.fullName, role: schema.profiles.role })
    .from(schema.profiles)
    .where(eq(schema.profiles.id, user.id))
    .limit(1);
  return row ?? null;
});

export async function requireUser(next = "/") {
  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

/** 404 rather than 403, so /admin does not advertise itself. */
export async function requireAdmin() {
  await requireUser("/admin");
  const profile = await getProfile();
  if (profile?.role !== "admin") notFound();
  return profile;
}

export function displayName(user: { email?: string | null; user_metadata?: Record<string, unknown> }) {
  const meta = user.user_metadata ?? {};
  const name = (meta.full_name ?? meta.name) as string | undefined;
  return name?.trim() || user.email?.split("@")[0] || "Student";
}
