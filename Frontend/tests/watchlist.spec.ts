import { test, expect } from "@playwright/test";
import { mockSocketIoIdle, seedAuthenticatedSession } from "./helpers/auth";

test.beforeEach(async ({ page }) => {
  await seedAuthenticatedSession(page);
  await mockSocketIoIdle(page);
});

test("Watchlist supports empty state, adding, reordering, and removing symbols", async ({
  page,
}) => {
  let symbols: string[] = [];

  await page.route("**/api/watchlist**", async (route) => {
    const req = route.request();
    const method = req.method();
    const url = req.url();

    if (method === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { symbols } }),
      });
      return;
    }

    if (method === "POST") {
      const body = req.postDataJSON() as { symbol: string };
      symbols = [...symbols, body.symbol];
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { symbols } }),
      });
      return;
    }

    if (method === "PATCH" && url.endsWith("/reorder")) {
      const body = req.postDataJSON() as { symbols: string[] };
      symbols = body.symbols;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { symbols } }),
      });
      return;
    }

    if (method === "DELETE") {
      const target = decodeURIComponent(url.split("/").pop() || "");
      symbols = symbols.filter((s) => s !== target);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: { symbols } }),
      });
    }
  });

  await page.goto("/watchlist");
  await expect(page.getByRole("heading", { name: "My Watchlist" })).toBeVisible();
  await expect(page.getByText("No symbols yet")).toBeVisible();

  const input = page.getByPlaceholder(/enter pair/i);
  await input.fill("BTCUSDT");
  await page.getByRole("button", { name: /\+ add coin/i }).click();
  await expect(page.getByText("BTCUSDT added successfully.")).toBeVisible();

  await input.fill("ETHUSDT");
  await page.getByRole("button", { name: /\+ add coin/i }).click();
  await expect(page.getByText("ETHUSDT added successfully.")).toBeVisible();

  const rows = page.locator("table tbody tr");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("BTCUSDT");
  await expect(rows.nth(1)).toContainText("ETHUSDT");

  // Reorder ETHUSDT up
  await rows.nth(1).getByRole("button", { name: "↑" }).click();
  await expect(page.getByText("Watchlist order updated successfully.")).toBeVisible();
  await expect(rows.nth(0)).toContainText("ETHUSDT");

  // Remove BTCUSDT
  await rows.nth(1).getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("BTCUSDT removed successfully.")).toBeVisible();
  await expect(rows).toHaveCount(1);
});
