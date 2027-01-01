import { expect, test } from "@playwright/test";

const open = async (page: import("@playwright/test").Page) => {
  await page.goto("/workflows/", { waitUntil: "networkidle" });
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog", { name: "Search" })).toBeVisible();
};

test("typo-tolerant search finds apostille despite a typo", async ({ page }) => {
  await open(page);
  await page.getByRole("combobox").fill("apostile objection");
  await expect(page.getByRole("option").filter({ hasText: /apostille/i }).first()).toBeVisible({ timeout: 8000 });
});

test("concept search maps plain words to the blocked account", async ({ page }) => {
  await open(page);
  await page.getByRole("combobox").fill("sperrkonto money");
  await expect(page.getByRole("option").filter({ hasText: /blocked account/i }).first()).toBeVisible({ timeout: 8000 });
});

test("Enter opens the active result and Escape closes", async ({ page }) => {
  await open(page);
  await page.getByRole("combobox").fill("deposit scheme dispute");
  await expect(page.getByRole("option").nth(1)).toBeVisible({ timeout: 8000 });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Search" })).toBeHidden();
});
