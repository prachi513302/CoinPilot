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

function makeContext(symbol: string, timeframe = "1h") {
  return {
    symbol,
    timeframe,
    generatedAt: "2026-12-15T05:00:00.000Z",
    source: "binance-rest" as const,
    metrics: {
      firstClose: symbol === "BTCUSDT" ? 90000 : 3000,
      latestClose: symbol === "BTCUSDT" ? 92000 : 3150,
      highestPrice: symbol === "BTCUSDT" ? 93000 : 3250,
      lowestPrice: symbol === "BTCUSDT" ? 89000 : 2950,
      totalVolume: symbol === "BTCUSDT" ? 12500 : 84000,
      percentageChange: symbol === "BTCUSDT" ? 2.22 : 5.0,
    },
    indicators: {
      sma: symbol === "BTCUSDT" ? 91100 : 3080,
      ema: symbol === "BTCUSDT" ? 91400 : 3100,
      rsi: symbol === "BTCUSDT" ? 58.2 : 63.4,
    },
    dataQuality: {
      isValid: true,
      warnings: [],
    },
    candleCount: 99,
    recentCandles: [],
    contextWarnings: [],
    instructions: [],
  };
}

describe("CoinPilot Frontend Week 10 AI Reports & Navigation", () => {
  it("renders Week 10 sidebar navigation links", () => {
    seedAuth();
    renderRoutes("/explain");

    expect(
      screen.getByRole("link", { name: /coin explanation/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /coin comparison/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /daily market summary/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /saved reports/i })
    ).toBeInTheDocument();
  });

  it("generates a coin explanation and saves it on demand", async () => {
    seedAuth();
    const user = userEvent.setup();
    const calls: string[] = [];

    vi.spyOn(axios.Axios.prototype, "request").mockImplementation(
      async (config: AxiosRequestConfig) => {
        const url = String(config.url ?? "");
        calls.push(url);

        if (url.endsWith("/ai/generate")) {
          return {
            data: {
              success: true,
              message: "ok",
              data: {
                status: "accepted",
                symbol: "BTCUSDT",
                interval: "1h",
                task: "market-explanation",
                provider: "google-gemini",
                model: "gemini-3-flash-preview",
                response: "Bitcoin closed at $92,000 (+2.22%) on the 1h timeframe.",
                context: makeContext("BTCUSDT", "1h"),
                generatedAt: "2026-12-15T05:00:00.000Z",
                warnings: [],
              },
            },
          };
        }

        if (url.endsWith("/reports")) {
          return {
            data: {
              success: true,
              message: "saved",
              data: {
                _id: "rep-123",
                userId: "u1",
                reportType: "coin-explanation",
                symbols: ["BTCUSDT"],
                timeframe: "1h",
                indicatorPeriod: 14,
                marketDataSnapshot: {},
                metricsAndIndicators: [],
                aiResponse: "Bitcoin closed at $92,000 (+2.22%) on the 1h timeframe.",
                provider: "google-gemini",
                modelName: "gemini-3-flash-preview",
                generatedAt: "2026-12-15T05:00:00.000Z",
                warnings: [],
                createdAt: "2026-12-15T05:01:00.000Z",
                updatedAt: "2026-12-15T05:01:00.000Z",
              },
            },
          };
        }

        return { data: { success: true, data: {} } };
      }
    );

    renderRoutes("/explain");

    await user.click(
      screen.getByRole("button", { name: /generate explanation/i })
    );

    expect(
      await screen.findByText(/bitcoin closed at \$92,000/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/google-gemini · gemini-3-flash-preview/i)).toBeInTheDocument();
    expect(calls.some((u) => u.endsWith("/reports"))).toBe(false);

    await user.click(screen.getByRole("button", { name: /save report/i }));
    expect(
      await screen.findByRole("link", { name: /open saved report/i })
    ).toHaveAttribute("href", "/reports/rep-123");
  });

  it("displays Coin Explanation AI values in Indian Rupees (INR) when converted", async () => {
    seedAuth();
    const user = userEvent.setup();
    let savedPayload: Record<string, unknown> | null = null;

    vi.spyOn(axios.Axios.prototype, "request").mockImplementation(
      async (config: AxiosRequestConfig) => {
        const url = String(config.url ?? "");

        if (url.endsWith("/ai/generate")) {
          return {
            data: {
              success: true,
              message: "ok",
              data: {
                status: "accepted",
                symbol: "BTCUSDT",
                interval: "1h",
                task: "market-explanation",
                provider: "google-gemini",
                model: "gemini-3-flash-preview",
                response: "Bitcoin closed at ₹78,20,000.00 (+2.22%) on the 1h timeframe.",
                context: {
                  ...makeContext("BTCUSDT", "1h"),
                  currency: "INR",
                  usdtInrRate: 85,
                  metrics: {
                    firstClose: 7650000,
                    latestClose: 7820000,
                    highestPrice: 7905000,
                    lowestPrice: 7565000,
                    totalVolume: 12500,
                    percentageChange: 2.22,
                  },
                  indicators: {
                    sma: 7743500,
                    ema: 7769000,
                    rsi: 58.2,
                  },
                },
                generatedAt: "2026-12-15T05:00:00.000Z",
                warnings: [],
              },
            },
          };
        }

        if (url.endsWith("/reports")) {
          savedPayload = config.data as Record<string, unknown>;
          return {
            data: {
              success: true,
              message: "saved",
              data: {
                _id: "rep-inr-1",
                userId: "u1",
                reportType: "coin-explanation",
                symbols: ["BTCUSDT"],
                timeframe: "1h",
                indicatorPeriod: 14,
                marketDataSnapshot: {},
                metricsAndIndicators: [],
                aiResponse: "Bitcoin closed at ₹78,20,000.00 (+2.22%) on the 1h timeframe.",
                provider: "google-gemini",
                modelName: "gemini-3-flash-preview",
                generatedAt: "2026-12-15T05:00:00.000Z",
                warnings: [],
                createdAt: "2026-12-15T05:01:00.000Z",
                updatedAt: "2026-12-15T05:01:00.000Z",
              },
            },
          };
        }

        return { data: { success: true, data: {} } };
      }
    );

    renderRoutes("/explain");

    await user.click(
      screen.getByRole("button", { name: /generate explanation/i })
    );

    expect(
      await screen.findByText(/bitcoin closed at ₹78,20,000\.00/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/INR \(₹\)/)).toBeInTheDocument();
    expect(screen.getByText(/1 USDT = ₹85\.00/)).toBeInTheDocument();
    expect(screen.getByText("₹76,50,000.00")).toBeInTheDocument();
    expect(screen.getByText("₹78,20,000.00")).toBeInTheDocument();
    expect(screen.getByText("₹79,05,000.00")).toBeInTheDocument();
    expect(screen.getByText("₹75,65,000.00")).toBeInTheDocument();
    expect(screen.getByText("₹77,43,500.00")).toBeInTheDocument();
    expect(screen.getByText("₹77,69,000.00")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /save report/i }));
    await screen.findByRole("link", { name: /open saved report/i });
    expect(
      (savedPayload as { marketDataSnapshot?: { currency?: string } } | null)
        ?.marketDataSnapshot?.currency
    ).toBe("INR");
  });

  it("compares two coins on the same timeframe and blocks identical coin selection", async () => {
    seedAuth();
    const user = userEvent.setup();

    vi.spyOn(axios.Axios.prototype, "request").mockResolvedValue({
      data: {
        success: true,
        message: "ok",
        data: {
          status: "accepted",
          timeframe: "4h",
          indicatorPeriod: 14,
          provider: "google-gemini",
          model: "gemini-3-flash-preview",
          response: "BTCUSDT rose 2.22% while ETHUSDT rose 5.00% over the 4h window.",
          context: {
            timeframe: "4h",
            indicatorPeriod: 14,
            generatedAt: "2026-12-15T05:00:00.000Z",
            source: "binance-rest",
            assets: [makeContext("BTCUSDT", "4h"), makeContext("ETHUSDT", "4h")],
            hasSufficientData: true,
            insufficientReasons: [],
            contextWarnings: [],
            instructions: [],
          },
          generatedAt: "2026-12-15T05:00:00.000Z",
          warnings: [],
        },
      },
    });

    renderRoutes("/compare");

    await user.selectOptions(screen.getByLabelText(/first cryptocurrency/i), "BTCUSDT");
    await user.selectOptions(screen.getByLabelText(/second cryptocurrency/i), "BTCUSDT");
    expect(screen.getByRole("button", { name: /compare coins/i })).toBeDisabled();
    expect(
      screen.getByText(/select two different cryptocurrencies to enable comparison/i)
    ).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/second cryptocurrency/i), "ETHUSDT");
    await user.selectOptions(screen.getByLabelText(/shared timeframe/i), "4h");
    await user.click(screen.getByRole("button", { name: /compare coins/i }));

    expect(
      await screen.findByText(/metric comparison \(4h\)/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/\$92,000\.00/)).toBeInTheDocument();
    expect(screen.getByText(/\$3,150\.00/)).toBeInTheDocument();
  });

  it("generates an on-demand daily market summary with sample coverage", async () => {
    seedAuth();
    const user = userEvent.setup();

    vi.spyOn(axios.Axios.prototype, "request").mockResolvedValue({
      data: {
        success: true,
        message: "ok",
        data: {
          status: "accepted",
          timeframe: "1d",
          reportingPeriod: "Last 100 completed 1-day candles",
          indicatorPeriod: 14,
          provider: "google-gemini",
          model: "gemini-3-flash-preview",
          response: "Sample summary across BTCUSDT (ETHUSDT excluded due to missing data).",
          context: {
            timeframe: "1d",
            reportingPeriod: "Last 100 completed 1-day candles",
            indicatorPeriod: 14,
            generatedAt: "2026-12-15T05:00:00.000Z",
            source: "binance-rest",
            assets: [makeContext("BTCUSDT", "1d")],
            sampleCoverage: {
              selectedCount: 2,
              processedCount: 1,
              insufficientOrMissingCount: 1,
              selectedSymbols: ["BTCUSDT", "ETHUSDT"],
              includedSymbols: ["BTCUSDT"],
              excludedAssets: [
                { symbol: "ETHUSDT", reason: "Insufficient completed candles" },
              ],
              isPartialSample: true,
              coverageNote:
                "This report summarizes 1 of 2 selected asset(s) (BTCUSDT). It reflects only the selected sample and must not be interpreted as the entire cryptocurrency market.",
            },
            contextWarnings: ["1 selected asset(s) excluded due to missing or insufficient data."],
            instructions: [],
          },
          generatedAt: "2026-12-15T05:00:00.000Z",
          warnings: ["1 selected asset(s) excluded due to missing or insufficient data."],
        },
      },
    });

    renderRoutes("/daily-summary");

    await user.click(
      screen.getByRole("button", { name: /generate daily summary/i })
    );

    expect(
      await screen.findByText(/sample summary across btcusdt/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/must not be interpreted as the entire cryptocurrency market/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/ethusdt: insufficient completed candles/i)).toBeInTheDocument();
  });

  it("lists saved reports and opens a stored snapshot without calling AI generation", async () => {
    seedAuth();
    const user = userEvent.setup();
    const calledUrls: string[] = [];

    const storedReport = {
      _id: "rep-999",
      userId: "u1",
      reportType: "coin-explanation",
      symbols: ["BTCUSDT"],
      timeframe: "1h",
      indicatorPeriod: 14,
      marketDataSnapshot: {
        source: "binance-rest",
        candleCount: 99,
      },
      metricsAndIndicators: [
        {
          symbol: "BTCUSDT",
          candleCount: 99,
          metrics: makeContext("BTCUSDT", "1h").metrics,
          indicators: makeContext("BTCUSDT", "1h").indicators,
        },
      ],
      aiResponse: "Preserved snapshot explanation for BTCUSDT.",
      provider: "google-gemini",
      modelName: "gemini-3-flash-preview",
      generatedAt: "2026-12-15T04:00:00.000Z",
      warnings: [],
      createdAt: "2026-12-15T04:01:00.000Z",
      updatedAt: "2026-12-15T04:01:00.000Z",
    };

    vi.spyOn(axios.Axios.prototype, "request").mockImplementation(
      async (config: AxiosRequestConfig) => {
        const url = String(config.url ?? "");
        calledUrls.push(url);

        if (url.endsWith("/reports/rep-999")) {
          return { data: { success: true, message: "ok", data: storedReport } };
        }

        if (url.endsWith("/reports")) {
          return { data: { success: true, message: "ok", data: [storedReport] } };
        }

        return { data: { success: true, data: {} } };
      }
    );

    renderRoutes("/reports");

    const openLink = await screen.findByRole("link", { name: /open report/i });
    await user.click(openLink);

    expect(
      await screen.findByText(/preserved snapshot explanation for btcusdt/i)
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(calledUrls.some((u) => u.includes("/ai/"))).toBe(false);
    });
  });
});
