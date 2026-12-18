import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { LoadingState } from "../components/ui/LoadingState";
import { MarkdownContent } from "../components/ui/MarkdownContent";
import { PageHeader } from "../components/ui/PageHeader";
import { StatCard } from "../components/ui/StatCard";
import { formatINRValue } from "../utils/currency";

import {
  formatCurrencyValue,
  formatNumericMetric,
  formatPercentageValue,
  formatTimestamp,
  formatVolumeValue,
  getCoinDisplayName,
} from "../data/supportedCoins";
import {
  getSavedReportById,
  getSavedReports,
  type ReportType,
  type SavedReport,
} from "../services/reportService";

const REPORT_TYPE_LABELS: Record<ReportType, string> = {
  "coin-explanation": "Coin Explanation",
  "coin-comparison": "Coin Comparison",
  "daily-summary": "Daily Market Summary",
};

interface SampleCoverageSnapshot {
  selectedCount?: number;
  processedCount?: number;
  insufficientOrMissingCount?: number;
  includedSymbols?: string[];
  excludedAssets?: { symbol: string; reason: string }[];
  coverageNote?: string;
}

function SavedReportDetail({ reportId }: { reportId: string }) {
  const [report, setReport] = useState<SavedReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const fetched = await getSavedReportById(reportId);
      setReport(fetched);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load saved report."
      );
    } finally {
      setLoading(false);
    }
  }, [reportId]);

  useEffect(() => {
    let active = true;
    getSavedReportById(reportId)
      .then((fetched) => {
        if (!active) return;
        setReport(fetched);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Unable to load saved report."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reportId]);

  if (loading) {
    return (
      <Card>
        <LoadingState message="Loading saved report snapshot..." />
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <ErrorState
          title="Unable to open saved report"
          message={error}
          onRetry={() => void loadReport()}
        />
      </Card>
    );
  }

  if (!report) {
    return (
      <Card>
        <EmptyState
          title="Report not found"
          message="This saved report does not exist or belongs to another account."
          action={
            <Link to="/reports" className="cp-primary-btn">
              Back to Saved Reports
            </Link>
          }
        />
      </Card>
    );
  }

  const coverage = (report.marketDataSnapshot?.sampleCoverage ??
    null) as SampleCoverageSnapshot | null;

  return (
    <div className="cp-page-stack">
      <PageHeader
        title={`${REPORT_TYPE_LABELS[report.reportType]} — ${report.symbols.join(", ")}`}
        description="Viewing the preserved original market snapshot and AI output without regenerating."
        actions={
          <Link to="/reports" className="cp-ghost-btn">
            All Saved Reports
          </Link>
        }
      />

      <Card
        title="Stored AI Explanation / Summary"
        actions={
          <span className="cp-badge">
            {report.provider} · {report.modelName}
          </span>
        }
      >
        <div className="cp-meta-bar">
          <span>
            <strong>Type:</strong> {REPORT_TYPE_LABELS[report.reportType]}
          </span>
          <span>
            <strong>Assets:</strong> {report.symbols.join(", ")}
          </span>
          <span>
            <strong>Timeframe:</strong> {report.timeframe}
          </span>
          {report.reportingPeriod && (
            <span>
              <strong>Period:</strong> {report.reportingPeriod}
            </span>
          )}
          <span>
            <strong>Generated:</strong> {formatTimestamp(report.generatedAt)}
          </span>
          <span>
            <strong>Saved:</strong> {formatTimestamp(report.createdAt)}
          </span>
        </div>

        <div className="cp-ai-box">
          <MarkdownContent content={report.aiResponse} />
        </div>

        <p className="cp-disclaimer">
          Preserved historical AI report snapshot. Opening this report displays
          the stored explanation and metrics captured at generation time.
        </p>
      </Card>

      {coverage && (
        <Card title="Preserved Sample Coverage">
          <div className="cp-grid stats">
            <StatCard
              label="Selected Assets"
              value={String(coverage.selectedCount ?? report.symbols.length)}
            />
            <StatCard
              label="Processed Assets"
              value={String(coverage.processedCount ?? 0)}
              trend="up"
            />
            <StatCard
              label="Missing / Insufficient"
              value={String(coverage.insufficientOrMissingCount ?? 0)}
              trend={
                (coverage.insufficientOrMissingCount ?? 0) > 0
                  ? "down"
                  : undefined
              }
            />
            <StatCard label="Timeframe" value={report.timeframe} />
          </div>
          {coverage.coverageNote && (
            <p style={{ marginTop: 12, fontSize: 14 }}>
              {coverage.coverageNote}
            </p>
          )}
        </Card>
      )}

      <Card title="Preserved Metrics & Technical Indicators">
        {Array.isArray(report.metricsAndIndicators) &&
        report.metricsAndIndicators.length > 0 ? (
          <div className="cp-table-wrap">
            <table className="cp-table">
              <thead>
                <tr>
                  <th scope="col">Asset</th>
                  <th scope="col">First Close</th>
                  <th scope="col">Latest Close</th>
                  <th scope="col">% Change</th>
                  <th scope="col">High</th>
                  <th scope="col">Low</th>
                  <th scope="col">Volume</th>
                  <th scope="col">SMA ({report.indicatorPeriod})</th>
                  <th scope="col">EMA ({report.indicatorPeriod})</th>
                  <th scope="col">RSI ({report.indicatorPeriod})</th>
                  <th scope="col">Candles</th>
                </tr>
              </thead>
              <tbody>
                {report.metricsAndIndicators.map((entry) => {
                  const snapshotCurrency = (
                    report.marketDataSnapshot as { currency?: string } | undefined
                  )?.currency;
                  const isINR = (entry.currency ?? snapshotCurrency) === "INR";
                  const formatPrice = (val: number | null | undefined) =>
                    isINR ? formatINRValue(val) : formatCurrencyValue(val);

                  return (
                    <tr key={entry.symbol}>
                      <td>
                        <strong>{getCoinDisplayName(entry.symbol)}</strong>
                      </td>
                      <td className="cp-mono">
                        {formatPrice(entry.metrics?.firstClose)}
                      </td>
                      <td className="cp-mono">
                        {formatPrice(entry.metrics?.latestClose)}
                      </td>
                      <td
                        className={`cp-mono ${
                          entry.metrics?.percentageChange === null ||
                          entry.metrics?.percentageChange === undefined
                            ? ""
                            : entry.metrics.percentageChange >= 0
                              ? "cp-trend up"
                              : "cp-trend down"
                        }`}
                      >
                        {formatPercentageValue(entry.metrics?.percentageChange)}
                      </td>
                      <td className="cp-mono">
                        {formatPrice(entry.metrics?.highestPrice)}
                      </td>
                      <td className="cp-mono">
                        {formatPrice(entry.metrics?.lowestPrice)}
                      </td>
                      <td className="cp-mono">
                        {formatVolumeValue(entry.metrics?.totalVolume)}
                      </td>
                      <td className="cp-mono">
                        {entry.indicators?.sma === null ||
                        entry.indicators?.sma === undefined
                          ? "Unavailable"
                          : formatPrice(entry.indicators.sma)}
                      </td>
                      <td className="cp-mono">
                        {entry.indicators?.ema === null ||
                        entry.indicators?.ema === undefined
                          ? "Unavailable"
                          : formatPrice(entry.indicators.ema)}
                      </td>
                      <td className="cp-mono">
                        {formatNumericMetric(entry.indicators?.rsi)}
                      </td>
                      <td className="cp-mono">{entry.candleCount}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p style={{ color: "var(--muted)" }}>
            No structured metrics recorded in this snapshot.
          </p>
        )}
      </Card>

      <div className="cp-grid split">
        <Card title="Data-Quality Warnings">
          {report.warnings.length > 0 ? (
            <ul className="cp-warning-list">
              {report.warnings.map((warning, idx) => (
                <li key={`${warning}-${idx}`}>{warning}</li>
              ))}
            </ul>
          ) : (
            <p style={{ color: "var(--muted)" }}>
              No warnings recorded when this report was generated.
            </p>
          )}
        </Card>

        <Card title="Original Input Snapshot">
          <details>
            <summary className="cp-snapshot-summary">
              Inspect stored market data snapshot JSON
            </summary>
            <pre className="cp-snapshot-pre">
              {JSON.stringify(report.marketDataSnapshot, null, 2)}
            </pre>
          </details>
        </Card>
      </div>
    </div>
  );
}

export function SavedReportsPage() {
  const { id } = useParams<{ id?: string }>();
  const hasAuthToken = Boolean(localStorage.getItem("token"));

  const [reports, setReports] = useState<SavedReport[]>([]);
  const [filterType, setFilterType] = useState<ReportType | "all">("all");
  const [loading, setLoading] = useState<boolean>(() =>
    Boolean(localStorage.getItem("token"))
  );
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    if (!hasAuthToken) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const data = await getSavedReports(
        filterType === "all" ? undefined : filterType
      );
      setReports(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load saved reports."
      );
    } finally {
      setLoading(false);
    }
  }, [filterType, hasAuthToken]);

  useEffect(() => {
    if (id || !hasAuthToken) {
      return;
    }

    let active = true;
    getSavedReports(filterType === "all" ? undefined : filterType)
      .then((data) => {
        if (!active) return;
        setReports(data);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Unable to load saved reports."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filterType, hasAuthToken, id]);

  if (!hasAuthToken) {
    return (
      <div className="cp-page-stack">
        <PageHeader
          kicker="AI Research · Day 49"
          title="Saved Reports"
          description="Revisit previously saved AI coin explanations, coin comparisons, and daily market summaries."
        />
        <Card>
          <EmptyState
            title="Sign in to view your saved reports"
            message="Saved AI reports are private to your account."
            action={
              <Link to="/login" className="cp-primary-btn">
                Sign In
              </Link>
            }
          />
        </Card>
      </div>
    );
  }

  if (id) {
    return <SavedReportDetail key={id} reportId={id} />;
  }

  return (
    <div className="cp-page-stack">
      <PageHeader
        kicker="AI Research · Day 49"
        title="Saved Reports"
        description="Browse and reopen your saved AI report snapshots without regenerating AI output."
        actions={
          <div className="cp-filter-actions">
            <Link to="/explain" className="cp-ghost-btn">
              Coin Explanation
            </Link>
            <Link to="/compare" className="cp-ghost-btn">
              Compare Coins
            </Link>
            <Link to="/daily-summary" className="cp-primary-btn">
              Daily Summary
            </Link>
          </div>
        }
      />

      <Card title="Filter Saved Reports">
        <div className="cp-tabs" role="tablist" aria-label="Report type filter">
          {(
            [
              { value: "all", label: "All Reports" },
              { value: "coin-explanation", label: "Coin Explanations" },
              { value: "coin-comparison", label: "Coin Comparisons" },
              { value: "daily-summary", label: "Daily Summaries" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={filterType === tab.value}
              className={filterType === tab.value ? "active" : ""}
              onClick={() => {
                setLoading(true);
                setFilterType(tab.value);
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? (
          <LoadingState message="Loading your saved reports..." />
        ) : error ? (
          <ErrorState
            title="Unable to load saved reports"
            message={error}
            onRetry={() => void loadReports()}
          />
        ) : reports.length === 0 ? (
          <EmptyState
            title="No saved reports yet"
            message="Generate a Coin Explanation, Coin Comparison, or Daily Market Summary and click Save Report to store its snapshot here."
            action={
              <Link to="/explain" className="cp-primary-btn">
                Generate Your First Report
              </Link>
            }
          />
        ) : (
          <div className="cp-table-wrap">
            <table className="cp-table">
              <thead>
                <tr>
                  <th scope="col">Report Type</th>
                  <th scope="col">Cryptocurrencies</th>
                  <th scope="col">Timeframe</th>
                  <th scope="col">Model</th>
                  <th scope="col">Generated</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((report) => (
                  <tr key={report._id}>
                    <td>
                      <span className="cp-badge">
                        {REPORT_TYPE_LABELS[report.reportType]}
                      </span>
                    </td>
                    <td>
                      <strong>{report.symbols.join(", ")}</strong>
                    </td>
                    <td className="cp-mono">{report.timeframe}</td>
                    <td className="cp-mono" style={{ fontSize: 12 }}>
                      {report.modelName}
                    </td>
                    <td>{formatTimestamp(report.generatedAt)}</td>
                    <td>
                      <Link
                        to={`/reports/${report._id}`}
                        className="cp-ghost-btn cp-btn-sm"
                      >
                        Open Report
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
