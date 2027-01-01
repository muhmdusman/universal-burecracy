import { expect, test } from "@playwright/test";

test("DuckDB-Wasm runs SQL over Parquet in the browser", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/costs/", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Every official fee" }).click();
  await expect(page.getByText(/rows/).first()).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("cell", { name: "National (D) visa fee" })).toBeVisible();
  await page.getByRole("textbox", { name: "SQL query" }).fill("SELECT SUM(max_amount) AS eur FROM costs WHERE workflow_id = 'de-student-visa-pk' AND currency = 'EUR' AND locked_funds");
  await page.keyboard.press("Control+Enter");
  await expect(page.getByRole("cell", { name: "11,904" })).toBeVisible({ timeout: 15_000 });
});
