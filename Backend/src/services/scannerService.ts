import {
  DEFAULT_SCANNER_INTERVAL,
  SUPPORTED_SYMBOLS,
  SYMBOL_METADATA_MAP,
  type ScannerInterval,
} from "../config/supportedSymbols.js";
import { getBinanceSocketStatus } from "./binanceWebSocketService.js";
import {
  ensureKlinesCached,
  getCachedCandles,
  getMarketPrice,
  type CachedCandle,
  type MarketPrice,
} from "./marketDataService.js";
import {
  calculateEmaCrossoverPair,
  calculateRSI,
  calculateSMA,
} from "./technicalIndicatorService.js";

export type ScannerDirectionFilter = "all" | "bullish" | "bearish";
export type CrossoverFilter = "any" | "bullish" | "bearish";

export interface ScannerFilterOptions {
  minChangePercent?: number;
  direction?: ScannerDirectionFilter;
  minVolume?: number;
  crossover?: CrossoverFilter;
  interval?: ScannerInterval;
  symbols?: string[];
  onlyMatched?: boolean;
  limit?: number;
}

export interface PercentageMoveSignal {
  rule: "percentage_move";
  matched: boolean;
  status: "ok" | "insufficient_data";
  actualValue: number | null;
  threshold: number;
  directionFilter: ScannerDirectionFilter;
  direction: "bullish" | "bearish" | "neutral";
  explanation: string;
}

export interface VolumeThresholdSignal {
  rule: "volume_threshold";
  matched: boolean;
  status: "ok" | "insufficient_data";
  actualValue: number | null;
  threshold: number;
  unit: "USDT_QUOTE";
  explanation: string;
}

export interface EmaCrossoverSignal {
  rule: "ema_crossover";
  matched: boolean;
  status: "ok" | "insufficient_data";
  actualValue: "bullish" | "bearish" | "none" | null;
  threshold: CrossoverFilter;
  direction: "bullish" | "bearish" | "none";
  fastPeriod: number;
  slowPeriod: number;
  emaFast: number | null;
  emaSlow: number | null;
  prevEmaFast: number | null;
  prevEmaSlow: number | null;
  candleTime: number | null;
  isNewCandleEvent: boolean;
  explanation: string;
}

export type ScannerSignal =
  | PercentageMoveSignal
  | VolumeThresholdSignal
  | EmaCrossoverSignal;

export interface ScannerResultItem {
  symbol: string;
  name: string;
  matched: boolean;
  currentPrice: number | null;
  previousPrice: number | null;
  priceChangePercent: number | null;
  volume: number | null;
  volumeUnit: "USDT_QUOTE";
  direction: "bullish" | "bearish" | "neutral";
  indicators: {
    interval: ScannerInterval;
    ema9: number | null;
    ema21: number | null;
    prevEma9: number | null;
    prevEma21: number | null;
    sma20: number | null;
    rsi14: number | null;
    candleCount: number;
    candleTime: number | null;
  };
  signals: ScannerSignal[];
  matchedRules: string[];
  evaluatedAt: string;
  dataUpdatedAt: string | null;
}

export interface CrossoverAlertRecord {
  key: string;
  symbol: string;
  interval: ScannerInterval;
  direction: "bullish" | "bearish";
  candleTime: number;
  ema9: number;
  ema21: number;
  detectedAt: string;
}

export interface ScannerEvaluationResponse {
  results: ScannerResultItem[];
  totalEvaluated: number;
  totalMatched: number;
  filters: {
    minChangePercent: number;
    direction: ScannerDirectionFilter;
    minVolume: number;
    crossover: CrossoverFilter;
    interval: ScannerInterval;
    onlyMatched: boolean;
    limit: number;
  };
  volumeUnit: "USDT_QUOTE";
  feedStatus: ReturnType<typeof getBinanceSocketStatus>;
  recentCrossoverAlerts: CrossoverAlertRecord[];
  evaluatedAt: string;
}

const seenCrossoverKeys = new Set<string>();
const recentCrossoverAlerts: CrossoverAlertRecord[] = [];
const MAX_ALERT_HISTORY = 100;

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function toFiniteNumber(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === "") {
    return null;
  }
  const num = typeof raw === "number" ? raw : Number(raw);
  return Number.isFinite(num) ? num : null;
}

export function clearScannerCrossoverHistory(): void {
  seenCrossoverKeys.clear();
  recentCrossoverAlerts.length = 0;
}

export function getRecentCrossoverAlerts(): CrossoverAlertRecord[] {
  return [...recentCrossoverAlerts];
}

/**
 * Rule 1: Percentage Price Movement
 * Change Percentage = ((Current Price - Previous Price) / Previous Price) * 100
 */
