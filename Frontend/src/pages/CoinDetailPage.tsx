
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { Card } from "../components/ui/Card";
import { PageHeader } from "../components/ui/PageHeader";
import { StatCard } from "../components/ui/StatCard";
import { CandlestickChart } from "../components/charts/CandlestickChart";
import { AIInsights } from "../components/AIInsights";

import {
  subscribeLiveKline,
  subscribeLiveTicker,
  type LiveTicker,
} from "../services/liveMarket";

import {
  getCryptoKlines,
  getCryptoPrice,
  type Candle,
  type KlineInterval,
} from "../services/binanceService";

import {
  getAlerts,
  createAlert,
  toggleAlert,
  deleteAlert,
  getAlertHistory,
  type PriceAlert,
} from "../services/alertService";

import { calculateIndicatorsFromCandles } from "../utils/indicators";

const TIMEFRAMES: KlineInterval[] = [
  "1m", "5m", "15m", "1h", "4h", "1d", "1w",
];

const INDICATOR_PERIODS = [7, 14, 20];

const formatPrice = (price: number | null | undefined) => {
  if (price == null || !Number.isFinite(price)) return "--";

  const isSubDollar = Math.abs(price) > 0 && Math.abs(price) < 1;

  return price.toLocaleString("en-US", {
    minimumFractionDigits: isSubDollar ? 4 : 2,
    maximumFractionDigits: isSubDollar ? 6 : 2,
  });
};

const formatNumericString = (value: string) => {
  if (!value || value === "--") return "--";
  const parsed = Number(value);
  return Number.isFinite(parsed) ? formatPrice(parsed) : value;
};

const formatVolume = (value: string) => {
  if (!value || value === "--") return "--";
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return value;
  return parsed.toLocaleString("en-US", { maximumFractionDigits: 2 });
};

