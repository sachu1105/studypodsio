import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { audit, auditSignIn } from "@/lib/audit";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/utils";

const OTP_TYPES: EmailOtpType[] = ["email", "magiclink", "signup", "recovery", "invite", "email_change"];

/** Magic-link fallback: used if the email template sends a link (token_hash) instead of a code. */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = safeNextPath(searchParams.get("next"));

  if (tokenHash && type && OTP_TYPES.includes(type)) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error && data.user) {
      await auditSignIn(data.user, "magic_link", next);
      return NextResponse.redirect(new URL(next, request.url));
    }
    await audit({ action: "auth.sign_in", actor: null, ok: false, summary: "Expired or invalid email link", meta: { method: "magic_link", type, error: error?.message } });
  }

  const failUrl = new URL("/login", request.url);
  failUrl.searchParams.set("error", "link");
  return NextResponse.redirect(failUrl);
}
