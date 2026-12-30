import { expect, test } from "@playwright/test";

test.describe("Life-Goal Synthesizer @mobile", () => {
  test("auto-demo materialises a verified PK→DE blueprint", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("tablist", { name: "Your blueprint" })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Official sources", { exact: true })).toBeVisible();
    await expect(page.getByRole("application", { name: /Bureaucracy constellation/ })).toBeVisible();
  });

  test("the London deposit sentence plans an England & Wales dispute", async ({ page }) => {
    await page.goto("/");
    const box = page.getByRole("textbox", { name: "Describe your situation and goal" });
    await box.click();
    await box.fill("Student in London -> landlord kept my £1,200 deposit");
    await box.press("Enter");
    await expect(page.getByText("Done by (ASAP)")).toBeVisible({ timeout: 10_000 });
    await page.getByRole("tab", { name: /Timeline/ }).click();
    await expect(page.getByText("Check whether your deposit is protected").first()).toBeVisible();
  });

  test("a contract audit routes to the Document X-Ray", async ({ page }) => {
    await page.goto("/");
    const box = page.getByRole("textbox", { name: "Describe your situation and goal" });
    await box.click();
    await box.fill("Remote developer -> audit my freelance contract before signing");
    await box.press("Enter");
    await page.getByRole("link", { name: /Open the X-Ray/ }).click();
    await expect(page).toHaveURL(/\/xray\/\?pack=freelance/);
  });
});

test("constellation node opens the evidence drawer with verbatim quotes", async ({ page }) => {
  await page.goto("/workflows/de-student-visa-pk/");
  await page.getByRole("button", { name: /Visa appointment/ }).first().click();
  await expect(page.locator("#appointment")).toBeInViewport();
  await page.locator("#appointment summary").click();
  await expect(page.locator("#appointment blockquote").first()).toContainText("€ 75.00");
});

test("tabs are keyboard navigable", async ({ page }) => {
  await page.goto("/");
  const first = page.getByRole("tab", { name: /Constellation/ });
  await expect(first).toBeVisible({ timeout: 15_000 });
  await first.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: /Timeline/ })).toHaveAttribute("aria-selected", "true");
});
