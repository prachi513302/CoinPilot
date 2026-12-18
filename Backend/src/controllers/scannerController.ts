import type { Request, Response } from "express";
import {
  DEFAULT_SCANNER_INTERVAL,
  SCANNER_INTERVALS,
  SUPPORTED_SYMBOLS,
  isSupportedScannerInterval,
  isSupportedSymbol,
  normalizeSymbol,
  type ScannerInterval,
} from "../config/supportedSymbols.js";
import {
  evaluateScanner,
  type CrossoverFilter,
  type ScannerDirectionFilter,
  type ScannerFilterOptions,
} from "../services/scannerService.js";

const VALID_DIRECTIONS = new Set<ScannerDirectionFilter>([
  "all",
  "bullish",
  "bearish",
]);
const VALID_CROSSOVERS = new Set<CrossoverFilter>([
  "any",
  "bullish",
  "bearish",
]);

function parseNonNegativeNumber(
  raw: unknown,
  fieldName: string
): { value?: number; error?: string } {
  if (raw === undefined || raw === null || raw === "") {
    return {};
  }

  const num = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(num) || num < 0) {
    return { error: `${fieldName} must be a finite number >= 0` };
  }

  return { value: num };
}

function parseScannerFilters(input: Record<string, unknown>): {
  options?: ScannerFilterOptions;
  error?: string;
} {
  const minChangeResult = parseNonNegativeNumber(
    input.minChangePercent,
    "minChangePercent"
  );
  if (minChangeResult.error) {
    return { error: minChangeResult.error };
  }
  if (
    minChangeResult.value !== undefined &&
    minChangeResult.value > 1000
  ) {
    return { error: "minChangePercent must be 1000 or less" };
  }

  const minVolumeResult = parseNonNegativeNumber(input.minVolume, "minVolume");
  if (minVolumeResult.error) {
    return { error: minVolumeResult.error };
  }

  let direction: ScannerDirectionFilter = "all";
  if (input.direction !== undefined && input.direction !== "") {
    if (
      typeof input.direction !== "string" ||
      !VALID_DIRECTIONS.has(input.direction as ScannerDirectionFilter)
    ) {
      return { error: "direction must be one of: all, bullish, bearish" };
    }
    direction = input.direction as ScannerDirectionFilter;
  }

  let crossover: CrossoverFilter = "any";
  if (input.crossover !== undefined && input.crossover !== "") {
    if (
      typeof input.crossover !== "string" ||
      !VALID_CROSSOVERS.has(input.crossover as CrossoverFilter)
    ) {
      return { error: "crossover must be one of: any, bullish, bearish" };
    }
    crossover = input.crossover as CrossoverFilter;
  }

  let interval: ScannerInterval = DEFAULT_SCANNER_INTERVAL;
  if (input.interval !== undefined && input.interval !== "") {
    if (
      typeof input.interval !== "string" ||
      !isSupportedScannerInterval(input.interval)
    ) {
      return {
        error: `interval must be one of: ${SCANNER_INTERVALS.join(", ")}`,
      };
    }
    interval = input.interval;
  }

  let onlyMatched = false;
  if (input.onlyMatched !== undefined && input.onlyMatched !== "") {
    if (typeof input.onlyMatched === "boolean") {
      onlyMatched = input.onlyMatched;
    } else if (input.onlyMatched === "true") {
      onlyMatched = true;
    } else if (input.onlyMatched === "false") {
      onlyMatched = false;
    } else {
      return { error: "onlyMatched must be a boolean" };
    }
  }

  let limit = 50;
  if (input.limit !== undefined && input.limit !== "") {
    const parsedLimit = Number(input.limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
      return { error: "limit must be an integer between 1 and 100" };
    }
    limit = parsedLimit;
  }

  let symbols: string[] | undefined;
  if (input.symbols !== undefined && input.symbols !== "") {
    const rawList = Array.isArray(input.symbols)
      ? input.symbols
      : typeof input.symbols === "string"
        ? input.symbols.split(",")
        : null;

    if (!rawList) {
      return { error: "symbols must be a comma-separated list or array" };
    }

    const normalizedList: string[] = [];
    for (const item of rawList) {
      const sym = normalizeSymbol(item);
      if (!sym || !isSupportedSymbol(sym)) {
        return {
          error: `Unsupported symbol in symbols filter: ${String(item)}`,
        };
      }
      if (!normalizedList.includes(sym)) {
        normalizedList.push(sym);
      }
    }
    symbols = normalizedList;
  }

  return {
    options: {
      minChangePercent: minChangeResult.value ?? 0,
      direction,
      minVolume: minVolumeResult.value ?? 0,
      crossover,
      interval,
      onlyMatched,
      limit,
      symbols,
    },
  };
}

export const getScannerConfig = (_req: Request, res: Response): void => {
  res.status(200).json({
    success: true,
    message: "Scanner configuration fetched successfully.",
    data: {
      supportedSymbols: SUPPORTED_SYMBOLS,
      supportedIntervals: SCANNER_INTERVALS,
      defaultInterval: DEFAULT_SCANNER_INTERVAL,
      volumeUnit: "USDT_QUOTE",
      emaFastPeriod: 9,
      emaSlowPeriod: 21,
      defaults: {
        minChangePercent: 0,
        direction: "all",
        minVolume: 0,
        crossover: "any",
        onlyMatched: false,
      },
    },
  });
};

export const getScannerResults = async (
  req: Request,
  res: Response
): Promise<void> => {
  const { options, error } = parseScannerFilters(
    req.query as Record<string, unknown>
  );

  if (error || !options) {
    res.status(400).json({
      success: false,
      message: error ?? "Invalid scanner filter parameters",
    });
    return;
  }

  try {
    const evaluation = await evaluateScanner(options, true);
    res.status(200).json({
      success: true,
      message: "Scanner evaluation completed successfully.",
      data: evaluation,
    });
  } catch (err) {
    console.error("Scanner evaluation error:", err);
    res.status(500).json({
      success: false,
      message: "Failed to evaluate market scanner",
    });
  }
};

export const evaluateScannerBody = async (
  req: Request,
  res: Response
): Promise<void> => {
  const body =
    req.body && typeof req.body === "object" && !Array.isArray(req.body)
      ? (req.body as Record<string, unknown>)
      : {};

  const { options, error } = parseScannerFilters(body);
  if (error || !options) {
    res.status(400).json({
      success: false,
      message: error ?? "Invalid scanner filter payload",
    });
    return;
  }

  try {
    const evaluation = await evaluateScanner(options, true);
    res.status(200).json({
      success: true,
      message: "Scanner evaluation completed successfully.",
      data: evaluation,
    });
  } catch (err) {
    console.error("Scanner evaluation error:", err);
    res.status(500).json({
      success: false,
      message: "Failed to evaluate market scanner",
    });
  }
};
