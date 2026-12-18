import { test, expect } from "@playwright/test";
import { mockSocketIoIdle, seedAuthenticatedSession } from "./helpers/auth";

test.beforeEach(async ({ page }) => {
  await seedAuthenticatedSession(page);
  await mockSocketIoIdle(page);
});

test("CoinDetailPage supports creating, toggling, viewing history, and deleting price alerts", async ({
  page,
}) => {
  let alerts = [
    {
      _id: "alert-1",
      symbol: "BTCUSDT",
      condition: "above",
      targetPrice: 95000,
      isEnabled: true,
      isCurrentlyTriggered: false,
      history: [{ triggeredPrice: 95120, triggeredAt: "2026-12-15T12:00:00.000Z" }],
      createdAt: "2026-12-14T00:00:00.000Z",
    },
  ];

  await page.route("**/api/market/klines/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: [
          {
            openTime: 1700000000000,
            open: 90000,
            high: 92500,
            low: 89500,
            close: 92000,
            volume: 1000,
            closeTime: 1700003599999,
            quoteAssetVolume: 92000000,
            numberOfTrades: 20,
            takerBuyBaseVolume: 500,
            takerBuyQuoteVolume: 46000000,
          },
        ],
      }),
    });
  });

  await page.route("**/api/market/price/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: { symbol: "BTCUSDT", price: "92000" },
      }),
    });
  });

  await page.route("**/api/alerts**", async (route) => {
    const req = route.request();
    const method = req.method();
    const url = req.url();

    if (method === "GET" && url.endsWith("/history")) {
      const parts = url.split("/");
      const alertId = parts[parts.length - 2];
      const targetAlert = alerts.find((a) => a._id === alertId);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: targetAlert?.history ?? [],
        }),
      });
      return;
    }

    if (method === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: alerts }),
      });
      return;
    }

    if (method === "POST") {
      const body = req.postDataJSON() as {
        symbol: string;
        condition: string;
        targetPrice: number;
      };
      const created = {
        _id: `alert-${Date.now()}`,
        symbol: body.symbol,
        condition: body.condition,
        targetPrice: body.targetPrice,
        isEnabled: true,
        isCurrentlyTriggered: false,
        history: [],
        createdAt: "2026-12-16T00:00:00.000Z",
      };
      alerts = [created, ...alerts];
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: created }),
      });
      return;
    }

    if (method === "PATCH" && url.endsWith("/toggle")) {
      const parts = url.split("/");
      const id = parts[parts.length - 2];
      const body = req.postDataJSON() as { isEnabled: boolean };
      alerts = alerts.map((a) =>
        a._id === id ? { ...a, isEnabled: body.isEnabled } : a
      );
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: alerts.find((a) => a._id === id),
        }),
      });
      return;
    }

    if (method === "DELETE") {
      const id = url.split("/").pop();
      alerts = alerts.filter((a) => a._id !== id);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, message: "Deleted" }),
      });
    }
  });

  await page.goto("/markets/BTCUSDT");
  await expect(page.getByRole("heading", { name: "Price Alerts" })).toBeVisible();
  await expect(page.getByText("95,000.00")).toBeVisible();

  await page.getByLabel("Target price").fill("88000");
  await page.getByRole("button", { name: "Create Alert" }).click();
  await expect(page.getByText("88,000.00")).toBeVisible();

  await page.getByRole("button", { name: "Disable" }).first().click();
  await expect(page.getByText("Disabled").first()).toBeVisible();

  await page.getByRole("button", { name: "History" }).last().click();
  await expect(page.getByText(/triggered at 95,120\.00/i)).toBeVisible();

  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete" }).first().click();
  await expect(page.getByText("88,000.00")).not.toBeVisible();

  // Verify Alert History page
  await page.goto("/alerts/history");
  await expect(page.getByRole("heading", { name: "Alert History" })).toBeVisible();
  await expect(page.getByText("Triggered Notifications")).toBeVisible();
  await expect(page.getByRole("cell", { name: "BTCUSDT" })).toBeVisible();
});
