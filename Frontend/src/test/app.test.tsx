import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axios, { type AxiosRequestConfig } from "axios";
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

function renderRoutes(initialPath: string) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AppRoutes />
    </MemoryRouter>
  );
}

describe("CoinPilot Frontend Week 8 Flows", () => {
  it("logs in a user and redirects to the dashboard", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/api/auth/login")) {
        return new Response(
          JSON.stringify({
            success: true,
            message: "Login successful",
            token: "jwt-123",
            user: {
              id: "u1",
              fullName: "Mahi",
              email: "mahi@gmail.com",
              role: "user",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ success: false }), { status: 404 });
    });

    vi.spyOn(axios.Axios.prototype, "request").mockResolvedValue({
      data: {
        success: true,
        data: {
          symbol: "BTCUSDT",
          lastPrice: "92000",
          priceChange: "1200",
          priceChangePercent: "1.32",
          weightedAvgPrice: "91000",
          highPrice: "93000",
          lowPrice: "90000",
          volume: "10000",
          quoteVolume: "920000000",
        },
      },
    });

    renderRoutes("/login");

    await user.type(screen.getByLabelText(/email address/i), "mahi@gmail.com");
    await user.type(
      screen.getByPlaceholderText(/enter your password/i),
      "Password123!"
    );
    await user.click(
      screen.getByRole("checkbox", { name: /terms of service/i })
    );
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    await waitFor(() => {
      expect(localStorage.getItem("token")).toBe("jwt-123");
    });
  });

  it("blocks login when Terms of Service checkbox is unchecked", async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    renderRoutes("/login");

    const termsCheckbox = screen.getByRole("checkbox", {
      name: /terms of service/i,
    });
    expect(termsCheckbox).not.toBeChecked();

    await user.type(screen.getByLabelText(/email address/i), "mahi@gmail.com");
    await user.type(
      screen.getByPlaceholderText(/enter your password/i),
      "Password123!"
    );
    await user.click(screen.getByRole("button", { name: /^sign in$/i }));

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(localStorage.getItem("token")).toBeNull();
  });

  it("loads markets page and filters symbols", async () => {
    seedAuth();
    const user = userEvent.setup();
    vi.spyOn(axios.Axios.prototype, "request").mockImplementation(
      async (config: AxiosRequestConfig) => {
        const symbol = String(config.url ?? "").split("/").pop() || "BTCUSDT";
        return {
          data: {
            success: true,
            data: {
              symbol,
              lastPrice: symbol === "BTCUSDT" ? "92000" : "3200",
              priceChange: "100",
              priceChangePercent: "2.5",
              weightedAvgPrice: "3100",
              highPrice: "93000",
              lowPrice: "3100",
              volume: "1000",
              quoteVolume: "500000000",
            },
          },
        };
      }
    );

    renderRoutes("/markets");

    expect(await screen.findByText("Bitcoin")).toBeInTheDocument();
    expect(screen.getByText("Ethereum")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/filter markets/i), "ETH");
    expect(screen.queryByText("Bitcoin")).not.toBeInTheDocument();
    expect(screen.getByText("Ethereum")).toBeInTheDocument();
  });

  it("loads watchlist and supports adding a symbol", async () => {
    seedAuth();
    const user = userEvent.setup();

    vi.spyOn(axios.Axios.prototype, "request").mockImplementation(
      async (config: AxiosRequestConfig) => {
        const method = (config.method ?? "get").toLowerCase();
        if (method === "post") {
          return { data: { success: true, data: { symbols: ["BTCUSDT"] } } };
        }
        return { data: { success: true, data: { symbols: [] } } };
      }
    );

    renderRoutes("/watchlist");

    expect(await screen.findByText(/no symbols yet/i)).toBeInTheDocument();
    await user.type(
      screen.getByPlaceholderText(/enter pair \(e\.g\. btcusdt\)/i),
      "BTCUSDT"
    );
    await user.click(screen.getByRole("button", { name: /\+ add coin/i }));

    expect(await screen.findByText("BTCUSDT")).toBeInTheDocument();
  });

  it("loads portfolio holdings and summary cards", async () => {
    seedAuth();
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/holdings")) {
        return new Response(
          JSON.stringify({
            success: true,
            message: "ok",
            data: [
              {
                symbol: "BTC",
                totalBuyQuantity: 0.01,
                totalSellQuantity: 0,
                remainingQuantity: 0.01,
                averageCost: 90200,
                remainingCost: 902,
                realisedPnl: 0,
                transactionCount: 1,
                currentPrice: 4364924,
                marketValue: 43649.25,
                unrealisedPnl: 42747.25,
                unrealisedPnlPercent: 4739.16,
                totalPnl: 42747.25,
                priceAvailable: true,
                priceUpdatedAt: "2026-12-14T00:00:00.000Z",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({
          success: true,
          message: "ok",
          data: [
            {
              _id: "p1",
              userId: "u1",
              name: "Crypto Growth Fund",
              description: "Long term",
              createdAt: "2026-12-01T00:00:00.000Z",
              updatedAt: "2026-12-01T00:00:00.000Z",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    renderRoutes("/portfolio");

    expect(await screen.findByText("Crypto Growth Fund")).toBeInTheDocument();
    expect(await screen.findByText("BTC")).toBeInTheDocument();
  });

  it("renders scanner results, applies/resets filters, inspects rules, and navigates to coin detail", async () => {
    seedAuth();
    const user = userEvent.setup();
    const calls: Array<{ url: string; params?: Record<string, unknown> }> = [];

    vi.spyOn(axios.Axios.prototype, "request").mockImplementation(
      async (config: AxiosRequestConfig) => {
        const target = String(config.url ?? "");
        calls.push({
          url: target,
          params: config.params as Record<string, unknown> | undefined,
        });

        if (target.includes("/scanner")) {
          return {
            data: {
              success: true,
              message: "ok",
              data: {
                results: [
                  {
                    symbol: "BTCUSDT",
                    name: "Bitcoin",
                    matched: true,
                    currentPrice: 92000,
                    previousPrice: 88000,
                    priceChangePercent: 4.55,
                    volume: 1380000000,
                    volumeUnit: "USDT_QUOTE",
                    direction: "bullish",
                    indicators: {
                      interval: "1h",
                      ema9: 91200,
                      ema21: 90800,
                      prevEma9: 90700,
                      prevEma21: 90750,
                      sma20: 90500,
                      rsi14: 61.4,
                      candleCount: 100,
                      candleTime: 1797220800000,
                    },
                    signals: [
                      {
                        rule: "percentage_move",
                        matched: true,
                        status: "ok",
                        actualValue: 4.55,
                        threshold: 4,
                        direction: "bullish",
                        explanation:
                          "Price moved +4.55% (bullish), meeting bullish >= 4% threshold.",
                      },
                      {
                        rule: "volume_threshold",
                        matched: true,
                        status: "ok",
                        actualValue: 1380000000,
                        threshold: 1000000,
                        unit: "USDT_QUOTE",
                        explanation: "24h USDT quote volume meets threshold.",
                      },
                      {
                        rule: "ema_crossover",
                        matched: true,
                        status: "ok",
                        actualValue: "bullish",
                        threshold: "bullish",
                        direction: "bullish",
                        explanation: "Bullish EMA 9/21 crossover confirmed.",
                      },
                    ],
                    matchedRules: [
                      "percentage_move",
                      "volume_threshold",
                      "ema_crossover",
                    ],
                    evaluatedAt: "2026-12-14T05:00:00.000Z",
                    dataUpdatedAt: "2026-12-14T05:00:00.000Z",
                  },
                ],
                totalEvaluated: 10,
                totalMatched: 1,
                filters: {
                  minChangePercent: 0,
                  direction: "all",
                  minVolume: 0,
                  crossover: "any",
                  interval: "1h",
                  onlyMatched: false,
                  limit: 50,
                },
                volumeUnit: "USDT_QUOTE",
                feedStatus: {
                  connected: true,
                  stale: false,
                  reconnectAttempts: 0,
                  lastMessageAt: "2026-12-14T05:00:00.000Z",
                  lastError: null,
                },
                evaluatedAt: "2026-12-14T05:00:00.000Z",
              },
            },
          };
        }

        if (target.includes("/klines/")) {
          return {
            data: {
              success: true,
              data: [
                {
                  openTime: 1797217200000,
                  open: 91000,
                  high: 92200,
                  low: 90800,
                  close: 92000,
                  volume: 1000,
                  closeTime: 1797220799999,
                  quoteAssetVolume: 92000000,
                  numberOfTrades: 10,
                  takerBuyBaseVolume: 500,
                  takerBuyQuoteVolume: 46000000,
                },
              ],
            },
          };
        }

        if (target.includes("/price/")) {
          return {
            data: {
              success: true,
              data: { symbol: "BTCUSDT", price: "92000" },
            },
          };
        }

        if (target.includes("/alerts")) {
          return { data: { success: true, data: [] } };
        }

        return { data: { success: true, data: {} } };
      }
    );

    renderRoutes("/scanner");

    expect(await screen.findByText("BTCUSDT")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /inspect/i }));
    expect(
      await screen.findByText(/bullish ema 9\/21 crossover confirmed/i)
    ).toBeInTheDocument();

    const minChange = screen.getByLabelText(/minimum percentage movement/i);
    await user.clear(minChange);
    await user.type(minChange, "4");
    await user.selectOptions(
      screen.getByLabelText(/direction filter/i),
      "bullish"
    );
    await user.click(screen.getByRole("button", { name: /apply filters/i }));

    await waitFor(() => {
      expect(
        calls.some(
          (c) =>
            c.url.includes("/scanner") &&
            c.params?.minChangePercent === 4 &&
            c.params?.direction === "bullish"
        )
      ).toBe(true);
    });

    await user.click(screen.getByRole("button", { name: /reset filters/i }));
    expect(screen.getByLabelText(/minimum percentage movement/i)).toHaveValue(
      0
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /reset filters/i })
      ).toBeEnabled();
    });

    // Changing draft filters without applying and clicking Reset should not stick in loading state
    await user.clear(minChange);
    await user.type(minChange, "7");
    await user.selectOptions(
      screen.getByLabelText(/direction filter/i),
      "bearish"
    );
    await user.click(screen.getByRole("button", { name: /reset filters/i }));
    expect(screen.getByLabelText(/minimum percentage movement/i)).toHaveValue(
      0
    );
    expect(screen.getByLabelText(/direction filter/i)).toHaveValue("all");
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /refresh scan/i })
      ).toBeEnabled();
      expect(
        screen.getByRole("button", { name: /reset filters/i })
      ).toBeEnabled();
    });

    await user.click(screen.getByRole("link", { name: /details/i }));
    expect(
      await screen.findByRole("heading", { name: /btcusdt/i })
    ).toBeInTheDocument();
  });

  it("displays scanner error state when API fails", async () => {
    seedAuth();
    vi.spyOn(axios.Axios.prototype, "request").mockRejectedValue(
      new Error("Scanner backend unreachable")
    );

    renderRoutes("/scanner");

    expect(
      await screen.findByText(/scanner backend unreachable/i)
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("renders the Bitcoin cryptocurrency poster on login and register pages", () => {
    const loginView = renderRoutes("/login");
    expect(screen.getByText("Welcome Back!")).toBeInTheDocument();
    expect(screen.getByText("Track • Analyze • Trade")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /3d gold bitcoin coin/i })
    ).toBeInTheDocument();
    loginView.unmount();

    renderRoutes("/register");
    expect(screen.getByText("Join CoinPilot!")).toBeInTheDocument();
    expect(screen.getByText("Track • Analyze • Trade")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /3d gold bitcoin coin/i })
    ).toBeInTheDocument();
  });

  it("renders real Binance digital currency icons on the dashboard", async () => {
    seedAuth();
    vi.spyOn(axios.Axios.prototype, "request").mockImplementation(
      async (config: AxiosRequestConfig) => {
        const symbol = String(config.url ?? "").split("/").pop() || "BTCUSDT";
        return {
          data: {
            success: true,
            data: {
              symbol,
              lastPrice: symbol === "BTCUSDT" ? "92000" : "3200",
              priceChange: "100",
              priceChangePercent: "2.5",
              weightedAvgPrice: "3100",
              highPrice: "93000",
              lowPrice: "3100",
              volume: "1000",
              quoteVolume: "500000000",
              bidPrice: "91990",
              askPrice: "92010",
              count: 1500,
            },
          },
        };
      }
    );

    renderRoutes("/");

    await waitFor(() => {
      const btcLogos = screen.getAllByRole("img", {
        name: /bitcoin logo/i,
      });
      expect(btcLogos.length).toBeGreaterThanOrEqual(2);
      expect(btcLogos[0]).toHaveAttribute(
        "src",
        "https://cdn.jsdelivr.net/gh/vadimmalykhin/binance-icons/crypto/btc.svg"
      );
      expect(btcLogos[1]).toHaveAttribute(
        "src",
        "https://cdn.jsdelivr.net/gh/vadimmalykhin/binance-icons/crypto/btc.svg"
      );
    });

    const ethLogos = screen.getAllByRole("img", { name: /ethereum logo/i });
    expect(ethLogos.length).toBeGreaterThanOrEqual(2);
    expect(ethLogos[0]).toHaveAttribute(
      "src",
      "https://cdn.jsdelivr.net/gh/vadimmalykhin/binance-icons/crypto/eth.svg"
    );

    expect(
      screen.getByRole("button", { name: /refresh data/i })
    ).toHaveClass("cp-primary-btn");
  });
});
