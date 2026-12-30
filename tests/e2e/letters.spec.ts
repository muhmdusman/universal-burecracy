import { expect, test } from "@playwright/test";

test("deposit letter: validation, conditional law text, signature and QR citations", async ({ page }) => {
  await page.goto("/letters/gb-deposit-return-request/", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Check my letter/ }).click();
  await expect(page.getByText("Required").first()).toBeVisible();
  await page.getByLabel("Your full name").fill("A. Student");
  await page.getByLabel("Landlord or agent name", { exact: true }).fill("Mr Landlord");
  await page.getByLabel("Deposit amount (£)").fill("1200");
  await page.getByLabel("Is the deposit protected in a scheme?").selectOption("not protected");
  const paper = page.locator("#letter-paper");
  await expect(paper).toContainText("Dear Mr Landlord");
  await expect(paper).toContainText("£1,200");
  await expect(paper).toContainText("up to three times the deposit");
  await expect(paper.locator("svg").first()).toBeVisible();
  const pad = page.getByRole("img", { name: "Sign here" });
  await pad.scrollIntoViewIfNeeded();
  const box = (await pad.boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 30, { steps: 8 });
  await page.mouse.move(box.x + 220, box.y + 70, { steps: 8 });
  await page.mouse.up();
  await expect(paper.getByRole("img", { name: "Your signature" })).toBeVisible();
  // draft persists locally across reloads (signature does not)
  await page.waitForTimeout(500);
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByLabel("Your full name")).toHaveValue("A. Student");
  await expect(paper.getByRole("img", { name: "Your signature" })).toHaveCount(0);
});
