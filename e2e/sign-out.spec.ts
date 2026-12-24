import { expect, test } from "@playwright/test";
import { signIn, uniqueEmail } from "./helpers";

const MESSAGE = "You're signed out";

test("signing out from the header menu on the home page says so, once", async ({ page }) => {
  await signIn(page, uniqueEmail("signout-menu"), "/");
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page.getByText(MESSAGE)).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(page).toHaveURL("/");

  await page.reload();
  // The link appears only once the page is running, so a repeated message would be up by now.
  await expect(page.getByRole("banner").getByRole("link", { name: "Sign in" })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.getByText(MESSAGE)).toHaveCount(0);
});

test("signing out from the account page says so", async ({ page }) => {
  await signIn(page, uniqueEmail("signout-account"), "/account");
  await page.getByRole("main").getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText(MESSAGE)).toBeVisible();
  await expect(page).toHaveURL("/");
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login/);
});
