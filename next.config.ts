import type { NextConfig } from "next";
import { features } from "./src/lib/site";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  // Lets e2e builds (NEXT_DIST_DIR=.next-e2e) run alongside `next dev` without clobbering it.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  experimental: {
    // Bulk question imports send the file text to a server action.
    serverActions: { bodySizeLimit: "4mb" },
  },
  async redirects() {
    // Syllabus and topic pages (notes, quick checks) are switched off until there's content for them.
    // Temporary redirects, so search engines don't forget the pages for when they come back.
    return features.studyNotes ? [] : [{ source: "/exams/:path*", destination: "/pyq", permanent: false }];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
