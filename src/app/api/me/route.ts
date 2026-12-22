import { NextResponse } from "next/server";
import { displayName, getProfile, getUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export type MeResponse = {
  user: { name: string; email: string | null; isAdmin: boolean } | null;
};

/**
 * Lets static (cacheable) pages show who is signed in without reading cookies at render time.
 * For display only: every protected page and action still checks auth on the server.
 */
export async function GET() {
  const user = await getUser();
  const profile = user ? await getProfile() : null;
  const body: MeResponse = {
    user: user
      ? {
          name: profile?.fullName || displayName(user),
          email: user.email ?? null,
          isAdmin: profile?.role === "admin",
        }
      : null,
  };
  return NextResponse.json(body, { headers: { "Cache-Control": "private, no-store" } });
}
