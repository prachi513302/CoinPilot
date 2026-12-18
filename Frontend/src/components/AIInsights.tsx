
import { useState } from "react";

import { Card } from "./ui/Card";
import { ErrorState } from "./ui/ErrorState";
import { LoadingState } from "./ui/LoadingState";
import { MarkdownContent } from "./ui/MarkdownContent";
import { SaveReportButton } from "./SaveReportButton";
import { formatCurrencyValue, formatTimestamp } from "../data/supportedCoins";
import { formatINRValue } from "../utils/currency";

import {
  generateAIInsights,
  type AIPromptTask,
  type GeneratedAIInsights,
} from "../services/aiService";
import { buildExplanationReportInput } from "../services/reportService";

interface AIInsightsProps {
  symbol: string;
  interval: string;
  indicatorPeriod: number;
}

const formatValue = (value: number | null) => {
  if (value === null || !Number.isFinite(value)) {
    return "--";
  }

  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  });
};

const TASK_LABELS: Record<AIPromptTask, string> = {
  "market-explanation": "Market Explanation",
  "indicator-comparison": "Indicator Comparison",
  "historical-summary": "Historical Summary",
};

export function AIInsights(props: AIInsightsProps) {
  return (
    <AIInsightsPanel
      key={`${props.symbol}:${props.interval}:${props.indicatorPeriod}`}
      {...props}
    />
  );
}

