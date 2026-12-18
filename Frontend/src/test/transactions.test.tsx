import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../App";

function seedAuth() {
  localStorage.setItem("token", "test-jwt-token");
  localStorage.setItem(
    "user",
    JSON.stringify({
      id: "u1",
      fullName: "Mahi",
      email: "mahi@gmail.com",
      role: "user",
    })
  );
}

describe("TransactionHistoryPage", () => {
  it("renders paper trades, supports filtering, and manages portfolio transactions", async () => {
    seedAuth();
    const user = userEvent.setup();

    let transactions = [
      {
        _id: "tx-1",
        userId: "u1",
        portfolioId: "p1",
        symbol: "ETH",
        side: "buy" as const,
        quantity: 2,
        price: 3000,
        fee: 5,
        transactedAt: "2026-12-14T10:00:00.000Z",
        createdAt: "2026-12-14T10:00:00.000Z",
        updatedAt: "2026-12-14T10:00:00.000Z",
      },
    ];

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();

      if (url.endsWith("/paper-trading/wallet")) {
        return new Response(
          JSON.stringify({
            success: true,
            message: "ok",
            wallet: {
              _id: "w1",
              userId: "u1",
              balance: 9500,
              positions: [
                { symbol: "BTCUSDT", quantity: 0.01, averageBuyPrice: 50000 },
              ],
              createdAt: "2026-12-14T00:00:00.000Z",
              updatedAt: "2026-12-14T00:00:00.000Z",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.includes("/paper-trading/history")) {
        return new Response(
          JSON.stringify({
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
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.endsWith("/portfolios")) {
        return new Response(
          JSON.stringify({
            success: true,
            message: "ok",
            data: [
              {
                _id: "p1",
                userId: "u1",
                name: "Main Crypto Portfolio",
                createdAt: "2026-12-01T00:00:00.000Z",
                updatedAt: "2026-12-01T00:00:00.000Z",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.endsWith("/transactions") && method === "GET") {
        return new Response(
          JSON.stringify({
            success: true,
            message: "ok",
            data: transactions,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.endsWith("/transactions") && method === "POST") {
        const body = JSON.parse(String(init?.body ?? "{}"));
        const created = {
          _id: "tx-2",
          userId: "u1",
          portfolioId: body.portfolioId,
          symbol: body.symbol,
          side: body.side,
          quantity: body.quantity,
          price: body.price,
          fee: body.fee ?? 0,
          transactedAt: "2026-12-15T11:00:00.000Z",
          createdAt: "2026-12-15T11:00:00.000Z",
          updatedAt: "2026-12-15T11:00:00.000Z",
        };
        transactions = [created, ...transactions];
        return new Response(
          JSON.stringify({
            success: true,
            message: "Transaction added successfully.",
            data: created,
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.includes("/transactions/tx-1") && method === "DELETE") {
        transactions = transactions.filter((t) => t._id !== "tx-1");
        return new Response(
          JSON.stringify({ success: true, message: "Deleted" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response(JSON.stringify({ success: false }), { status: 404 });
    });

    render(
      <MemoryRouter initialEntries={["/transactions"]}>
        <AppRoutes />
      </MemoryRouter>
    );

    expect(
      screen.getByRole("link", { name: /transaction history/i })
    ).toBeInTheDocument();
    expect(
      (await screen.findAllByText("9,500.00 USDT")).length
    ).toBeGreaterThan(0);
    expect(screen.getByText("BTCUSDT")).toBeInTheDocument();
    expect(screen.getByText("SOLUSDT")).toBeInTheDocument();
    expect(screen.getAllByText("+125.50 USDT").length).toBeGreaterThan(0);

    // Filter paper trades by side
    await user.selectOptions(screen.getByLabelText(/filter by side/i), "sell");
    expect(screen.queryByText("BTCUSDT")).not.toBeInTheDocument();
    expect(screen.getByText("SOLUSDT")).toBeInTheDocument();

    // Reset filter and switch to Portfolio Transactions tab
    await user.selectOptions(screen.getByLabelText(/filter by side/i), "all");
    await user.click(
      screen.getByRole("tab", { name: /portfolio transactions/i })
    );

    expect(await screen.findByText("ETH")).toBeInTheDocument();
    expect(
      screen.getByRole("cell", { name: "Main Crypto Portfolio" })
    ).toBeInTheDocument();

    // Add a new portfolio transaction
    await user.click(
      screen.getByRole("button", { name: /\+ add transaction/i })
    );
    await user.type(screen.getByPlaceholderText("0.1"), "0.5");
    await user.type(screen.getByPlaceholderText("45000"), "46000");
    await user.click(
      screen.getByRole("button", { name: /save transaction/i })
    );
    expect(await screen.findByText("BTC")).toBeInTheDocument();

    // Delete existing portfolio transaction
    const deleteButtons = screen.getAllByRole("button", { name: /^delete$/i });
    await user.click(deleteButtons[deleteButtons.length - 1]);
    await waitFor(() => {
      expect(screen.queryByText("ETH")).not.toBeInTheDocument();
    });
  });
});
