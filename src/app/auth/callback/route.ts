import { NextResponse, type NextRequest } from "next/server";
import { audit, auditSignIn } from "@/lib/audit";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/utils";

/** OAuth (Google) and PKCE redirect target: exchanges the ?code for a session cookie. */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      await auditSignIn(data.user, data.user.app_metadata?.provider === "google" ? "google" : "magic_link", next);
      return NextResponse.redirect(new URL(next, request.url));
    }
    await audit({ action: "auth.sign_in", actor: null, ok: false, summary: "Sign-in callback failed", meta: { error: error?.message } });
  }

  const failUrl = new URL("/login", request.url);
  failUrl.searchParams.set("error", "callback");
  failUrl.searchParams.set("next", next);
  return NextResponse.redirect(failUrl);
}