function AIInsightsPanel({
  symbol,
  interval,
  indicatorPeriod,
}: AIInsightsProps) {
  const [task, setTask] = useState<AIPromptTask>(
    "market-explanation",
  );

  const [result, setResult] =
    useState<GeneratedAIInsights | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasAuthToken = Boolean(localStorage.getItem("token"));

  const handleGenerateAnalysis = async () => {
    if (!hasAuthToken) {
      setError("Please sign in to use AI Insights.");
      return;
    }

    try {
      setLoading(true);
      setError(null);
      setResult(null);

      const response = await generateAIInsights(
        symbol,
        interval,
        task,
        indicatorPeriod,
      );

      setResult(response);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to generate AI insights.",
      );
    } finally {
      setLoading(false);
    }
  };

  const context = result?.context;
  const isINR = context?.currency === "INR";
  const formatPriceValue = (value: number | null) =>
    isINR ? formatINRValue(value) : formatCurrencyValue(value);

  return (
    <div style={{ marginTop: 16 }}>
      <Card title="AI Insights">
        <p style={{ opacity: 0.8 }}>
          Generate AI-powered explanations of cryptocurrency
          market data using Groq AI.
        </p>

        {!hasAuthToken && (
          <p style={{ color: "#e0a458" }}>
            Sign in to access AI Insights.
          </p>
        )}

        <div
          style={{
            display: "flex",
            gap: 12,
            flexWrap: "wrap",
            alignItems: "end",
            marginBottom: 16,
          }}
        >
          <div className="cp-filter-field">
            <label htmlFor="aiTask">Analysis type</label>

            <select
              id="aiTask"
              value={task}
              onChange={(event) => {
                setTask(event.target.value as AIPromptTask);
                setResult(null);
                setError(null);
              }}
            >
              {Object.entries(TASK_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className="cp-ghost-btn"
            onClick={() => void handleGenerateAnalysis()}
            disabled={loading || !hasAuthToken}
          >
            {loading ? "Generating..." : "Generate AI Analysis"}
          </button>
        </div>

        {error && (
          <ErrorState
            title="AI Insights error"
            message={error}
            onRetry={
              hasAuthToken ? () => void handleGenerateAnalysis() : undefined
            }
          />
        )}

        {loading && (
          <LoadingState message="Fetching historical data and generating your AI explanation..." />
        )}

        {result && context && (
          <>
            <div
              style={{
                padding: 12,
                borderRadius: 8,
                marginBottom: 16,
                background: "rgba(80, 190, 120, 0.10)",
              }}
            >
              <strong>AI explanation generated successfully</strong>

              <p style={{ marginBottom: 0 }}>
                Provider: {result.provider}
                <br />
                Model: {result.model}
                <br />
                Generated at: {formatTimestamp(result.generatedAt)}
              </p>

              <div style={{ marginTop: 10 }}>
                <SaveReportButton
                  resetKey={`${result.symbol}-${result.interval}-${result.task}-${result.generatedAt}`}
                  buildInput={() =>
                    buildExplanationReportInput(result, indicatorPeriod)
                  }
                />
              </div>
            </div>

            <h3>AI-Generated Explanation</h3>

            <div
              style={{
                padding: 16,
                borderRadius: 8,
                background: "rgba(128, 128, 128, 0.08)",
                lineHeight: 1.7,
                overflowWrap: "anywhere",
              }}
            >
              <MarkdownContent content={result.response} />
            </div>

            <h3 style={{ marginTop: 20 }}>Market Context</h3>

            <p>
              <strong>Symbol:</strong> {context.symbol}
            </p>

            <p>
              <strong>Timeframe:</strong> {context.timeframe}
            </p>

            <p>
              <strong>Analysis task:</strong>{" "}
              {TASK_LABELS[result.task]}
            </p>

            <p>
              <strong>Completed candles:</strong>{" "}
              {context.candleCount}
            </p>

            <p>
              <strong>Currency:</strong>{" "}
              {isINR ? "INR (₹)" : "USD (USDT)"}
              {isINR && context.usdtInrRate
                ? ` (1 USDT = ${formatINRValue(context.usdtInrRate)})`
                : ""}
            </p>

            <h3>Historical Market Metrics</h3>

            <div className="cp-grid stats">
              <div>
                <p>First Close</p>
                <strong>
                  {formatPriceValue(context.metrics.firstClose)}
                </strong>
              </div>

              <div>
                <p>Latest Close</p>
                <strong>
                  {formatPriceValue(context.metrics.latestClose)}
                </strong>
              </div>

              <div>
                <p>Highest Price</p>
                <strong>
                  {formatPriceValue(context.metrics.highestPrice)}
                </strong>
              </div>

              <div>
                <p>Lowest Price</p>
                <strong>
                  {formatPriceValue(context.metrics.lowestPrice)}
                </strong>
              </div>

              <div>
                <p>Percentage Change</p>
                <strong>
                  {context.metrics.percentageChange === null
                    ? "--"
                    : `${context.metrics.percentageChange.toFixed(2)}%`}
                </strong>
              </div>

              <div>
                <p>Total Volume</p>
                <strong>
                  {formatValue(context.metrics.totalVolume)}
                </strong>
              </div>
            </div>

            <h3 style={{ marginTop: 20 }}>
              Technical Indicators
            </h3>

            <div className="cp-grid stats">
              <div>
                <p>SMA ({indicatorPeriod})</p>
                <strong>
                  {formatPriceValue(context.indicators.sma)}
                </strong>
              </div>

              <div>
                <p>EMA ({indicatorPeriod})</p>
                <strong>
                  {formatPriceValue(context.indicators.ema)}
                </strong>
              </div>

              <div>
                <p>RSI ({indicatorPeriod})</p>
                <strong>
                  {formatValue(context.indicators.rsi)}
                </strong>
              </div>
            </div>

            <h3 style={{ marginTop: 20 }}>Data Quality</h3>

            <p>
              <strong>Status:</strong>{" "}
              {context.dataQuality.isValid
                ? "Valid"
                : "Requires attention"}
            </p>

            {context.contextWarnings.length > 0 ? (
              <ul>
                {context.contextWarnings.map((warning, index) => (
                  <li key={`${warning}-${index}`}>
                    {warning}
                  </li>
                ))}
              </ul>
            ) : (
              <p>No data-quality warnings reported.</p>
            )}

            {result.warnings.length > 0 && (
              <>
                <h3>AI Response Warnings</h3>
                <ul>
                  {result.warnings.map((warning, index) => (
                    <li key={`${warning}-${index}`}>
                      {warning}
                    </li>
                  ))}
                </ul>
              </>
            )}

            <p
              style={{
                fontSize: 12,
                opacity: 0.7,
                marginTop: 16,
              }}
            >
              This explanation describes supplied historical
              market data. It is not a price prediction or
              personalized investment recommendation.
            </p>
          </>
        )}
      </Card>
    </div>
  );
}
