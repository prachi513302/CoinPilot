import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { LoadingState } from "../components/ui/LoadingState";
import { MarkdownContent } from "../components/ui/MarkdownContent";
import { PageHeader } from "../components/ui/PageHeader";
import { SaveReportButton } from "../components/SaveReportButton";
import { StatCard } from "../components/ui/StatCard";
import { formatINRValue } from "../utils/currency";
import {
  AI_TIMEFRAMES,
  INDICATOR_PERIOD_OPTIONS,
  SUPPORTED_COINS,
  formatCurrencyValue,
  formatNumericMetric,
  formatPercentageValue,
  formatTimestamp,
  formatVolumeValue,
  getCoinDisplayName,
} from "../data/supportedCoins";
import {
  generateAIInsights,
  type GeneratedAIInsights,
} from "../services/aiService";
import type { KlineInterval } from "../services/binanceService";
import { buildExplanationReportInput } from "../services/reportService";

export function CoinExplanationPage() {
  const hasAuthToken = Boolean(localStorage.getItem("token"));

  const [symbol, setSymbol] = useState<string>("BTCUSDT");
  const [interval, setInterval] = useState<KlineInterval>("1h");
  const [indicatorPeriod, setIndicatorPeriod] = useState<number>(14);

  const [result, setResult] = useState<GeneratedAIInsights | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();

    if (!hasAuthToken) {
      setError("Please sign in to generate AI coin explanations.");
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const generated = await generateAIInsights(
        symbol,
        interval,
        "market-explanation",
        indicatorPeriod
      );
      setResult(generated);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to generate AI coin explanation."
      );
    } finally {
      setLoading(false);
    }
  };

  const context = result?.context;
  const isINR = context?.currency === "INR";
  const formatPriceValue = (value: number | null | undefined) =>
    isINR ? formatINRValue(value) : formatCurrencyValue(value);
  const allWarnings = result
    ? Array.from(new Set([...result.warnings, ...(context?.contextWarnings ?? [])]))
    : [];

  return (
    <div className="cp-page-stack">
      <PageHeader
        title="Coin Explanation"
        description="Generate a concise, data-grounded AI explanation of price metrics, trading volume, and SMA/EMA/RSI indicators for a single cryptocurrency."
        actions={
          <Link className="cp-ghost-btn" to={`/markets/${symbol}`}>
            View {symbol} Chart
          </Link>
        }
      />

      {!hasAuthToken && (
        <div className="cp-demo-banner" role="status">
          <strong>Authentication required:</strong>{" "}
          <Link to="/login" className="cp-inline-link">
            Sign in
          </Link>{" "}
          to generate AI coin explanations.
        </div>
      )}

      <Card title="Select Cryptocurrency and Timeframe">
        <form className="cp-scanner-filters" onSubmit={handleGenerate}>
          <div className="cp-filter-field">
            <label htmlFor="explain-symbol">Cryptocurrency</label>
            <select
              id="explain-symbol"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
            >
              {SUPPORTED_COINS.map((coin) => (
                <option key={coin.symbol} value={coin.symbol}>
                  {coin.name} ({coin.symbol})
                </option>
              ))}
            </select>
          </div>

          <div className="cp-filter-field">
            <label htmlFor="explain-interval">Timeframe</label>
            <select
              id="explain-interval"
              value={interval}
              onChange={(e) => setInterval(e.target.value as KlineInterval)}
            >
              {AI_TIMEFRAMES.map((tf) => (
                <option key={tf.value} value={tf.value}>
                  {tf.label}
                </option>
              ))}
            </select>
          </div>

          <div className="cp-filter-field">
            <label htmlFor="explain-period">Indicator Period</label>
            <select
              id="explain-period"
              value={indicatorPeriod}
              onChange={(e) => setIndicatorPeriod(Number(e.target.value))}
            >
              {INDICATOR_PERIOD_OPTIONS.map((period) => (
                <option key={period} value={period}>
                  {period} candles
                </option>
              ))}
            </select>
          </div>

          <div className="cp-filter-actions">
            <button
              type="submit"
              className="cp-primary-btn"
              disabled={loading || !hasAuthToken}
            >
              {loading ? "Generating..." : "Generate Explanation"}
            </button>
          </div>
        </form>
      </Card>

      {loading && (
        <Card>
          <LoadingState message={`Fetching ${symbol} (${interval}) Binance data and generating AI explanation...`} />
        </Card>
      )}

      {!loading && error && (
        <Card>
          <ErrorState
            title="Explanation unavailable"
            message={error}
            onRetry={hasAuthToken ? () => void handleGenerate() : undefined}
          />
        </Card>
      )}

      {!loading && !error && !result && (
        <Card>
          <EmptyState
            title="No coin explanation generated yet"
            message="Choose a cryptocurrency, timeframe, and indicator period above, then click Generate Explanation."
          />
        </Card>
      )}

      {!loading && result && context && (
        <>
          <Card
            title={`${getCoinDisplayName(result.symbol)} — ${result.interval} Explanation`}
            actions={
              <div className="cp-filter-actions" style={{ alignItems: "center" }}>
                <span className="cp-badge">
                  {result.provider} · {result.model}
                </span>
                <SaveReportButton
                  resetKey={`${result.symbol}-${result.interval}-${result.generatedAt}`}
                  buildInput={() =>
                    buildExplanationReportInput(result, indicatorPeriod)
                  }
                />
              </div>
            }
          >
            <div className="cp-meta-bar">
              <span>
                <strong>Symbol:</strong> {context.symbol}
              </span>
              <span>
                <strong>Timeframe:</strong> {context.timeframe}
              </span>
              <span>
                <strong>Closed Candles:</strong> {context.candleCount}
              </span>
              <span>
                <strong>Currency:</strong> {isINR ? "INR (₹)" : "USD (USDT)"}
              </span>
              {isINR && context.usdtInrRate ? (
                <span>
                  <strong>Rate:</strong> 1 USDT ={" "}
                  {formatINRValue(context.usdtInrRate)}
                </span>
              ) : null}
              <span>
                <strong>Generated:</strong> {formatTimestamp(result.generatedAt)}
              </span>
            </div>

            <div className="cp-ai-box">
              <MarkdownContent content={result.response} />
            </div>

            <p className="cp-disclaimer">
              Educational summary grounded only in supplied Binance historical
              market data. Not a future price prediction or personalized
              investment recommendation.
            </p>
          </Card>

          <div className="cp-grid stats">
            <StatCard
              label="First Close"
              value={formatPriceValue(context.metrics.firstClose)}
            />
            <StatCard
              label="Latest Close"
              value={formatPriceValue(context.metrics.latestClose)}
            />
            <StatCard
              label="Percentage Change"
              value={formatPercentageValue(context.metrics.percentageChange)}
              trend={
                context.metrics.percentageChange === null
                  ? undefined
                  : context.metrics.percentageChange >= 0
                    ? "up"
                    : "down"
              }
            />
            <StatCard
              label="Total Volume"
              value={formatVolumeValue(context.metrics.totalVolume)}
              hint="Base asset volume"
            />
          </div>

          <div className="cp-grid stats">
            <StatCard
              label="Highest Price"
              value={formatPriceValue(context.metrics.highestPrice)}
            />
            <StatCard
              label="Lowest Price"
              value={formatPriceValue(context.metrics.lowestPrice)}
            />
            <StatCard
              label={`SMA (${indicatorPeriod})`}
              value={
                context.indicators.sma === null
                  ? "Unavailable"
                  : formatPriceValue(context.indicators.sma)
              }
              hint={
                context.indicators.sma === null
                  ? "Insufficient closed candles"
                  : "Simple Moving Average"
              }
            />
            <StatCard
              label={`EMA (${indicatorPeriod})`}
              value={
                context.indicators.ema === null
                  ? "Unavailable"
                  : formatPriceValue(context.indicators.ema)
              }
              hint={
                context.indicators.ema === null
                  ? "Insufficient closed candles"
                  : "Exponential Moving Average"
              }
            />
          </div>

          <div className="cp-grid split">
            <Card title={`Momentum Indicator — RSI (${indicatorPeriod})`}>
              <div className="cp-stat-value">
                {formatNumericMetric(context.indicators.rsi)}
              </div>
              <p style={{ marginTop: 8, color: "var(--muted)" }}>
                {context.indicators.rsi === null
                  ? "RSI is unavailable because there are not enough completed candles for the selected period."
                  : context.indicators.rsi >= 70
                    ? "RSI is at or above 70 (elevated historical upward momentum)."
                    : context.indicators.rsi <= 30
                      ? "RSI is at or below 30 (elevated historical downward pressure)."
                      : "RSI is between 30 and 70 (moderate historical range)."}
              </p>
            </Card>

            <Card title="Data Quality & Warnings">
              <p style={{ marginBottom: 10 }}>
                <strong>Validation status:</strong>{" "}
                <span
                  className={
                    context.dataQuality.isValid && allWarnings.length === 0
                      ? "cp-trend up"
                      : "cp-trend down"
                  }
                >
                  {context.dataQuality.isValid
                    ? "Valid historical dataset"
                    : "Quality warning detected"}
                </span>
              </p>
              {allWarnings.length > 0 ? (
                <ul className="cp-warning-list">
                  {allWarnings.map((warning, idx) => (
                    <li key={`${warning}-${idx}`}>{warning}</li>
                  ))}
                </ul>
              ) : (
                <p style={{ color: "var(--muted)" }}>
                  No data-quality warnings reported for this dataset.
                </p>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
