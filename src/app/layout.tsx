import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Noto_Sans_Malayalam, Onest } from "next/font/google";
import { installCaptureScript } from "@/components/install/capture-script";
import { ThemeProvider } from "@/components/layout/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { publicEnv } from "@/lib/env";
import { features, siteConfig } from "@/lib/site";
import "./globals.css";

/**
 * The type system is two families:
 * - Onest: body, UI and long-form notes. Open apertures and calm rhythm, very legible on small phones.
 * - Bricolage Grotesque: headings, big numbers and the wordmark. Optical sizes keep it lively at hero
 *   sizes and tidy at card-title sizes.
 * Noto Sans Malayalam is only a script fallback: neither family has Malayalam glyphs.
 */
const sans = Onest({
  subsets: ["latin"],
  variable: "--font-sans-src",
  display: "swap",
});

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-display-src",
  axes: ["opsz", "wdth"],
  display: "swap",
});

const malayalam = Noto_Sans_Malayalam({
  subsets: ["malayalam"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-ml-src",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.NEXT_PUBLIC_SITE_URL),
  title: {
    default: features.studyNotes
      ? `${siteConfig.examSeoName} Exam: Syllabus, Notes & Previous Papers | ${siteConfig.name}`
      : `${siteConfig.examSeoName} Exam: Previous Year Papers & Current Affairs | ${siteConfig.name}`,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  keywords: [
    "Kerala High Court Assistant",
    "HCA exam",
    "Kerala HC Assistant",
    "High Court Assistant syllabus",
    "Kerala High Court Assistant previous question papers",
    "Kerala High Court Assistant study material",
  ],
  // Google Search Console: set GOOGLE_SITE_VERIFICATION to the code from the "HTML tag" method.
  ...(process.env.GOOGLE_SITE_VERIFICATION ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } } : {}),
  openGraph: {
    type: "website",
    siteName: siteConfig.name,
    locale: siteConfig.locale,
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Without this, iPhones report every env(safe-area-inset-*) as 0. The body keeps clear of the notch sideways.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0c110f" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${sans.variable} ${display.variable} ${malayalam.variable}`}>
      <body className="min-h-dvh pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
        <script dangerouslySetInnerHTML={{ __html: installCaptureScript }} />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
        >
          Skip to content
        </a>
        <ThemeProvider>
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
