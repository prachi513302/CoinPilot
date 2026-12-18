import { test, expect } from "@playwright/test";
import { mockSocketIoIdle, seedAuthenticatedSession } from "./helpers/auth";

test.beforeEach(async ({ page }) => {
  await seedAuthenticatedSession(page);
  await mockSocketIoIdle(page);
});

test("Portfolio page supports holdings display and portfolio CRUD", async ({
  page,
}) => {
  let portfolios = [
    {
      _id: "p1",
      userId: "e2e-user-1",
      name: "Core Holdings",
      description: "Long term investments",
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    },
  ];

  await page.route("**/api/transactions/holdings", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        message: "Holdings calculated successfully.",
        data: [
          {
            symbol: "BTC",
            totalBuyQuantity: 0.1,
            totalSellQuantity: 0,
            remainingQuantity: 0.1,
            averageCost: 7000000,
            remainingCost: 700000,
            realisedPnl: 15000,
            transactionCount: 1,
            currentPrice: 7800000,
            marketValue: 780000,
            unrealisedPnl: 80000,
            unrealisedPnlPercent: 11.43,
            totalPnl: 95000,
            priceAvailable: true,
            priceUpdatedAt: "2026-12-16T00:00:00.000Z",
          },
        ],
      }),
    });
  });

  await page.route("**/api/portfolios**", async (route) => {
    const req = route.request();
    const method = req.method();
    const url = req.url();

    if (method === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: portfolios }),
      });
      return;
    }

    if (method === "POST") {
      const body = req.postDataJSON() as { name: string; description?: string };
      const created = {
        _id: `p-${Date.now()}`,
        userId: "e2e-user-1",
        name: body.name,
        description: body.description ?? "",
        createdAt: "2026-12-16T00:00:00.000Z",
        updatedAt: "2026-12-16T00:00:00.000Z",
      };
      portfolios = [created, ...portfolios];
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: created }),
      });
      return;
    }

    if (method === "PUT") {
      const id = url.split("/").pop();
      const body = req.postDataJSON() as { name: string; description?: string };
      portfolios = portfolios.map((p) =>
        p._id === id
          ? { ...p, name: body.name, description: body.description ?? "" }
          : p
      );
      const updated = portfolios.find((p) => p._id === id);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, data: updated }),
      });
      return;
    }

    if (method === "DELETE") {
      const id = url.split("/").pop();
      portfolios = portfolios.filter((p) => p._id !== id);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, message: "Deleted" }),
      });
    }
  });

  await page.goto("/portfolio");

  await expect(page.getByRole("heading", { name: "Holdings overview" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "BTC" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Core Holdings" })).toBeVisible();

  // Create new portfolio
  await page.getByRole("button", { name: /\+ add portfolio/i }).click();
  await page.getByLabel(/portfolio name/i).fill("DeFi Basket");
  await page.getByLabel(/description/i).fill("Layer 1 and DeFi");
  await page.getByRole("button", { name: /create portfolio/i }).click();
  await expect(page.getByRole("heading", { name: "DeFi Basket" })).toBeVisible();

  // Edit portfolio
  await page.getByRole("button", { name: "Edit" }).first().click();
  await page.getByLabel(/portfolio name/i).fill("DeFi Basket v2");
  await page.getByRole("button", { name: /update portfolio/i }).click();
  await expect(page.getByRole("heading", { name: "DeFi Basket v2" })).toBeVisible();

  // Delete portfolio
  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete" }).first().click();
  await expect(
    page.getByRole("heading", { name: "DeFi Basket v2" })
  ).not.toBeVisible();
});