export function evaluatePercentageMove(
  currentPrice: number | null | undefined,
  previousPrice: number | null | undefined,
  minChangePercent = 0,
  directionFilter: ScannerDirectionFilter = "all"
): PercentageMoveSignal {
  if (
    typeof currentPrice !== "number" ||
    !Number.isFinite(currentPrice) ||
    currentPrice <= 0 ||
    typeof previousPrice !== "number" ||
    !Number.isFinite(previousPrice) ||
    previousPrice <= 0
  ) {
    return {
      rule: "percentage_move",
      matched: false,
      status: "insufficient_data",
      actualValue: null,
      threshold: minChangePercent,
      directionFilter,
      direction: "neutral",
      explanation:
        "Missing or invalid price data (previous price must be positive to avoid division by zero).",
    };
  }

  const rawChange = ((currentPrice - previousPrice) / previousPrice) * 100;
  const changePercent = roundTo(rawChange, 4);
  const direction: "bullish" | "bearish" | "neutral" =
    changePercent > 0 ? "bullish" : changePercent < 0 ? "bearish" : "neutral";

  let matched = false;
  if (directionFilter === "bullish") {
    matched =
      minChangePercent === 0
        ? changePercent > 0
        : changePercent >= minChangePercent;
  } else if (directionFilter === "bearish") {
    matched =
      minChangePercent === 0
        ? changePercent < 0
        : changePercent <= -minChangePercent;
  } else {
    matched = Math.abs(changePercent) >= minChangePercent;
  }

  const sign = changePercent >= 0 ? "+" : "";
  const explanation = matched
    ? `Price moved ${sign}${changePercent.toFixed(2)}% (${direction}), meeting ${directionFilter} >= ${minChangePercent}% threshold.`
    : `Price moved ${sign}${changePercent.toFixed(2)}% (${direction}), did not meet ${directionFilter} >= ${minChangePercent}% threshold.`;

  return {
    rule: "percentage_move",
    matched,
    status: "ok",
    actualValue: changePercent,
    threshold: minChangePercent,
    directionFilter,
    direction,
    explanation,
  };
}

/**
 * Rule 2: Volume Threshold
 * Compares 24h USDT quote volume against configurable minimum threshold.
 */
export function evaluateVolumeThreshold(
  quoteVolume: number | null | undefined,
  minVolume = 0
): VolumeThresholdSignal {
  if (
    typeof quoteVolume !== "number" ||
    !Number.isFinite(quoteVolume) ||
    quoteVolume < 0
  ) {
    return {
      rule: "volume_threshold",
      matched: false,
      status: "insufficient_data",
      actualValue: null,
      threshold: minVolume,
      unit: "USDT_QUOTE",
      explanation: "Missing or invalid 24h USDT quote volume data.",
    };
  }

  const roundedVolume = roundTo(quoteVolume, 2);
  const matched = roundedVolume >= minVolume;

  return {
    rule: "volume_threshold",
    matched,
    status: "ok",
    actualValue: roundedVolume,
    threshold: minVolume,
    unit: "USDT_QUOTE",
    explanation: matched
      ? `24h USDT quote volume ${roundedVolume.toLocaleString("en-US")} meets >= ${minVolume.toLocaleString("en-US")} threshold.`
      : `24h USDT quote volume ${roundedVolume.toLocaleString("en-US")} is below ${minVolume.toLocaleString("en-US")} threshold.`,
  };
}

/**
 * Rule 3: Technical Indicator Crossing (9 EMA vs 21 EMA)
 * Reuses technicalIndicatorService EMA calculation over historical closed candles.
 */
