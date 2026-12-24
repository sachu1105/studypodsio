import type { NextConfig } from "next";
import { features } from "./src/lib/site";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

/** The original Vercel address. Once NEXT_PUBLIC_SITE_URL names another host, it redirects there. */
const LEGACY_HOST = "studypodsio.vercel.app";

/**
 * One address for search engines and visitors: every page on the old Vercel host moves permanently to the
 * custom domain. Inactive until NEXT_PUBLIC_SITE_URL is switched, so it can never point at a domain that
 * isn't live yet. Left alone: /api (payment webhooks and crons configured with the old URL must keep
 * working), /auth (a sign-in started on the old host has its code cookie there) and Google's verification
 * file (public/google….html), so the old Search Console property stays verified for its change of address.
 */
function legacyHostRedirects() {
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  if (!site) return [];
  const { host, origin } = new URL(site);
  if (host === LEGACY_HOST || host.startsWith("localhost")) return [];
  return [
    {
      source: "/:path((?!api/|auth/|google[0-9a-f]+\\.html$).*)",
      has: [{ type: "host" as const, value: LEGACY_HOST }],
      destination: `${origin}/:path`,
      permanent: true,
    },
  ];
}

const nextConfig: NextConfig = {
  // Lets e2e builds (NEXT_DIST_DIR=.next-e2e) run alongside `next dev` without clobbering it.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  experimental: {
    // Bulk question imports send the file text to a server action.
    serverActions: { bodySizeLimit: "4mb" },
    // Each build worker opens its own database connection, and the session pooler only has ~15
    // slots shared with the live site: a few workers keep the build well inside that.
    cpus: 2,
  },
  async redirects() {
    // Syllabus and topic pages can be switched off (features.syllabus in src/lib/site.ts).
    // Temporary redirects, so search engines don't forget the pages for when they come back.
    return [
      ...legacyHostRedirects(),
      ...(features.syllabus ? [] : [{ source: "/exams/:path*", destination: "/pyq", permanent: false }]),
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
