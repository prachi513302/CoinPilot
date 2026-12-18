import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { LoadingState } from "../components/ui/LoadingState";
import { PageHeader } from "../components/ui/PageHeader";
import { StatCard } from "../components/ui/StatCard";
import {
  getScannerResults,
  type CrossoverFilter,
  type ScannerDirectionFilter,
  type ScannerEvaluationData,
  type ScannerFilters,
  type ScannerInterval,
  type ScannerResultItem,
} from "../services/scannerService";

const DEFAULT_FILTERS: ScannerFilters = {
  minChangePercent: 0,
  direction: "all",
  minVolume: 0,
  crossover: "any",
  interval: "1h",
  onlyMatched: false,
};

const RULE_LABELS: Record<string, string> = {
  percentage_move: "Price Move %",
  volume_threshold: "Volume",
  ema_crossover: "EMA 9/21 Cross",
};

function formatPrice(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "--";
  const decimals = value >= 100 ? 2 : value >= 1 ? 4 : 6;
  return `$${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: decimals,
  })}`;
}

function formatVolume(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "--";
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(2)}K`;
  return `$${value.toFixed(2)}`;
}

function formatPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "--";
  const sign = value >= 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}

function formatIndicator(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "Insufficient data";
  const decimals = value >= 100 ? 2 : 4;
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: decimals,
  });
}

function formatTime(iso: string | null | undefined): string {
  if (!iso) return "--";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--";
  return d.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function ScannerPage() {
  const isAuthenticated = Boolean(localStorage.getItem("token"));

  const [draftFilters, setDraftFilters] =
    useState<ScannerFilters>(DEFAULT_FILTERS);
  const [appliedFilters, setAppliedFilters] =
    useState<ScannerFilters>(DEFAULT_FILTERS);
  const [minChangeInput, setMinChangeInput] = useState("0");
  const [minVolumeInput, setMinVolumeInput] = useState("0");
  const [onlyMatchedTouched, setOnlyMatchedTouched] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const [data, setData] = useState<ScannerEvaluationData | null>(null);
  const [loading, setLoading] = useState<boolean>(isAuthenticated);
  const [error, setError] = useState<string | null>(null);
  const [expandedSymbol, setExpandedSymbol] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const runScan = useCallback(
    async (filters: ScannerFilters) => {
      if (!isAuthenticated) {
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(true);
      setError(null);

      try {
        const result = await getScannerResults(filters, controller.signal);
        if (!controller.signal.aborted) {
          setData(result);
        }
      } catch (err) {
        if (axios.isCancel(err) || (err as Error).name === "AbortError") {
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : "Failed to evaluate market scanner."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [isAuthenticated]
  );

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    getScannerResults(appliedFilters, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setData(result);
          setError(null);
        }
      })
      .catch((err) => {
        if (axios.isCancel(err) || (err as Error).name === "AbortError") {
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : "Failed to evaluate market scanner."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [isAuthenticated, appliedFilters]);

  function hasActiveRuleFilters(
    filters: Pick<
      ScannerFilters,
      "minChangePercent" | "direction" | "minVolume" | "crossover"
    >
  ): boolean {
    return (
      filters.minChangePercent > 0 ||
      filters.direction !== "all" ||
      filters.minVolume > 0 ||
      filters.crossover !== "any"
    );
  }

  function updateDraftWithAutoMatched(
    updater: (prev: ScannerFilters) => ScannerFilters
  ) {
    setDraftFilters((prev) => {
      const next = updater(prev);
      if (!onlyMatchedTouched) {
        next.onlyMatched = hasActiveRuleFilters(next);
      }
      return next;
    });
  }

  function handleApplyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const parsedChange = Number(minChangeInput === "" ? "0" : minChangeInput);
    const parsedVolume = Number(minVolumeInput === "" ? "0" : minVolumeInput);

    if (!Number.isFinite(parsedChange) || parsedChange < 0 || parsedChange > 1000) {
      setValidationError("Minimum percentage movement must be between 0 and 1000.");
      return;
    }

    if (!Number.isFinite(parsedVolume) || parsedVolume < 0) {
      setValidationError("Minimum trading volume must be 0 or greater.");
      return;
    }

    setValidationError(null);
    setError(null);
    setLoading(true);
    const baseNext: ScannerFilters = {
      ...draftFilters,
      minChangePercent: parsedChange,
      minVolume: parsedVolume,
    };
    const next: ScannerFilters = {
      ...baseNext,
      onlyMatched: onlyMatchedTouched
        ? baseNext.onlyMatched
        : hasActiveRuleFilters(baseNext),
    };
    setDraftFilters(next);
    setAppliedFilters(next);
  }

  function handleResetFilters() {
    setValidationError(null);
    setError(null);
    setLoading(true);
    setOnlyMatchedTouched(false);
    setMinChangeInput("0");
    setMinVolumeInput("0");
    setDraftFilters({ ...DEFAULT_FILTERS });
    setAppliedFilters({ ...DEFAULT_FILTERS });
    setExpandedSymbol(null);
  }

  const crossoverCount = useMemo(() => {
    if (!data) return 0;
    return data.results.filter((item) =>
      item.signals.some(
        (sig) =>
          sig.rule === "ema_crossover" &&
          sig.status === "ok" &&
          sig.direction !== "none"
      )
    ).length;
  }, [data]);

  if (!isAuthenticated) {
    return (
      <div>
        <PageHeader
          kicker="Market Scanner"
          title="Rule-Based Crypto Scanner"
          description="Evaluate cached market prices, 24h USDT quote volume, and EMA 9/21 crossovers across supported pairs."
        />
        <Card>
          <EmptyState
            title="Sign in required"
            message="The CoinPilot Market Scanner is protected by authentication. Sign in to run deterministic scans."
            action={
              <Link className="cp-primary-btn" to="/login">
                Sign in to scan
              </Link>
            }
          />
        </Card>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        kicker="Market Scanner"
        title="Rule-Based Crypto Scanner"
        description="Deterministic rule evaluation over cached Binance tickers and closed candles (24h quote volume in USDT). Educational analytics only."
        actions={
          <button
            type="button"
            className="cp-primary-btn"
            onClick={() => void runScan(appliedFilters)}
            disabled={loading}
          >
            <RefreshCw size={15} style={{ marginRight: 6 }} />
            {loading ? "Scanning..." : "Refresh scan"}
          </button>
        }
      />

      <div className="cp-grid stats">
        <StatCard
          label="Evaluated pairs"
          value={data ? String(data.totalEvaluated) : "--"}
          hint="Cached USDT pairs"
        />
        <StatCard
          label="Matched coins"
          value={data ? String(data.totalMatched) : "--"}
          trend={data && data.totalMatched > 0 ? "up" : undefined}
          hint="Matching active criteria"
        />
        <StatCard
          label="EMA 9/21 crossovers"
          value={data ? String(crossoverCount) : "--"}
          hint={`Interval: ${appliedFilters.interval}`}
        />
        <StatCard
          label="Last evaluated"
          value={data ? formatTime(data.evaluatedAt) : "--"}
          hint={
            data?.feedStatus.connected
              ? "Binance WebSocket live"
              : "REST / cache mode"
          }
        />
      </div>

      <div style={{ marginTop: 16 }}>
        <Card
          title="Scanner Filters"
          actions={
            <span style={{ color: "var(--muted)", fontSize: 12 }}>
              <SlidersHorizontal
                size={14}
                style={{ verticalAlign: "middle", marginRight: 4 }}
              />
              Deterministic Rules
            </span>
          }
        >
          <form className="cp-scanner-filters" onSubmit={handleApplyFilters}>
            <label className="cp-filter-field">
              <span>Min Price Change (%)</span>
              <input
                type="number"
                step="0.1"
                min="0"
                max="1000"
                value={minChangeInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setMinChangeInput(val);
                  const parsed = Number(val === "" ? "0" : val);
                  if (Number.isFinite(parsed) && parsed >= 0) {
                    updateDraftWithAutoMatched((prev) => ({
                      ...prev,
                      minChangePercent: parsed,
                    }));
                  }
                }}
                aria-label="Minimum percentage movement"
              />
            </label>

            <label className="cp-filter-field">
              <span>Direction</span>
              <select
                value={draftFilters.direction}
                onChange={(e) =>
                  updateDraftWithAutoMatched((prev) => ({
                    ...prev,
                    direction: e.target.value as ScannerDirectionFilter,
                  }))
                }
                aria-label="Direction filter"
              >
                <option value="all">All directions</option>
                <option value="bullish">Bullish (+)</option>
                <option value="bearish">Bearish (-)</option>
              </select>
            </label>

            <label className="cp-filter-field">
              <span>Min Volume (USDT Quote)</span>
              <input
                type="number"
                step="1000000"
                min="0"
                value={minVolumeInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setMinVolumeInput(val);
                  const parsed = Number(val === "" ? "0" : val);
                  if (Number.isFinite(parsed) && parsed >= 0) {
                    updateDraftWithAutoMatched((prev) => ({
                      ...prev,
                      minVolume: parsed,
                    }));
                  }
                }}
                aria-label="Minimum trading volume"
              />
            </label>

            <label className="cp-filter-field">
              <span>EMA 9/21 Crossover</span>
              <select
                value={draftFilters.crossover}
                onChange={(e) =>
                  updateDraftWithAutoMatched((prev) => ({
                    ...prev,
                    crossover: e.target.value as CrossoverFilter,
                  }))
                }
                aria-label="EMA crossover selection"
              >
                <option value="any">Any crossover</option>
                <option value="bullish">Bullish (EMA9 &gt; EMA21)</option>
                <option value="bearish">Bearish (EMA9 &lt; EMA21)</option>
              </select>
            </label>

            <label className="cp-filter-field">
              <span>Candle Interval</span>
              <select
                value={draftFilters.interval}
                onChange={(e) =>
                  setDraftFilters((prev) => ({
                    ...prev,
                    interval: e.target.value as ScannerInterval,
                  }))
                }
                aria-label="Candle interval"
              >
                <option value="15m">15m</option>
                <option value="1h">1h</option>
                <option value="4h">4h</option>
                <option value="1d">1d</option>
              </select>
            </label>

            <label className="cp-filter-check">
              <input
                type="checkbox"
                checked={draftFilters.onlyMatched}
                onChange={(e) => {
                  setOnlyMatchedTouched(true);
                  setDraftFilters((prev) => ({
                    ...prev,
                    onlyMatched: e.target.checked,
                  }));
                }}
              />
              <span>Only matched results</span>
            </label>

            <div className="cp-filter-actions">
              <button
                type="submit"
                className="cp-primary-btn"
                disabled={loading}
              >
                Apply filters
              </button>
              <button
                type="button"
                className="cp-ghost-btn"
                onClick={handleResetFilters}
                disabled={loading}
              >
                <RotateCcw size={14} style={{ marginRight: 6 }} />
                Reset filters
              </button>
            </div>
          </form>

          {validationError ? (
            <p className="cp-auth-error" role="alert" style={{ marginTop: 10 }}>
              {validationError}
            </p>
          ) : null}
        </Card>
      </div>

      <div style={{ marginTop: 16 }}>
        <Card
          title="Scanner Results"
          actions={
            data ? (
              <span style={{ color: "var(--muted)", fontSize: 12 }}>
                Showing {data.results.length} of {data.totalEvaluated} symbols
              </span>
            ) : undefined
          }
        >
          {loading && !data ? (
            <LoadingState message="Evaluating cached prices, USDT volume, and EMA 9/21 crossovers..." />
          ) : error ? (
            <ErrorState
              message={error}
              onRetry={() => void runScan(appliedFilters)}
            />
          ) : !data || data.results.length === 0 ? (
            <EmptyState
              title="No cryptocurrencies matched"
              message="No pairs matched your current thresholds. Try lowering minimum percentage movement or volume."
              action={
                <button
                  type="button"
                  className="cp-ghost-btn"
                  onClick={handleResetFilters}
                >
                  Reset filters
                </button>
              }
            />
          ) : (
            <div className="cp-table-wrap">
              <table className="cp-table">
                <thead>
                  <tr>
                    <th>Cryptocurrency</th>
                    <th>Current Price</th>
                    <th>Price Change %</th>
                    <th>Trading Volume</th>
                    <th>Indicator Signal</th>
                    <th>Matched Rules</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {data.results.map((item) => (
                    <ScannerRow
                      key={item.symbol}
                      item={item}
                      expanded={expandedSymbol === item.symbol}
                      onToggle={() =>
                        setExpandedSymbol((prev) =>
                          prev === item.symbol ? null : item.symbol
                        )
                      }
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function ScannerRow({
  item,
  expanded,
  onToggle,
}: {
  item: ScannerResultItem;
  expanded: boolean;
  onToggle: () => void;
}) {
  const emaSignal = item.signals.find((s) => s.rule === "ema_crossover");
  const changeClass =
    item.priceChangePercent === null
      ? ""
      : item.priceChangePercent >= 0
        ? "cp-trend up"
        : "cp-trend down";

  return (
    <Fragment>
      <tr>
        <td>
          <strong>{item.symbol}</strong>
          <div style={{ color: "var(--muted)", fontSize: 12 }}>{item.name}</div>
        </td>
        <td style={{ fontFamily: "var(--mono)" }}>
          {formatPrice(item.currentPrice)}
        </td>
        <td className={changeClass} style={{ fontFamily: "var(--mono)" }}>
          {formatPercent(item.priceChangePercent)}
        </td>
        <td style={{ fontFamily: "var(--mono)" }}>
          {formatVolume(item.volume)}
        </td>
        <td>
          {emaSignal?.status === "insufficient_data" ? (
            <span className="cp-rule-pill warn">Insufficient candles</span>
          ) : emaSignal?.direction === "bullish" ? (
            <span className="cp-rule-pill up">Bullish EMA 9/21</span>
          ) : emaSignal?.direction === "bearish" ? (
            <span className="cp-rule-pill down">Bearish EMA 9/21</span>
          ) : (
            <span className="cp-rule-pill neutral">
              No cross ({formatIndicator(item.indicators.ema9)} /{" "}
              {formatIndicator(item.indicators.ema21)})
            </span>
          )}
        </td>
        <td>
          <div className="cp-rule-list">
            {item.matchedRules.length === 0 ? (
              <span style={{ color: "var(--muted)", fontSize: 12 }}>None</span>
            ) : (
              item.matchedRules.map((rule) => (
                <span key={rule} className="cp-badge">
                  {RULE_LABELS[rule] ?? rule}
                </span>
              ))
            )}
          </div>
        </td>
        <td>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="cp-ghost-btn cp-btn-sm"
              onClick={onToggle}
              aria-expanded={expanded}
            >
              {expanded ? (
                <>
                  <ChevronUp size={13} style={{ marginRight: 4 }} />
                  Hide
                </>
              ) : (
                <>
                  <ChevronDown size={13} style={{ marginRight: 4 }} />
                  Inspect
                </>
              )}
            </button>
            <Link
              className="cp-ghost-btn cp-btn-sm"
              to={`/markets/${item.symbol}`}
            >
              Details
              <ExternalLink size={12} style={{ marginLeft: 4 }} />
            </Link>
          </div>
        </td>
      </tr>
      {expanded ? (
        <tr className="cp-scanner-detail-row">
          <td colSpan={7}>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "10px 18px",
                fontSize: 12,
                color: "var(--muted)",
                marginBottom: 8,
                paddingTop: 4,
              }}
            >
              <span>
                Interval: <strong style={{ color: "var(--text)" }}>{item.indicators.interval}</strong>
              </span>
              <span>
                EMA 9: <strong style={{ color: "var(--text)", fontFamily: "var(--mono)" }}>{formatIndicator(item.indicators.ema9)}</strong>
              </span>
              <span>
                EMA 21: <strong style={{ color: "var(--text)", fontFamily: "var(--mono)" }}>{formatIndicator(item.indicators.ema21)}</strong>
              </span>
              <span>
                SMA 20: <strong style={{ color: "var(--text)", fontFamily: "var(--mono)" }}>{formatIndicator(item.indicators.sma20)}</strong>
              </span>
              <span>
                RSI 14: <strong style={{ color: "var(--text)", fontFamily: "var(--mono)" }}>{item.indicators.rsi14 !== null ? item.indicators.rsi14.toFixed(2) : "Insufficient data"}</strong>
              </span>
              <span>
                Closed Candles: <strong style={{ color: "var(--text)" }}>{item.indicators.candleCount}</strong>
              </span>
            </div>
            <div className="cp-scanner-detail-grid">
              {item.signals.map((sig) => (
                <div key={sig.rule} className="cp-signal-card">
                  <div className="cp-signal-head">
                    <strong>{RULE_LABELS[sig.rule] ?? sig.rule}</strong>
                    <span
                      className={
                        sig.matched
                          ? "cp-rule-pill up"
                          : sig.status === "insufficient_data"
                            ? "cp-rule-pill warn"
                            : "cp-rule-pill neutral"
                      }
                    >
                      {sig.matched
                        ? "Matched"
                        : sig.status === "insufficient_data"
                          ? "Insufficient data"
                          : "Not matched"}
                    </span>
                  </div>
                  <p style={{ fontSize: 13, marginTop: 6 }}>{sig.explanation}</p>
                  <div className="cp-signal-meta">
                    <span>
                      Actual:{" "}
                      {sig.actualValue === null
                        ? "N/A"
                        : String(sig.actualValue)}
                    </span>
                    <span>Threshold: {String(sig.threshold)}</span>
                  </div>
                </div>
              ))}
            </div>
          </td>
        </tr>
      ) : null}
    </Fragment>
  );
}
