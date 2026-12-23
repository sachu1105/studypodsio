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
    // Each build worker opens its own database connection, and the session pooler only has ~15
    // slots shared with the live site: a few workers keep the build well inside that.
    cpus: 2,
  },
  async redirects() {
    // Syllabus and topic pages can be switched off (features.syllabus in src/lib/site.ts).
    // Temporary redirects, so search engines don't forget the pages for when they come back.
    return features.syllabus ? [] : [{ source: "/exams/:path*", destination: "/pyq", permanent: false }];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
