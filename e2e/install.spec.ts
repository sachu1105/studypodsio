import { expect, test } from "@playwright/test";
import { expectNoHorizontalScroll, signIn, uniqueEmail } from "./helpers";

test.use({ storageState: { cookies: [], origins: [] } });

/** Stands in for Chrome's install event, which never fires in a test browser. */
const fakeInstallEvent = () => {
  const e = new Event("beforeinstallprompt", { cancelable: true });
  Object.assign(e, {
    prompt: async () => {
      document.documentElement.dataset.prompted = "yes";
    },
    userChoice: Promise.resolve({ outcome: "accepted" }),
  });
  window.dispatchEvent(e);
};

test("banner opens the browser's install dialog and goes away once installed", async ({ page }) => {
  await page.goto("/pyq");
  const banner = page.getByRole("region", { name: "Install the app" });
  await expect(banner).toBeVisible();
  await page.evaluate(fakeInstallEvent);
  await banner.getByRole("button", { name: "Install", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-prompted", "yes");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await expect(banner).toHaveCount(0);
});

test("banner shows the steps when there is no install dialog, and stays closed once closed", async ({ page }) => {
  await page.goto("/pyq");
  const banner = page.getByRole("region", { name: "Install the app" });
  await banner.getByRole("button", { name: "Install", exact: true }).click();
  await expect(page.getByRole("dialog", { name: /^Install/ })).toContainText("Add to Home screen");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();

  await banner.getByRole("button", { name: "Close install message" }).click();
  await expect(banner).toHaveCount(0);
  await page.reload();
  // The header has checked who is signed in, so the page is interactive and the banner had its chance to show.
  await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(banner).toHaveCount(0);
});

test("account page still offers the app after the banner is closed", async ({ page }) => {
  await page.goto("/pyq");
  await page.getByRole("button", { name: "Close install message" }).click();
  await signIn(page, uniqueEmail("install"), "/account");
  await expect(page.getByRole("heading", { name: /^Install the/ })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.evaluate(fakeInstallEvent);
  await page.getByRole("button", { name: "Install app" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-prompted", "yes");
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await expect(page.getByRole("heading", { name: /^Install the/ })).toHaveCount(0);
});

test.describe("iPhone", () => {
  test.use({
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  });
  test("banner explains Add to Home Screen", async ({ page }) => {
    await page.goto("/pyq");
    await page.getByRole("button", { name: "Install", exact: true }).click();
    await expect(page.getByRole("dialog")).toContainText("Share button");
  });
});
