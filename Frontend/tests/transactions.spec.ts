import { test, expect } from "@playwright/test";
import { mockSocketIoIdle, seedAuthenticatedSession } from "./helpers/auth";

test.beforeEach(async ({ page }) => {
  await seedAuthenticatedSession(page);
  await mockSocketIoIdle(page);
});

test("Transaction History renders paper trades and manages manual portfolio transactions", async ({
  page,
}) => {
  let transactions = [
    {
      _id: "tx-1",
      userId: "e2e-user-1",
      portfolioId: "p1",
      symbol: "ETH",
      side: "buy",
      quantity: 2,
      price: 3000,
      fee: 5,
      transactedAt: "2026-12-15T10:00:00.000Z",
      createdAt: "2026-12-15T10:00:00.000Z",
      updatedAt: "2026-12-15T10:00:00.000Z",
    },
  ];

  await page.route("**/api/paper-trading/wallet", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        wallet: {
          _id: "w1",
          userId: "e2e-user-1",
          balance: 9500,
          positions: [{ symbol: "BTCUSDT", quantity: 0.01, averageBuyPrice: 50000 }],
          createdAt: "2026-12-15T00:00:00.000Z",
          updatedAt: "2026-12-15T00:00:00.000Z",
        },
      }),
    });
  });

  await page.route("**/api/paper-trading/history**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        trades: [
          {
            _id: "pt-1",
            symbol: "BTCUSDT",
            side: "buy",
            quantity: 0.01,
            price: 50000,
            total: 500,
            fee: 0.5,
            realizedPnl: 0,
            balanceAfter: 9500,
            executedAt: "2026-12-15T09:00:00.000Z",
          },
          {
            _id: "pt-2",
            symbol: "SOLUSDT",
            side: "sell",
            quantity: 5,
            price: 200,
            total: 1000,
            fee: 1,
            realizedPnl: 125.5,
            balanceAfter: 10499,
            executedAt: "2026-12-15T10:00:00.000Z",
          },
        ],
        pagination: { page: 1, limit: 20, total: 2, totalPages: 1 },
      }),
    });
  });

  await page.route("**/api/portfolios", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: [
          {
            _id: "p1",
            userId: "e2e-user-1",
            name: "Main Portfolio",
            createdAt: "2026-12-01T00:00:00.000Z",
            updatedAt: "2026-12-01T00:00:00.000Z",
          },
        ],
      }),
    });
  });

  await page.route("**/api/transactions**", async (route) => {
    const req = route.request();
    const method = req.method();
    if (method === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: transactions }),
      });
      return;
    }

    if (method === "POST") {
      const body = req.postDataJSON() as Record<string, unknown>;
      const created = {
        _id: "tx-2",
        userId: "e2e-user-1",
        portfolioId: body.portfolioId,
        symbol: body.symbol,
        side: body.side,
        quantity: body.quantity,
        price: body.price,
        fee: body.fee ?? 0,
        transactedAt: "2026-12-16T09:00:00.000Z",
        createdAt: "2026-12-16T09:00:00.000Z",
        updatedAt: "2026-12-16T09:00:00.000Z",
      };
      transactions = [created as (typeof transactions)[number], ...transactions];
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: created }),
      });
      return;
    }

    if (method === "DELETE") {
      const id = req.url().split("/").pop();
      transactions = transactions.filter((t) => t._id !== id);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, message: "Deleted" }),
      });
    }
  });

  await page.goto("/transactions");

  await expect(page.getByRole("heading", { name: "Transaction History" })).toBeVisible();
  const table = page.locator("table");
  await expect(table.getByText("BTCUSDT")).toBeVisible();
  await expect(table.getByText("SOLUSDT")).toBeVisible();

  await page.getByLabel("Filter by side").selectOption("sell");
  await expect(table.getByText("BTCUSDT")).not.toBeVisible();
  await expect(table.getByText("SOLUSDT")).toBeVisible();

  await page.getByLabel("Filter by side").selectOption("all");
  await page.getByRole("tab", { name: /portfolio transactions/i }).click();
  await expect(page.getByRole("cell", { name: "ETH" })).toBeVisible();

  await page.getByRole("button", { name: /\+ add transaction/i }).click();
  await page.getByPlaceholder("0.1").fill("0.25");
  await page.getByPlaceholder("45000").fill("90000");
  await page.getByRole("button", { name: /save transaction/i }).click();
  await expect(page.getByRole("cell", { name: "BTC" })).toBeVisible();
});
