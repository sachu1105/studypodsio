import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    // Everything except static files, images and the payment webhook and cron jobs (no session there).
    "/((?!_next/static|_next/image|api/razorpay|api/cron|favicon.ico|robots.txt|sitemap.xml|manifest.webmanifest|icon.svg|apple-icon|opengraph-image|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};
