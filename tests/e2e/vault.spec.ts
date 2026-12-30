import { expect, test } from "@playwright/test";

test("service worker serves the app offline and corridor packs cache", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.getByRole("tablist", { name: "Your blueprint" })).toBeVisible({ timeout: 15_000 });
  await page.waitForFunction(() => navigator.serviceWorker?.ready.then(() => true));
  await page.goto("/vault/", { waitUntil: "networkidle" });
  await expect(page.getByText("Offline ready")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText("Plans on this device")).toBeVisible();
  await expect(page.getByRole("link", { name: /Pakistani CS undergrad/ })).toBeVisible();
  const buttons = page.getByRole("button", { name: "Save for offline" });
  const n = await buttons.count();
  for (let i = 0; i < n; i++) {
    await page.getByRole("button", { name: "Save for offline" }).first().click();
    await expect(page.getByText(/saved \d{4}-\d{2}-\d{2}/)).toHaveCount(i + 1, { timeout: 20_000 });
  }
  await context.setOffline(true);
  await page.goto("/workflows/pk-degree-documents-abroad/");
  await expect(page.getByRole("heading", { name: "Get Pakistani degrees ready for use abroad" })).toBeVisible();
  await context.setOffline(false);
});

test("audio walkthrough exposes an accessible step slider", async ({ page }) => {
  await page.goto("/workflows/de-student-visa-pk/", { waitUntil: "networkidle" });
  const slider = page.getByRole("slider", { name: "Scrub between steps" });
  await expect(slider).toHaveAttribute("aria-valuemax", "8");
});
