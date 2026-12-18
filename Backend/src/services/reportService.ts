import mongoose from "mongoose";
import {
  isSupportedBinanceInterval,
  isValidSymbolFormat,
} from "../config/supportedSymbols.js";
import Report, { type IReport, type ReportType } from "../models/Report.js";

const VALID_REPORT_TYPES: readonly ReportType[] = [
  "coin-explanation",
  "coin-comparison",
  "daily-summary",
];

const SENSITIVE_KEYS = new Set([
  "apikey",
  "api_key",
  "secret",
  "token",
  "password",
  "authorization",
  "gemini_api_key",
  "jwt_secret",
  "privatekey",
]);

export interface ValidatedReportInput {
  reportType: ReportType;
  symbols: string[];
  timeframe: string;
  reportingPeriod?: string;
  indicatorPeriod: number;
  marketDataSnapshot: Record<string, unknown>;
  metricsAndIndicators: unknown;
  aiResponse: string;
  provider: string;
  modelName: string;
  generatedAt: Date;
  warnings: string[];
}

export function sanitizeSnapshotData(value: unknown): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeSnapshotData(item));
  }

  if (typeof value === "object") {
    const clean: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(key.toLowerCase())) {
        continue;
      }
      clean[key] = sanitizeSnapshotData(entry);
    }
    return clean;
  }

  return value;
}

export function isValidReportType(value: unknown): value is ReportType {
  return (
    typeof value === "string" &&
    (VALID_REPORT_TYPES as readonly string[]).includes(value)
  );
}

export function validateReportInput(
  raw: unknown,
): { data?: ValidatedReportInput; error?: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { error: "Report payload must be a JSON object." };
  }

  const body = raw as Record<string, unknown>;

  if (!isValidReportType(body.reportType)) {
    return {
      error:
        "reportType must be one of: coin-explanation, coin-comparison, daily-summary.",
    };
  }

  if (!Array.isArray(body.symbols) || body.symbols.length === 0) {
    return { error: "At least one cryptocurrency symbol is required." };
  }

  const normalizedSymbols: string[] = [];
  for (const item of body.symbols) {
    if (!isValidSymbolFormat(item)) {
      return { error: `Invalid cryptocurrency symbol: ${String(item)}` };
    }
    const upper = item.trim().toUpperCase();
    if (!normalizedSymbols.includes(upper)) {
      normalizedSymbols.push(upper);
    }
  }

  if (
    body.reportType === "coin-comparison" &&
    normalizedSymbols.length !== 2
  ) {
    return {
      error: "Coin comparison reports must include exactly two unique symbols.",
    };
  }

  if (
    typeof body.timeframe !== "string" ||
    !isSupportedBinanceInterval(body.timeframe.trim())
  ) {
    return { error: "Please provide a valid timeframe." };
  }

  const indicatorPeriod =
    body.indicatorPeriod === undefined ? 14 : Number(body.indicatorPeriod);
  if (
    !Number.isInteger(indicatorPeriod) ||
    indicatorPeriod < 2 ||
    indicatorPeriod > 200
  ) {
    return { error: "Indicator period must be an integer between 2 and 200." };
  }

  if (
    typeof body.aiResponse !== "string" ||
    body.aiResponse.trim().length === 0
  ) {
    return { error: "Generated AI explanation or summary is required." };
  }

  if (
    typeof body.provider !== "string" ||
    body.provider.trim().length === 0
  ) {
    return { error: "AI provider is required." };
  }

  if (
    typeof body.modelName !== "string" ||
    body.modelName.trim().length === 0
  ) {
    return { error: "AI model name is required." };
  }

  const parsedDate =
    body.generatedAt instanceof Date
      ? body.generatedAt
      : typeof body.generatedAt === "string" || typeof body.generatedAt === "number"
        ? new Date(body.generatedAt)
        : null;

  if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
    return { error: "A valid generation timestamp is required." };
  }

  if (
    !body.marketDataSnapshot ||
    typeof body.marketDataSnapshot !== "object" ||
    Array.isArray(body.marketDataSnapshot)
  ) {
    return { error: "A valid marketDataSnapshot object is required." };
  }

  if (
    body.metricsAndIndicators === undefined ||
    body.metricsAndIndicators === null ||
    typeof body.metricsAndIndicators !== "object"
  ) {
    return { error: "Calculated metricsAndIndicators snapshot is required." };
  }

  const warnings = Array.isArray(body.warnings)
    ? body.warnings
        .filter((w): w is string => typeof w === "string" && w.trim().length > 0)
        .map((w) => w.trim())
    : [];

  const reportingPeriod =
    typeof body.reportingPeriod === "string" && body.reportingPeriod.trim()
      ? body.reportingPeriod.trim()
      : undefined;

  return {
    data: {
      reportType: body.reportType,
      symbols: normalizedSymbols,
      timeframe: body.timeframe.trim(),
      reportingPeriod,
      indicatorPeriod,
      marketDataSnapshot: sanitizeSnapshotData(
        body.marketDataSnapshot,
      ) as Record<string, unknown>,
      metricsAndIndicators: sanitizeSnapshotData(body.metricsAndIndicators),
      aiResponse: body.aiResponse.trim(),
      provider: body.provider.trim(),
      modelName: body.modelName.trim(),
      generatedAt: parsedDate,
      warnings: Array.from(new Set(warnings)),
    },
  };
}

export async function createSavedReport(
  userId: string,
  input: ValidatedReportInput,
): Promise<IReport> {
  return Report.create({
    userId,
    ...input,
  });
}

export async function getUserReports(
  userId: string,
  reportType?: ReportType,
): Promise<IReport[]> {
  const filter: Record<string, unknown> = { userId };
  if (reportType) {
    filter.reportType = reportType;
  }

  return Report.find(filter).sort({ generatedAt: -1, createdAt: -1 });
}

export async function getUserReportById(
  userId: string,
  reportId: string,
): Promise<IReport | null> {
  if (!mongoose.Types.ObjectId.isValid(reportId)) {
    return null;
  }

  return Report.findOne({ _id: reportId, userId });
}