export function evaluateEmaCrossover(
  candles: readonly CachedCandle[],
  crossoverFilter: CrossoverFilter = "any",
  fastPeriod = 9,
  slowPeriod = 21
): {
  signal: EmaCrossoverSignal;
  sma20: number | null;
  rsi14: number | null;
  candleCount: number;
} {
  const closedCandles = candles.filter((c) => c.isClosed !== false);
  const series = closedCandles.length > 0 ? closedCandles : [...candles];
  const pair = calculateEmaCrossoverPair(series, fastPeriod, slowPeriod);

  const validCloses = series
    .map((c) => c.close)
    .filter((p) => typeof p === "number" && Number.isFinite(p) && p > 0);
  const sma20 = validCloses.length >= 20 ? calculateSMA(validCloses, 20) : null;
  const rsi14 = validCloses.length > 14 ? calculateRSI(validCloses, 14) : null;

  if (
    !pair.sufficient ||
    pair.currFast === null ||
    pair.currSlow === null ||
    pair.prevFast === null ||
    pair.prevSlow === null
  ) {
    return {
      sma20,
      rsi14,
      candleCount: pair.candleCount,
      signal: {
        rule: "ema_crossover",
        matched: false,
        status: "insufficient_data",
        actualValue: null,
        threshold: crossoverFilter,
        direction: "none",
        fastPeriod,
        slowPeriod,
        emaFast: pair.currFast !== null ? roundTo(pair.currFast, 6) : null,
        emaSlow: pair.currSlow !== null ? roundTo(pair.currSlow, 6) : null,
        prevEmaFast: pair.prevFast !== null ? roundTo(pair.prevFast, 6) : null,
        prevEmaSlow: pair.prevSlow !== null ? roundTo(pair.prevSlow, 6) : null,
        candleTime: pair.candleTime,
        isNewCandleEvent: false,
        explanation: `Insufficient closed candle data (${pair.candleCount} available; need at least ${Math.max(fastPeriod, slowPeriod) + 1} for EMA ${fastPeriod}/${slowPeriod} crossover).`,
      },
    };
  }

  const bullishCross =
    pair.prevFast <= pair.prevSlow && pair.currFast > pair.currSlow;
  const bearishCross =
    pair.prevFast >= pair.prevSlow && pair.currFast < pair.currSlow;

  const direction: "bullish" | "bearish" | "none" = bullishCross
    ? "bullish"
    : bearishCross
      ? "bearish"
      : "none";

  const matched =
    crossoverFilter === "any"
      ? direction !== "none"
      : direction === crossoverFilter;

  const emaFastRounded = roundTo(pair.currFast, 6);
  const emaSlowRounded = roundTo(pair.currSlow, 6);
  const prevFastRounded = roundTo(pair.prevFast, 6);
  const prevSlowRounded = roundTo(pair.prevSlow, 6);

  let explanation: string;
  if (direction === "bullish") {
    explanation = `Bullish EMA ${fastPeriod}/${slowPeriod} crossover confirmed (prev: ${prevFastRounded} <= ${prevSlowRounded}, curr: ${emaFastRounded} > ${emaSlowRounded}).`;
  } else if (direction === "bearish") {
    explanation = `Bearish EMA ${fastPeriod}/${slowPeriod} crossover confirmed (prev: ${prevFastRounded} >= ${prevSlowRounded}, curr: ${emaFastRounded} < ${emaSlowRounded}).`;
  } else {
    const posture = pair.currFast >= pair.currSlow ? "above" : "below";
    explanation = `No EMA ${fastPeriod}/${slowPeriod} crossover on latest closed candle (EMA${fastPeriod} ${emaFastRounded} remains ${posture} EMA${slowPeriod} ${emaSlowRounded}).`;
  }

  return {
    sma20,
    rsi14,
    candleCount: pair.candleCount,
    signal: {
      rule: "ema_crossover",
      matched,
      status: "ok",
      actualValue: direction,
      threshold: crossoverFilter,
      direction,
      fastPeriod,
      slowPeriod,
      emaFast: emaFastRounded,
      emaSlow: emaSlowRounded,
      prevEmaFast: prevFastRounded,
      prevEmaSlow: prevSlowRounded,
      candleTime: pair.candleTime,
      isNewCandleEvent: false,
      explanation,
    },
  };
}

function extractTickerPrices(ticker: MarketPrice | undefined): {
  currentPrice: number | null;
  previousPrice: number | null;
  quoteVolume: number | null;
} {
  if (!ticker) {
    return { currentPrice: null, previousPrice: null, quoteVolume: null };
  }

  const currentPrice = toFiniteNumber(ticker.lastPrice || ticker.price);
  let previousPrice = toFiniteNumber(ticker.openPrice);

  if (previousPrice === null && currentPrice !== null) {
    const change = toFiniteNumber(ticker.priceChange);
    if (change !== null && currentPrice - change > 0) {
      previousPrice = currentPrice - change;
    }
  }

  const quoteVolume = toFiniteNumber(ticker.quoteVolume);

  return { currentPrice, previousPrice, quoteVolume };
}

