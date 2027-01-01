import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

test("freelance sample is scanned locally with law-backed findings", async ({ page }) => {
  await page.goto("/xray/?pack=freelance");
  const external: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith("http://localhost:4173")) external.push(r.url());
  });
  await page.getByRole("combobox", { name: "Load a sample" }).selectOption("freelance");
  await expect(page.getByRole("button", { name: /Pushback email/ })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole("heading", { name: "Uncapped liability or one-sided indemnity" })).toBeVisible();
  expect(external, "the X-Ray must not make network requests").toEqual([]);
});

test("a dropped PDF is read on-device and scanned", async ({ page, browser }) => {
  const lease = JSON.parse(readFileSync("data/redflags/lease.json", "utf8")).sample as string;
  const gen = await browser.newPage();
  await gen.setContent(`<pre style="font:14px serif;white-space:pre-wrap">${lease.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>`);
  const pdf = await gen.pdf({ format: "A4" });
  await gen.close();
  await page.goto("/xray/");
  await page.getByLabel("Law").selectOption("GB-ENG");
  await page.locator('input[type="file"]').setInputFiles({ name: "lease.pdf", mimeType: "application/pdf", buffer: pdf });
  await expect(page.getByRole("heading", { name: "Non-refundable deposit" })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("heading", { name: "No mention of deposit protection" })).toBeVisible();
});
