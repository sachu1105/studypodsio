import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Signed-in and private areas: nothing useful to index.
        disallow: ["/admin", "/api/", "/account", "/tests", "/results", "/login", "/auth/"],
      },
    ],
    sitemap: `${site}/sitemap.xml`,
  };
}