export async function evaluateScanner(
  options: ScannerFilterOptions = {},
  ensureCache = true
): Promise<ScannerEvaluationResponse> {
  const minChangePercent = options.minChangePercent ?? 0;
  const direction = options.direction ?? "all";
  const minVolume = options.minVolume ?? 0;
  const crossover = options.crossover ?? "any";
  const interval = options.interval ?? DEFAULT_SCANNER_INTERVAL;
  const onlyMatched = options.onlyMatched ?? false;
  const limit = options.limit ?? 50;

  const targetSymbols =
    options.symbols && options.symbols.length > 0
      ? options.symbols
      : [...SUPPORTED_SYMBOLS];

  if (ensureCache) {
    await ensureKlinesCached(targetSymbols, interval, 100);
  }

  const evaluatedAt = new Date().toISOString();
  const results: ScannerResultItem[] = [];

  for (const symbol of targetSymbols) {
    const ticker = getMarketPrice(symbol);
    const { candles } = getCachedCandles(symbol, interval);
    const meta = SYMBOL_METADATA_MAP.get(symbol);

    const { currentPrice, previousPrice, quoteVolume } =
      extractTickerPrices(ticker);

    const priceSignal = evaluatePercentageMove(
      currentPrice,
      previousPrice,
      minChangePercent,
      direction
    );

    const volumeSignal = evaluateVolumeThreshold(quoteVolume, minVolume);

    const {
      signal: crossoverSignal,
      sma20,
      rsi14,
      candleCount,
    } = evaluateEmaCrossover(candles, crossover);

    if (
      crossoverSignal.direction !== "none" &&
      crossoverSignal.candleTime !== null &&
      crossoverSignal.emaFast !== null &&
      crossoverSignal.emaSlow !== null
    ) {
      const dedupKey = `${symbol}:${interval}:${crossoverSignal.candleTime}:${crossoverSignal.direction}`;
      if (!seenCrossoverKeys.has(dedupKey)) {
        seenCrossoverKeys.add(dedupKey);
        crossoverSignal.isNewCandleEvent = true;

        recentCrossoverAlerts.unshift({
          key: dedupKey,
          symbol,
          interval,
          direction: crossoverSignal.direction,
          candleTime: crossoverSignal.candleTime,
          ema9: crossoverSignal.emaFast,
          ema21: crossoverSignal.emaSlow,
          detectedAt: evaluatedAt,
        });

        if (recentCrossoverAlerts.length > MAX_ALERT_HISTORY) {
          const evicted = recentCrossoverAlerts.pop();
          if (evicted) {
            seenCrossoverKeys.delete(evicted.key);
          }
        }
      }
    }

    const signals: ScannerSignal[] = [
      priceSignal,
      volumeSignal,
      crossoverSignal,
    ];
    const matchedRules = signals
      .filter((sig) => sig.matched)
      .map((sig) => sig.rule);

    const isPriceFilterActive = minChangePercent > 0 || direction !== "all";
    const isVolumeFilterActive = minVolume > 0;
    const isCrossoverFilterActive = crossover !== "any";
    const anyFilterActive =
      isPriceFilterActive || isVolumeFilterActive || isCrossoverFilterActive;

    const overallMatched = !anyFilterActive
      ? priceSignal.status === "ok" &&
        volumeSignal.status === "ok" &&
        (priceSignal.matched || volumeSignal.matched || crossoverSignal.matched)
      : (!isPriceFilterActive || priceSignal.matched) &&
        (!isVolumeFilterActive || volumeSignal.matched) &&
        (!isCrossoverFilterActive || crossoverSignal.matched);

    const overallDirection: "bullish" | "bearish" | "neutral" =
      crossoverSignal.direction !== "none"
        ? crossoverSignal.direction
        : priceSignal.direction;

    results.push({
      symbol,
      name: meta?.name ?? symbol,
      matched: overallMatched,
      currentPrice,
      previousPrice,
      priceChangePercent: priceSignal.actualValue,
      volume: volumeSignal.actualValue,
      volumeUnit: "USDT_QUOTE",
      direction: overallDirection,
      indicators: {
        interval,
        ema9: crossoverSignal.emaFast,
        ema21: crossoverSignal.emaSlow,
        prevEma9: crossoverSignal.prevEmaFast,
        prevEma21: crossoverSignal.prevEmaSlow,
        sma20: sma20 !== null ? roundTo(sma20, 6) : null,
        rsi14: rsi14 !== null ? roundTo(rsi14, 2) : null,
        candleCount,
        candleTime: crossoverSignal.candleTime,
      },
      signals,
      matchedRules,
      evaluatedAt,
      dataUpdatedAt: ticker?.updatedAt ? ticker.updatedAt.toISOString() : null,
    });
  }

  const totalMatched = results.filter((item) => item.matched).length;
  const filtered = onlyMatched
    ? results.filter((item) => item.matched)
    : results;

  filtered.sort((a, b) => {
    if (a.matched !== b.matched) {
      return a.matched ? -1 : 1;
    }
    const aPct = Math.abs(a.priceChangePercent ?? -1);
    const bPct = Math.abs(b.priceChangePercent ?? -1);
    return bPct - aPct;
  });

  return {
    results: filtered.slice(0, limit),
    totalEvaluated: results.length,
    totalMatched,
    filters: {
      minChangePercent,
      direction,
      minVolume,
      crossover,
      interval,
      onlyMatched,
      limit,
    },
    volumeUnit: "USDT_QUOTE",
    feedStatus: getBinanceSocketStatus(),
    recentCrossoverAlerts: getRecentCrossoverAlerts().slice(0, 10),
    evaluatedAt,
  };
}
