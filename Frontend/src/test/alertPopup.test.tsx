import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { AlertPopup } from "../components/pop/AlertPopup";
import type { AlertTriggered } from "../services/liveMarket";

let triggerAlertCallback: ((alert: AlertTriggered) => void) | null = null;

vi.mock("../services/liveMarket", () => ({
  subscribeAlertTriggered: (listener: (alert: AlertTriggered) => void) => {
    triggerAlertCallback = listener;
    return () => {
      triggerAlertCallback = null;
    };
  },
  subscribeLiveMarket: () => () => {},
  resetLiveMarketSocket: vi.fn(),
  useLiveMarket: () => ({ livePrices: [], liveStatus: "disconnected" }),
}));

describe("AlertPopup Buy, Sell, and Close controls", () => {
  it("opens Buy modal, Sell modal, and closes the alert dialog", async () => {
    localStorage.setItem("token", "test-jwt-token");
    const user = userEvent.setup();

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/paper-trading/wallet")) {
        return new Response(
          JSON.stringify({
            success: true,
            message: "ok",
            wallet: {
              _id: "w1",
              userId: "u1",
              balance: 10000,
              positions: [
                { symbol: "BTCUSDT", quantity: 0.25, averageBuyPrice: 44000 },
              ],
              createdAt: "2026-12-15T00:00:00.000Z",
              updatedAt: "2026-12-15T00:00:00.000Z",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response(JSON.stringify({ success: false }), { status: 404 });
    });

    render(
      <MemoryRouter initialEntries={["/"]}>
        <AlertPopup />
      </MemoryRouter>
    );

    act(() => {
      triggerAlertCallback?.({
        alertId: "a1",
        symbol: "BTCUSDT",
        condition: "above",
        targetPrice: 45490,
        triggeredPrice: 45497.57,
        triggeredAt: "2026-12-15T12:05:33.000Z",
        message: "Price alert triggered",
      });
    });

    expect(
      await screen.findByRole("heading", { name: /price alert triggered/i })
    ).toBeInTheDocument();

    // Open Buy modal
    await user.click(screen.getByRole("button", { name: /^buy btcusdt$/i }));
    expect(
      await screen.findByRole("heading", { name: /^buy btcusdt$/i })
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(/10,000\.00 usdt/i)).toBeInTheDocument();
    });

    // Close Buy modal
    await user.click(
      screen.getByRole("button", { name: /close paper trading modal/i })
    );
    expect(
      screen.queryByRole("heading", { name: /^buy btcusdt$/i })
    ).not.toBeInTheDocument();

    // Open Sell modal
    await user.click(screen.getByRole("button", { name: /^sell btcusdt$/i }));
    expect(
      await screen.findByRole("heading", { name: /^sell btcusdt$/i })
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText(/0\.25 btc/i)).toBeInTheDocument();
    });

    // Close Sell modal
    await user.click(
      screen.getByRole("button", { name: /close paper trading modal/i })
    );
    expect(
      screen.queryByRole("heading", { name: /^sell btcusdt$/i })
    ).not.toBeInTheDocument();

    // Close alert dialog box
    await user.click(screen.getByRole("button", { name: /^close$/i }));
    expect(
      screen.queryByRole("heading", { name: /price alert triggered/i })
    ).not.toBeInTheDocument();
  });
});
