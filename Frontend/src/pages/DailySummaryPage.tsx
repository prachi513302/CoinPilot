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
  generateDailySummary,
  type GeneratedDailySummary,
} from "../services/aiService";
import type { KlineInterval } from "../services/binanceService";
import { buildDailySummaryReportInput } from "../services/reportService";
import { getWatchlist } from "../services/watchlistService";

const DEFAULT_SYMBOLS = ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"];

export function DailySummaryPage() {
  const hasAuthToken = Boolean(localStorage.getItem("token"));

  const [selectedSymbols, setSelectedSymbols] =
    useState<string[]>(DEFAULT_SYMBOLS);
  const [interval, setInterval] = useState<KlineInterval>("1d");
  const [indicatorPeriod, setIndicatorPeriod] = useState<number>(14);

  const [watchlistNotice, setWatchlistNotice] = useState<string | null>(null);
  const [loadingWatchlist, setLoadingWatchlist] = useState(false);

  const [result, setResult] = useState<GeneratedDailySummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleSymbol = (symbol: string) => {
    setWatchlistNotice(null);
    setSelectedSymbols((prev) =>
      prev.includes(symbol)
        ? prev.filter((item) => item !== symbol)
        : prev.length >= 10
          ? prev
          : [...prev, symbol]
    );
  };

  const handleLoadWatchlist = async () => {
    if (!hasAuthToken) {
      setError("Please sign in to load your saved watchlist.");
      return;
    }

    try {
      setLoadingWatchlist(true);
      setWatchlistNotice(null);
      setError(null);

      const watchlist = await getWatchlist();
      const symbols = watchlist.symbols ?? [];

      if (symbols.length === 0) {
        setWatchlistNotice(
          "Your watchlist is currently empty. Add coins on the Watchlist page or select coins below."
        );
        return;
      }

      setSelectedSymbols(symbols.slice(0, 10));
      setWatchlistNotice(
        `Loaded ${Math.min(symbols.length, 10)} symbol(s) from your watchlist.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load your watchlist."
      );
    } finally {
      setLoadingWatchlist(false);
    }
  };

  const handleGenerate = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();

    if (!hasAuthToken) {
      setError("Please sign in to generate a daily market summary.");
      return;
    }

    if (selectedSymbols.length === 0) {
      setError("Please select at least one cryptocurrency.");
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const summary = await generateDailySummary({
        symbols: selectedSymbols,
        interval,
        indicatorPeriod,
      });
      setResult(summary);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to generate daily market summary."
      );
    } finally {
      setLoading(false);
    }
  };

  const coverage = result?.context.sampleCoverage;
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
        title="Daily Market Summary"
        description="Generate an on-demand market report across a chosen cryptocurrency sample or your saved watchlist, with transparent sample coverage."
      />

      {!hasAuthToken && (
        <div className="cp-demo-banner" role="status">
          <strong>Authentication required:</strong>{" "}
          <Link to="/login" className="cp-inline-link">
            Sign in
          </Link>{" "}
          to generate on-demand daily market summaries.
        </div>
      )}

      <Card
        title="Select Watchlist or Market Sample"
        actions={
          <div className="cp-filter-actions">
            <button
              type="button"
              className="cp-ghost-btn cp-btn-sm"
              onClick={() => void handleLoadWatchlist()}
              disabled={!hasAuthToken || loadingWatchlist}
            >
              {loadingWatchlist ? "Loading..." : "Use My Watchlist"}
            </button>
            <button
              type="button"
              className="cp-ghost-btn cp-btn-sm"
              onClick={() => setSelectedSymbols(SUPPORTED_COINS.map((c) => c.symbol))}
            >
              Select All ({SUPPORTED_COINS.length})
            </button>
            <button
              type="button"
              className="cp-ghost-btn cp-btn-sm"
              onClick={() => setSelectedSymbols([])}
            >
              Clear
            </button>
          </div>
        }
      >
        <form onSubmit={handleGenerate} className="cp-page-stack">
          <div
            className="cp-symbol-grid"
            role="group"
            aria-label="Select cryptocurrencies for daily market summary"
          >
            {SUPPORTED_COINS.map((coin) => {
              const checked = selectedSymbols.includes(coin.symbol);
              return (
                <label
                  key={coin.symbol}
                  className={`cp-symbol-chip${checked ? " active" : ""}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSymbol(coin.symbol)}
                  />
                  <span>
                    <strong>{coin.baseAsset}</strong> · {coin.name}
                  </span>
                </label>
              );
            })}
          </div>

          {selectedSymbols.some(
            (sym) => !SUPPORTED_COINS.some((coin) => coin.symbol === sym)
          ) && (
            <p style={{ fontSize: 13, color: "var(--muted)" }}>
              Additional watchlist symbols selected:{" "}
              {selectedSymbols
                .filter((sym) => !SUPPORTED_COINS.some((c) => c.symbol === sym))
                .join(", ")}
            </p>
          )}

          {watchlistNotice && (
            <p style={{ fontSize: 13, color: "var(--accent-2)" }} role="status">
              {watchlistNotice}
            </p>
          )}

          <div className="cp-scanner-filters">
            <div className="cp-filter-field">
              <label htmlFor="daily-interval">Reporting Timeframe</label>
              <select
                id="daily-interval"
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
              <label htmlFor="daily-period">Indicator Period</label>
              <select
                id="daily-period"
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
                disabled={loading || !hasAuthToken || selectedSymbols.length === 0}
              >
                {loading
                  ? "Generating Summary..."
                  : `Generate Daily Summary (${selectedSymbols.length})`}
              </button>
            </div>
          </div>
        </form>
      </Card>

      {loading && (
        <Card>
          <LoadingState
            message={`Processing ${selectedSymbols.length} selected asset(s) on ${interval} timeframe and generating summary...`}
          />
        </Card>
      )}

      {!loading && error && (
        <Card>
          <ErrorState
            title="Daily summary failed"
            message={error}
            onRetry={
              hasAuthToken && selectedSymbols.length > 0
                ? () => void handleGenerate()
                : undefined
            }
          />
        </Card>
      )}

      {!loading && !error && !result && (
        <Card>
          <EmptyState
            title="No daily summary generated yet"
            message="Choose your market sample or load your watchlist, then click Generate Daily Summary."
          />
        </Card>
      )}

      {!loading && result && coverage && (
        <>
          <div className="cp-grid stats">
            <StatCard
              label="Selected Assets"
              value={String(coverage.selectedCount)}
              hint="Requested in report"
            />
            <StatCard
              label="Processed Assets"
              value={String(coverage.processedCount)}
              hint="Included in summary"
              trend="up"
            />
            <StatCard
              label="Missing / Insufficient"
              value={String(coverage.insufficientOrMissingCount)}
              hint="Excluded from summary"
              trend={
                coverage.insufficientOrMissingCount > 0 ? "down" : undefined
              }
            />
            <StatCard
              label="Timeframe"
              value={result.timeframe}
              hint={result.reportingPeriod}
            />
          </div>

          <Card
            title="Sample Coverage & Report Metadata"
            actions={
              <div className="cp-filter-actions" style={{ alignItems: "center" }}>
                <span className="cp-badge">
                  {result.provider} · {result.model}
                </span>
                <SaveReportButton
                  resetKey={`${coverage.selectedSymbols.join(",")}-${result.timeframe}-${result.generatedAt}`}
                  buildInput={() => buildDailySummaryReportInput(result)}
                />
              </div>
            }
          >
            <div className="cp-meta-bar">
              <span>
                <strong>Generated:</strong> {formatTimestamp(result.generatedAt)}
              </span>
              <span>
                <strong>Reporting Period:</strong> {result.reportingPeriod}
              </span>
              <span>
                <strong>Included:</strong>{" "}
                {coverage.includedSymbols.join(", ") || "None"}
              </span>
            </div>

            <p style={{ fontSize: 14, color: "var(--text-h)" }}>
              {coverage.coverageNote}
            </p>

            {coverage.excludedAssets.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <strong style={{ color: "var(--warn)" }}>
                  Excluded assets (missing or insufficient data):
                </strong>
                <ul className="cp-warning-list" style={{ marginTop: 6 }}>
                  {coverage.excludedAssets.map((item) => (
                    <li key={item.symbol}>
                      {item.symbol}: {item.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          <Card title="AI Daily Market Summary">
            <div className="cp-ai-box">
              <MarkdownContent content={result.response} />
            </div>

            <p className="cp-disclaimer">
              Summary covers only the {coverage.processedCount} processed asset(s)
              listed above, not the entire cryptocurrency market. Educational
              informational output only.
            </p>
          </Card>

          <Card title="Processed Asset Metrics & Indicators">
            <div className="cp-table-wrap">
              <table className="cp-table">
                <thead>
                  <tr>
                    <th scope="col">Asset</th>
                    <th scope="col">Latest Price</th>
                    <th scope="col">% Change</th>
                    <th scope="col">Volume</th>
                    <th scope="col">SMA ({result.indicatorPeriod})</th>
                    <th scope="col">EMA ({result.indicatorPeriod})</th>
                    <th scope="col">RSI ({result.indicatorPeriod})</th>
                    <th scope="col">Candles</th>
                  </tr>
                </thead>
                <tbody>
                  {result.context.assets.map((asset) => (
                    <tr key={asset.symbol}>
                      <td>
                        <strong>{getCoinDisplayName(asset.symbol)}</strong>
                        <div style={{ fontSize: 12, color: "var(--muted)" }}>
                          {asset.symbol}
                        </div>
                      </td>
                      <td className="cp-mono">
                        {formatCurrencyValue(asset.metrics.latestClose)}
                      </td>
                      <td
                        className={`cp-mono ${
                          asset.metrics.percentageChange === null
                            ? ""
                            : asset.metrics.percentageChange >= 0
                              ? "cp-trend up"
                              : "cp-trend down"
                        }`}
                      >
                        {formatPercentageValue(asset.metrics.percentageChange)}
                      </td>
                      <td className="cp-mono">
                        {formatVolumeValue(asset.metrics.totalVolume)}
                      </td>
                      <td className="cp-mono">
                        {asset.indicators.sma === null
                          ? "Unavailable"
                          : formatCurrencyValue(asset.indicators.sma)}
                      </td>
                      <td className="cp-mono">
                        {asset.indicators.ema === null
                          ? "Unavailable"
                          : formatCurrencyValue(asset.indicators.ema)}
                      </td>
                      <td className="cp-mono">
                        {formatNumericMetric(asset.indicators.rsi)}
                      </td>
                      <td className="cp-mono">{asset.candleCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
                All processed assets passed data-quality checks with no warnings.
              </p>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
