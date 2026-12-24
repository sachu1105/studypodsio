"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit, auditSignIn } from "@/lib/audit";
import { getUser } from "@/lib/auth";
import { isEmailCodeLoginEnabled, publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/utils";

export type AuthState =
  | { status: "idle" }
  | { status: "code-sent"; email: string }
  | { status: "error"; message: string; email?: string };

const emailSchema = z.object({
  email: z.email("Enter a valid email address.").trim().toLowerCase(),
});

const verifySchema = z.object({
  email: z.email().trim().toLowerCase(),
  token: z
    .string()
    .trim()
    .regex(/^\d{6,10}$/, "Enter the code from your email."),
  next: z.string().optional(),
});

async function getOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return host ? `${proto}://${host}` : publicEnv.NEXT_PUBLIC_SITE_URL;
}

const EMAIL_LOGIN_OFF: AuthState = { status: "error", message: "Please sign in with Google." };

/** Local stack only (see isEmailCodeLoginEnabled). */
export async function sendEmailCode(_prev: AuthState, formData: FormData): Promise<AuthState> {
  if (!isEmailCodeLoginEnabled) return EMAIL_LOGIN_OFF;
  const parsed = emailSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Invalid email." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: { shouldCreateUser: true },
  });

  if (error) {
    await audit({
      action: "auth.code_requested",
      actor: { id: null, email: parsed.data.email },
      ok: false,
      summary: error.status === 429 ? "Sign-in code refused: too many attempts" : "Sign-in code could not be sent",
      meta: { status: error.status, error: error.message },
    });
    const message =
      error.status === 429
        ? "Too many attempts. Please wait a minute and try again."
        : "We couldn't send the code. Please try again.";
    return { status: "error", message, email: parsed.data.email };
  }

  await audit({
    action: "auth.code_requested",
    actor: { id: null, email: parsed.data.email },
    summary: "Sign-in code sent",
  });
  return { status: "code-sent", email: parsed.data.email };
}

export async function verifyEmailCode(_prev: AuthState, formData: FormData): Promise<AuthState> {
  if (!isEmailCodeLoginEnabled) return EMAIL_LOGIN_OFF;
  const parsed = verifySchema.safeParse({
    email: formData.get("email"),
    token: formData.get("token"),
    next: formData.get("next") ?? undefined,
  });
  if (!parsed.success) {
    const email = typeof formData.get("email") === "string" ? String(formData.get("email")) : "";
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Invalid code.",
      email,
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({
    email: parsed.data.email,
    token: parsed.data.token,
    type: "email",
  });

  if (error || !data.user) {
    await audit({
      action: "auth.sign_in",
      actor: { id: null, email: parsed.data.email },
      ok: false,
      summary: "Wrong or expired sign-in code",
      meta: { method: "email_code", status: error?.status, error: error?.message },
    });
    return {
      status: "error",
      message: "That code is incorrect or has expired. Check your email or request a new one.",
      email: parsed.data.email,
    };
  }

  await auditSignIn(data.user, "email_code", safeNextPath(parsed.data.next));
  redirect(safeNextPath(parsed.data.next));
}

export async function signInWithGoogle(formData: FormData) {
  const next = safeNextPath(formData.get("next"));
  const origin = await getOrigin();
  const supabase = await createClient();

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}` },
  });

  if (error || !data.url) {
    await audit({ action: "auth.sign_in", actor: null, ok: false, summary: "Google sign-in could not start", meta: { method: "google", error: error?.message } });
    redirect(`/login?error=oauth&next=${encodeURIComponent(next)}`);
  }
  redirect(data.url);
}

export async function signOut() {
  const user = await getUser();
  if (user) {
    await audit({ action: "auth.sign_out", actor: { id: user.id, email: user.email }, target: { type: "user", id: user.id }, summary: "Signed out" });
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  // SignOutNotice in the site layout turns this into a message.
  redirect(error ? "/?signed-out=failed" : "/?signed-out=1");
}
