import { expect, test } from "@playwright/test";

test("simulator catches the 'optional' trap and the old blocked-account amount", async ({ page }) => {
  await page.goto("/simulators/de-consular-portal-student/", { waitUntil: "networkidle" });
  await expect(page.getByText("Practice mode. This is not the official portal.")).toBeVisible();
  await page.getByLabel("Province or territory of residence").selectOption("Sindh");
  await page.getByRole("button", { name: /Check my answers/ }).click();
  await page.getByLabel("Passport number").fill("ab123");
  await page.getByRole("button", { name: /Check my answers/ }).click();
  await expect(page.getByText("Use capital Latin letters and digits only", { exact: false })).toBeVisible();
  await expect(page.getByText("Sign the passport first", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Continue anyway" }).click();
  await page.getByRole("button", { name: "Continue anyway" }).or(page.getByRole("button", { name: /Check my answers/ })).first().click();
  await page.getByRole("button", { name: /Proof of funds/ }).click();
  await page.getByLabel("Amount in the blocked account (EUR)").fill("11208");
  await page.getByRole("button", { name: /Check my answers/ }).click();
  await expect(page.getByText("Below €11,904", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: /Education documents/ }).click();
  await expect(page.getByText("portal says “optional”: it isn’t").first()).toBeVisible();
  await page.getByRole("button", { name: /Check my answers/ }).click();
  await expect(page.getByText("without past degree certificates your online registration stays halted", { exact: false })).toBeVisible();
});
