import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { LoadingState } from "../components/ui/LoadingState";
import { MarkdownContent } from "../components/ui/MarkdownContent";
import { PageHeader } from "../components/ui/PageHeader";
import { SaveReportButton } from "../components/SaveReportButton";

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
  compareCoins,
  type GeneratedCoinComparison,
} from "../services/aiService";
import type { KlineInterval } from "../services/binanceService";
import { buildComparisonReportInput } from "../services/reportService";

export function CoinComparisonPage() {
  const hasAuthToken = Boolean(localStorage.getItem("token"));

  const [symbolA, setSymbolA] = useState<string>("BTCUSDT");
  const [symbolB, setSymbolB] = useState<string>("ETHUSDT");
  const [interval, setInterval] = useState<KlineInterval>("1h");
  const [indicatorPeriod, setIndicatorPeriod] = useState<number>(14);

  const [result, setResult] = useState<GeneratedCoinComparison | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSameCoin = symbolA === symbolB;

  const handleCompare = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();

    if (!hasAuthToken) {
      setError("Please sign in to compare cryptocurrencies with AI.");
      return;
    }

    if (isSameCoin) {
      setError("Please select two different cryptocurrencies to compare.");
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const comparison = await compareCoins(
        symbolA,
        symbolB,
        interval,
        indicatorPeriod
      );
      setResult(comparison);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to compare the selected cryptocurrencies."
      );
    } finally {
      setLoading(false);
    }
  };

  const assetA = result?.context.assets[0];
  const assetB = result?.context.assets[1];
  const allWarnings = result
    ? Array.from(
        new Set([
          ...result.warnings,
          ...(result.context.contextWarnings ?? []),
        ])
      )
    : [];

  return (
    <div className="cp-page-stack">
      <PageHeader
        title="Coin Comparison"
        description="Compare two cryptocurrencies on the exact same timeframe and technical indicator definitions with a neutral AI summary."
      />

      {!hasAuthToken && (
        <div className="cp-demo-banner" role="status">
          <strong>Authentication required:</strong>{" "}
          <Link to="/login" className="cp-inline-link">
            Sign in
          </Link>{" "}
          to run AI cryptocurrency comparisons.
        </div>
      )}

      <Card title="Comparison Parameters">
        <form className="cp-scanner-filters" onSubmit={handleCompare}>
          <div className="cp-filter-field">
            <label htmlFor="compare-coin-a">First Cryptocurrency</label>
            <select
              id="compare-coin-a"
              value={symbolA}
              onChange={(e) => setSymbolA(e.target.value)}
            >
              {SUPPORTED_COINS.map((coin) => (
                <option key={coin.symbol} value={coin.symbol}>
                  {coin.name} ({coin.symbol})
                </option>
              ))}
            </select>
          </div>

          <div className="cp-filter-field">
            <label htmlFor="compare-coin-b">Second Cryptocurrency</label>
            <select
              id="compare-coin-b"
              value={symbolB}
              onChange={(e) => setSymbolB(e.target.value)}
            >
              {SUPPORTED_COINS.map((coin) => (
                <option key={coin.symbol} value={coin.symbol}>
                  {coin.name} ({coin.symbol})
                </option>
              ))}
            </select>
          </div>

          <div className="cp-filter-field">
            <label htmlFor="compare-interval">Shared Timeframe</label>
            <select
              id="compare-interval"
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
            <label htmlFor="compare-period">Indicator Period</label>
            <select
              id="compare-period"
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
              disabled={loading || !hasAuthToken || isSameCoin}
            >
              {loading ? "Comparing..." : "Compare Coins"}
            </button>
          </div>
        </form>

        {isSameCoin && (
          <p className="error-message" style={{ marginTop: 10 }}>
            Select two different cryptocurrencies to enable comparison.
          </p>
        )}
      </Card>

      {loading && (
        <Card>
          <LoadingState
            message={`Fetching ${symbolA} and ${symbolB} (${interval}) historical candles and generating comparison...`}
          />
        </Card>
      )}

      {!loading && error && (
        <Card>
          <ErrorState
            title="Comparison failed"
            message={error}
            onRetry={
              hasAuthToken && !isSameCoin ? () => void handleCompare() : undefined
            }
          />
        </Card>
      )}

      {!loading && !error && !result && (
        <Card>
          <EmptyState
            title="No comparison generated yet"
            message="Select two different cryptocurrencies and a shared timeframe, then click Compare Coins."
          />
        </Card>
      )}

      {!loading && result && assetA && assetB && (
        <>
          <Card
            title={`Metric Comparison (${result.timeframe})`}
            actions={
              <div className="cp-filter-actions" style={{ alignItems: "center" }}>
                <span className="cp-badge">
                  {result.provider} · {result.model}
                </span>
                <SaveReportButton
                  resetKey={`${assetA.symbol}-${assetB.symbol}-${result.timeframe}-${result.generatedAt}`}
                  buildInput={() => buildComparisonReportInput(result)}
                />
              </div>
            }
          >
            <div className="cp-meta-bar">
              <span>
                <strong>Shared Timeframe:</strong> {result.timeframe}
              </span>
              <span>
                <strong>Indicator Period:</strong> {result.indicatorPeriod} candles
              </span>
              <span>
                <strong>Generated:</strong> {formatTimestamp(result.generatedAt)}
              </span>
            </div>

            <div className="cp-table-wrap">
              <table className="cp-table">
                <thead>
                  <tr>
                    <th scope="col">Metric</th>
                    <th scope="col">{getCoinDisplayName(assetA.symbol)}</th>
                    <th scope="col">{getCoinDisplayName(assetB.symbol)}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Latest Close</td>
                    <td className="cp-mono">
                      {formatCurrencyValue(assetA.metrics.latestClose)}
                    </td>
                    <td className="cp-mono">
                      {formatCurrencyValue(assetB.metrics.latestClose)}
                    </td>
                  </tr>
                  <tr>
                    <td>Percentage Change</td>
                    <td
                      className={`cp-mono ${
                        assetA.metrics.percentageChange === null
                          ? ""
                          : assetA.metrics.percentageChange >= 0
                            ? "cp-trend up"
                            : "cp-trend down"
                      }`}
                    >
                      {formatPercentageValue(assetA.metrics.percentageChange)}
                    </td>
                    <td
                      className={`cp-mono ${
                        assetB.metrics.percentageChange === null
                          ? ""
                          : assetB.metrics.percentageChange >= 0
                            ? "cp-trend up"
                            : "cp-trend down"
                      }`}
                    >
                      {formatPercentageValue(assetB.metrics.percentageChange)}
                    </td>
                  </tr>
                  <tr>
                    <td>Highest Price</td>
                    <td className="cp-mono">
                      {formatCurrencyValue(assetA.metrics.highestPrice)}
                    </td>
                    <td className="cp-mono">
                      {formatCurrencyValue(assetB.metrics.highestPrice)}
                    </td>
                  </tr>
                  <tr>
                    <td>Lowest Price</td>
                    <td className="cp-mono">
                      {formatCurrencyValue(assetA.metrics.lowestPrice)}
                    </td>
                    <td className="cp-mono">
                      {formatCurrencyValue(assetB.metrics.lowestPrice)}
                    </td>
                  </tr>
                  <tr>
                    <td>Volume</td>
                    <td className="cp-mono">
                      {formatVolumeValue(assetA.metrics.totalVolume)}
                    </td>
                    <td className="cp-mono">
                      {formatVolumeValue(assetB.metrics.totalVolume)}
                    </td>
                  </tr>
                  <tr>
                    <td>SMA ({result.indicatorPeriod})</td>
                    <td className="cp-mono">
                      {assetA.indicators.sma === null
                        ? "Unavailable"
                        : formatCurrencyValue(assetA.indicators.sma)}
                    </td>
                    <td className="cp-mono">
                      {assetB.indicators.sma === null
                        ? "Unavailable"
                        : formatCurrencyValue(assetB.indicators.sma)}
                    </td>
                  </tr>
                  <tr>
                    <td>EMA ({result.indicatorPeriod})</td>
                    <td className="cp-mono">
                      {assetA.indicators.ema === null
                        ? "Unavailable"
                        : formatCurrencyValue(assetA.indicators.ema)}
                    </td>
                    <td className="cp-mono">
                      {assetB.indicators.ema === null
                        ? "Unavailable"
                        : formatCurrencyValue(assetB.indicators.ema)}
                    </td>
                  </tr>
                  <tr>
                    <td>RSI ({result.indicatorPeriod})</td>
                    <td className="cp-mono">
                      {formatNumericMetric(assetA.indicators.rsi)}
                    </td>
                    <td className="cp-mono">
                      {formatNumericMetric(assetB.indicators.rsi)}
                    </td>
                  </tr>
                  <tr>
                    <td>Closed Candles</td>
                    <td className="cp-mono">{assetA.candleCount}</td>
                    <td className="cp-mono">{assetB.candleCount}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="AI Comparison Summary">
            <div className="cp-ai-box">
              <MarkdownContent content={result.response} />
            </div>

            <p className="cp-disclaimer">
              Neutral comparison generated solely from supplied Binance
              historical metrics on the {result.timeframe} timeframe. Does not
              contain price predictions or trading advice.
            </p>
          </Card>

          <Card title="Data-Quality Warnings">
            {allWarnings.length > 0 ? (
              <ul className="cp-warning-list">
                {allWarnings.map((warning, idx) => (
                  <li key={`${warning}-${idx}`}>{warning}</li>
                ))}
              </ul>
            ) : (
              <p style={{ color: "var(--muted)" }}>
                Both assets passed historical data-quality checks with no
                warnings.
              </p>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