export function CoinDetailPage() {
  const { symbol = "" } = useParams();
  const coinSymbol = symbol.toUpperCase();
  const hasAuthToken = Boolean(localStorage.getItem("token"));

  const [candles, setCandles] = useState<Candle[]>([]);
  const [interval, setInterval] = useState<KlineInterval>("1h");

  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [apiPrice, setApiPrice] = useState<{
    symbol: string;
    value: string;
  } | null>(null);

  const [liveTicker, setLiveTicker] = useState<LiveTicker | null>(null);

  const [indicatorPeriod, setIndicatorPeriod] = useState(14);

  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [alertLoading, setAlertLoading] = useState(false);
  const [alertError, setAlertError] = useState<string | null>(null);

  const [targetPrice, setTargetPrice] = useState("");
  const [condition, setCondition] = useState<"above" | "below">("above");

  const [history, setHistory] = useState<{
    alertId: string;
    items: { triggeredPrice: number; triggeredAt: string }[];
  } | null>(null);

  // Fetch historical candles and current price.
  useEffect(() => {
    let isMounted = true;

    const fetchMarketData = async () => {
      try {
        setLoading(true);
        setError(null);

        const [candleResponse, priceResponse] = await Promise.all([
          getCryptoKlines(coinSymbol, interval, 100),
          getCryptoPrice(coinSymbol),
        ]);

        if (!isMounted) return;

        setCandles(candleResponse);
        setApiPrice({
          symbol: coinSymbol,
          value: String(priceResponse.price),
        });
      } catch (err) {
        if (isMounted) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load market data."
          );
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    if (coinSymbol) void fetchMarketData();

    return () => {
      isMounted = false;
    };
  }, [coinSymbol, interval, refreshKey]);

  // Live ticker subscription (scoped to this coin symbol).
  useEffect(() => {
    if (!coinSymbol) return;

    return subscribeLiveTicker(coinSymbol, (ticker) => {
      if (ticker) {
        setLiveTicker(ticker);
      }
    });
  }, [coinSymbol]);

  // Live candlestick subscription.
  useEffect(() => {
    if (!coinSymbol) return;

    const unsubscribe = subscribeLiveKline(
      coinSymbol,
      interval,
      (update) => {
        setCandles((previous) => {
          const index = previous.findIndex(
            (candle) => candle.openTime === update.candle.openTime
          );

          if (index !== -1) {
            return previous.map((candle, i) =>
              i === index ? update.candle : candle
            );
          }

          return [...previous, update.candle]
            .sort((a, b) => a.openTime - b.openTime)
            .slice(-100);
        });
      }
    );

    return unsubscribe;
  }, [coinSymbol, interval]);

  // Calculate technical indicators.
  let indicatorError: string | null = null;

  let indicatorValues: {
    sma: number | null;
    ema: number | null;
    rsi: number | null;
  } = {
    sma: null,
    ema: null,
    rsi: null,
  };

  if (candles.length > 0) {
    try {
      indicatorValues = calculateIndicatorsFromCandles(
        candles,
        indicatorPeriod
      );
    } catch (err) {
      indicatorError =
        err instanceof Error
          ? err.message
          : "Unable to calculate indicators.";
    }
  }

  const hasEnoughData = candles.length >= indicatorPeriod + 1;

  // Fetch alerts for the logged-in user.
  const fetchAlerts = useCallback(async () => {
    if (!localStorage.getItem("token")) {
      setAlerts([]);
      return;
    }

    try {
      setAlertLoading(true);
      setAlertError(null);

      const result = await getAlerts();

      setAlerts(
        result.filter((alert) => alert.symbol === coinSymbol)
      );
    } catch (err) {
      setAlertError(
        err instanceof Error
          ? err.message
          : "Unable to load alerts."
      );
    } finally {
      setAlertLoading(false);
    }
  }, [coinSymbol]);

  // Load initial alerts.
  useEffect(() => {
    let isMounted = true;

    const loadInitialAlerts = async () => {
      if (!localStorage.getItem("token")) {
        if (isMounted) {
          setAlerts([]);
          setAlertError(null);
        }
        return;
      }

      try {
        setAlertLoading(true);
        setAlertError(null);

        const result = await getAlerts();
        if (!isMounted) return;

        setAlerts(
          result.filter((alert) => alert.symbol === coinSymbol)
        );
      } catch (err) {
        if (isMounted) {
          setAlertError(
            err instanceof Error
              ? err.message
              : "Unable to load alerts."
          );
        }
      } finally {
        if (isMounted) setAlertLoading(false);
      }
    };

    if (coinSymbol) void loadInitialAlerts();

    return () => {
      isMounted = false;
    };
  }, [coinSymbol]);

  // Create price alert.
  const handleCreateAlert = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    const price = Number(targetPrice);

    if (!Number.isFinite(price) || price <= 0) {
      setAlertError("Enter a valid target price.");
      return;
    }

    try {
      setAlertError(null);

      await createAlert(coinSymbol, condition, price);

      setTargetPrice("");
      await fetchAlerts();
    } catch (err) {
      setAlertError(
        err instanceof Error
          ? err.message
          : "Unable to create alert."
      );
    }
  };

  // Enable or disable an alert.
  const handleToggleAlert = async (alert: PriceAlert) => {
    try {
      await toggleAlert(alert._id, !alert.isEnabled);
      await fetchAlerts();
    } catch (err) {
      setAlertError(
        err instanceof Error
          ? err.message
          : "Unable to update alert."
      );
    }
  };

  // Delete alert.
  const handleDeleteAlert = async (id: string) => {
    if (!window.confirm("Delete this price alert?")) return;

    try {
      await deleteAlert(id);
      await fetchAlerts();

      if (history?.alertId === id) {
        setHistory(null);
      }
    } catch (err) {
      setAlertError(
        err instanceof Error
          ? err.message
          : "Unable to delete alert."
      );
    }
  };

  // Fetch individual alert history.
  const handleHistory = async (id: string) => {
    try {
      const result = await getAlertHistory(id);
      setHistory({ alertId: id, items: result });
    } catch (err) {
      setAlertError(
        err instanceof Error
          ? err.message
          : "Unable to fetch alert history."
      );
    }
  };

  const activeLiveTicker =
    liveTicker && liveTicker.symbol.toUpperCase() === coinSymbol
      ? liveTicker
      : null;

  const lastPrice = activeLiveTicker
    ? activeLiveTicker.lastPrice || activeLiveTicker.price
    : apiPrice?.symbol === coinSymbol
      ? apiPrice.value
      : "--";

  const priceChange = activeLiveTicker
    ? activeLiveTicker.priceChangePercent
    : "--";

  const volume = activeLiveTicker ? activeLiveTicker.volume : "--";

  const selectedHistory =
    history && alerts.some((alert) => alert._id === history.alertId)
      ? history
      : null;

  const rsi = indicatorValues.rsi;
  const sma = indicatorValues.sma;
  const ema = indicatorValues.ema;

  const rsiStatus =
    rsi == null
      ? "Unavailable"
      : rsi >= 70
        ? "Overbought"
        : rsi <= 30
          ? "Oversold"
          : "Neutral";

  return (
    <div>
      <PageHeader
        kicker="Coin detail"
        title={coinSymbol}
        description="Live cryptocurrency market data, technical indicators and price alerts."
        actions={
          <Link className="cp-ghost-btn" to="/markets">
            Back to markets
          </Link>
        }
      />

      {/* Market statistics */}
      <div className="cp-grid stats">
        <StatCard
          label="Last price"
          value={formatNumericString(lastPrice)}
          hint={activeLiveTicker ? "Live market price" : "API price"}
        />

        <StatCard
          label="24h change"
          value={
            priceChange === "--"
              ? "--"
              : `${Number(priceChange) >= 0 ? "+" : ""}${Number(priceChange).toFixed(2)}%`
          }
          trend={
            priceChange === "--"
              ? undefined
              : Number(priceChange) >= 0
                ? "up"
                : "down"
          }
        />

        <StatCard
          label="24h volume"
          value={formatVolume(volume)}
        />

        <StatCard
          label="Chart interval"
          value={interval}
          hint="Selected candle interval"
        />
      </div>

      {/* Chart */}
      <div style={{ marginTop: 16 }}>
        <Card title="Historical Candlestick Chart">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
              flexWrap: "wrap",
              marginBottom: 16,
            }}
          >
            <div>
              <label htmlFor="timeframe">Select timeframe</label>

              <select
                id="timeframe"
                value={interval}
                onChange={(event) =>
                  setInterval(event.target.value as KlineInterval)
                }
                style={{
                  display: "block",
                  marginTop: 6,
                  padding: "8px 12px",
                  borderRadius: 6,
                }}
              >
                {TIMEFRAMES.map((timeframe) => (
                  <option key={timeframe} value={timeframe}>
                    {timeframe}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              className="cp-ghost-btn"
              onClick={() =>
                setRefreshKey((previous) => previous + 1)
              }
              disabled={loading}
            >
              {loading ? "Loading..." : "Refresh Chart"}
            </button>
          </div>

          <CandlestickChart
            data={candles}
            loading={loading}
            error={error}
            height={400}
          />
        </Card>
      </div>

      {/* Technical indicators */}
      <div style={{ marginTop: 16 }}>
        <Card title="Technical Indicators">
          <div
            style={{
              display: "flex",
              gap: 16,
              flexWrap: "wrap",
              alignItems: "end",
              marginBottom: 16,
            }}
          >
            <div>
              <label htmlFor="indicatorPeriod">
                Period (SMA / EMA / RSI)
              </label>

              <select
                id="indicatorPeriod"
                value={indicatorPeriod}
                onChange={(e) =>
                  setIndicatorPeriod(Number(e.target.value))
                }
                style={{
                  display: "block",
                  marginTop: 6,
                  padding: "8px 12px",
                  borderRadius: 6,
                }}
              >
                {INDICATOR_PERIODS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <p style={{ fontSize: 12, opacity: 0.75, margin: 0 }}>
              Calculated from the last {candles.length} closing prices (
              {interval} candles).
            </p>
          </div>

          {!hasEnoughData && !loading && candles.length > 0 && (
            <p style={{ color: "#e0a458", marginBottom: 12 }}>
              Not enough candle data for period {indicatorPeriod}. Need at
              least {indicatorPeriod + 1} candles.
            </p>
          )}

          {indicatorError && (
            <p style={{ color: "#dc6464", marginBottom: 12 }}>
              {indicatorError}
            </p>
          )}

          <div className="cp-grid stats">
            <StatCard
              label={`SMA (${indicatorPeriod})`}
              value={formatPrice(sma)}
              hint={
                sma == null
                  ? "Needs enough closing prices"
                  : "Simple Moving Average"
              }
            />

            <StatCard
              label={`EMA (${indicatorPeriod})`}
              value={formatPrice(ema)}
              hint={
                ema == null
                  ? "Needs enough closing prices"
                  : "Exponential Moving Average"
              }
            />

            <StatCard
              label={`RSI (${indicatorPeriod})`}
              value={rsi == null ? "--" : rsi.toFixed(2)}
              hint={rsiStatus}
              trend={
                rsi == null
                  ? undefined
                  : rsi >= 70
                    ? "down"
                    : rsi <= 30
                      ? "up"
                      : undefined
              }
            />
          </div>
        </Card>
      </div>

      {/* AI Insights */}
      <div style={{ marginTop: 16 }}>
        <AIInsights
          symbol={coinSymbol}
          interval={interval}
          indicatorPeriod={indicatorPeriod}
        />
      </div>

      {/* Price alerts */}
      <div style={{ marginTop: 16 }}>
        <Card title="Price Alerts">
          {!hasAuthToken ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <p style={{ margin: 0 }}>
                Sign in to create and manage price alerts for {coinSymbol}.
              </p>

              <Link className="cp-ghost-btn" to="/login">
                Sign in
              </Link>
            </div>
          ) : (
            <>
              <form
                onSubmit={handleCreateAlert}
                style={{
                  display: "flex",
                  gap: 12,
                  flexWrap: "wrap",
                  alignItems: "end",
                  marginBottom: 20,
                }}
              >
                <div>
                  <label htmlFor="condition">Condition</label>

                  <select
                    id="condition"
                    value={condition}
                    onChange={(event) =>
                      setCondition(
                        event.target.value as "above" | "below"
                      )
                    }
                    style={{
                      display: "block",
                      padding: 9,
                      marginTop: 6,
                    }}
                  >
                    <option value="above">Price goes above</option>
                    <option value="below">Price goes below</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="targetPrice">Target price</label>

                  <input
                    id="targetPrice"
                    type="number"
                    min="0.00000001"
                    step="any"
                    required
                    value={targetPrice}
                    onChange={(event) =>
                      setTargetPrice(event.target.value)
                    }
                    placeholder="Enter target price"
                    style={{
                      display: "block",
                      padding: 9,
                      marginTop: 6,
                    }}
                  />
                </div>

                <button type="submit" className="cp-ghost-btn">
                  Create Alert
                </button>
              </form>

              {alertError && (
                <p style={{ color: "#dc6464" }}>{alertError}</p>
              )}

              {alertLoading ? (
                <p>Loading alerts...</p>
              ) : alerts.length === 0 ? (
                <p>No price alerts created for {coinSymbol}.</p>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table
                    style={{
                      width: "100%",
                      borderCollapse: "collapse",
                    }}
                  >
                    <thead>
                      <tr>
                        <th align="left">Condition</th>
                        <th align="left">Target price</th>
                        <th align="left">Status</th>
                        <th align="left">Actions</th>
                      </tr>
                    </thead>

                    <tbody>
                      {alerts.map((alert) => (
                        <tr key={alert._id}>
                          <td>Price {alert.condition}</td>
                          <td>{formatPrice(alert.targetPrice)}</td>
                          <td>
                            {alert.isEnabled ? "Enabled" : "Disabled"}
                          </td>
                          <td>
                            <div
                              style={{
                                display: "flex",
                                gap: 8,
                                flexWrap: "wrap",
                              }}
                            >
                              <button
                                type="button"
                                className="cp-ghost-btn"
                                onClick={() =>
                                  void handleToggleAlert(alert)
                                }
                              >
                                {alert.isEnabled ? "Disable" : "Enable"}
                              </button>

                              <button
                                type="button"
                                className="cp-ghost-btn"
                                onClick={() =>
                                  void handleHistory(alert._id)
                                }
                              >
                                History
                              </button>

                              <button
                                type="button"
                                className="cp-ghost-btn"
                                onClick={() =>
                                  void handleDeleteAlert(alert._id)
                                }
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {selectedHistory && (
                <div style={{ marginTop: 20 }}>
                  <h3>Alert Trigger History</h3>

                  {selectedHistory.items.length === 0 ? (
                    <p>No trigger history available.</p>
                  ) : (
                    selectedHistory.items.map((item, index) => (
                      <p key={`${item.triggeredAt}-${index}`}>
                        Triggered at {formatPrice(item.triggeredPrice)}
                        {" — "}
                        {new Date(item.triggeredAt).toLocaleString()}
                      </p>
                    ))
                  )}
                </div>
              )}
            </>
          )}
        </Card>
      </div>

      {/* Analysis information */}
      <div style={{ marginTop: 16 }}>
        <Card title="Market Analysis">
          <p>
            <strong>Symbol:</strong> {coinSymbol}
          </p>

          <p>
            <strong>Selected interval:</strong> {interval}
          </p>

          <p>
            <strong>Historical candles:</strong> {candles.length}
          </p>

          <p>
            <strong>Price source:</strong>{" "}
            {activeLiveTicker
              ? "Live Binance ticker"
              : "Backend API"}
          </p>

          <p>
            <strong>Indicator period:</strong> {indicatorPeriod} candles
          </p>

          <p>
            <strong>RSI status:</strong> {rsiStatus}
          </p>

          <p>
            <strong>Active alerts:</strong>{" "}
            {hasAuthToken
              ? `${alerts.filter((alert) => alert.isEnabled).length} enabled (${alerts.length} total)`
              : "Sign in to view alerts"}
          </p>
        </Card>
      </div>
    </div>
  );
}
