import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";

const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

/** The local database, for tests that read what the site should show or add their own rows. */
export function databaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const env = readFileSync(".env.local", "utf8");
  return /^DATABASE_URL=(.+)$/m.exec(env)?.[1]?.trim() ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
}

/** Reads the latest 6-digit sign-in code sent to `email` from the local Mailpit inbox. */
export async function latestOtp(email: string, after: number): Promise<string> {
  for (let i = 0; i < 30; i++) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
    const data = (await res.json()) as { messages: { ID: string; Created: string }[] };
    const msg = data.messages?.find((m) => new Date(m.Created).getTime() >= after - 2000);
    if (msg) {
      const full = (await (await fetch(`${MAILPIT}/api/v1/message/${msg.ID}`)).json()) as { Text: string; HTML: string };
      const code = /\b(\d{6})\b/.exec(full.Text || full.HTML)?.[1];
      if (code) return code;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No OTP email for ${email}`);
}

export async function signIn(page: Page, email: string, next = "/") {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  const started = Date.now();
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Email me a code" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  const code = await latestOtp(email, started);
  await page.getByLabel("Sign-in code").fill(code);
  await page.getByRole("button", { name: "Verify and sign in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

export const uniqueEmail = (prefix: string) => `${prefix}-${Date.now()}@example.test`;

/** Fails if the page is wider than the viewport (sideways scrolling on phones). */
/**
 * Fails if anything widens the page. Compares with clientWidth (the device width), not innerWidth: mobile Chrome
 * grows the layout viewport (and innerWidth) to fit overflowing content, which hides the problem and breaks taps.
 */
export async function expectNoHorizontalScroll(page: Page) {
  const { scroll, width, culprit } = await page.evaluate(() => {
    const root = document.documentElement;
    const scroll = root.scrollWidth;
    const width = root.clientWidth;
    // On failure, find the element responsible: descend into whichever child, when hidden, removes the overflow.
    const path: string[] = [];
    if (scroll > width + 1) {
      let el: Element = document.body;
      for (let depth = 0; depth < 30; depth++) {
        const next = [...el.children].find((child) => {
          const h = child as HTMLElement;
          const prev = h.style.display;
          h.style.display = "none";
          const fixed = root.scrollWidth <= width + 1;
          h.style.display = prev;
          return fixed;
        });
        if (!next) break;
        path.push(`${next.tagName.toLowerCase()}${next.id ? `#${next.id}` : ""}.${String(next.className).split(" ").slice(0, 4).join(".")}`);
        el = next;
      }
    }
    return { scroll, width, culprit: path.slice(-3).join(" > ") };
  });
  expect(scroll, `page ${page.url()} overflows horizontally (${scroll}px > ${width}px) because of: ${culprit}`).toBeLessThanOrEqual(width + 1);
}
