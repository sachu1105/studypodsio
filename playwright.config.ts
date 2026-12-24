import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests against a local Supabase stack (npx supabase start) and a production build.
 *   pnpm test:e2e   (builds into .next-e2e, so it can run next to `pnpm dev`)
 */
const PORT = 3123;
/** Webhook secret used only by the e2e server (overrides .env.local) and e2e/payments.spec.ts. */
export const E2E_WEBHOOK_SECRET = "e2e-webhook-secret";
/** Cron secret for the e2e server (overrides .env.local); used by e2e/current-affairs.spec.ts. */
export const E2E_CRON_SECRET = "e2e-cron-secret-0123456789";

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // The install banner is already closed, so it never covers what a test clicks. e2e/install.spec.ts opts out.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: `http://localhost:${PORT}`,
          localStorage: [{ name: "studypods.install.dismissed", value: "1" }],
        },
      ],
    },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "mobile", use: { ...devices["Pixel 7"] } }],
  webServer: {
    command: `pnpm start -p ${PORT}`,
    env: {
      NEXT_DIST_DIR: ".next-e2e",
      RAZORPAY_WEBHOOK_SECRET: E2E_WEBHOOK_SECRET,
      CRON_SECRET: E2E_CRON_SECRET,
      // Current affairs: the optional AI triage, switched on with a deterministic fake (never calls the API),
      // and a feed served from localhost. The app itself defaults to AI_ENABLED=false.
      AI_ENABLED: "true",
      CA_LLM_STUB: "1",
      CA_ALLOW_PRIVATE_FEEDS: "1",
    },
    url: `http://localhost:${PORT}`,
    reuseExistingServer: Boolean(process.env.PW_REUSE_SERVER),
    timeout: 60_000,
  },
});
