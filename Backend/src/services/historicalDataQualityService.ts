
import type { Candle } from "./binanceService.js";

export interface MissingCandleGap {
  after: number;
  before: number;
  missingIntervals: number;
}

export interface HistoricalDataQuality {
  totalCandles: number;
  invalidTimestamps: number;
  futureCandles: number;
  incompleteCandles: number;
  duplicates: number;
  isChronological: boolean;
  missingGaps: MissingCandleGap[];
  totalMissingCandles: number;
  isValid: boolean;
  warnings: string[];
}

// Calculate the next candle's opening timestamp
const getNextOpenTime = (
  timestamp: number,
  interval: string,
): number => {
  if (interval === "1M") {
    const date = new Date(timestamp);
    date.setUTCMonth(date.getUTCMonth() + 1);
    return date.getTime();
  }

  const match = interval.match(/^(\d+)([mhdw])$/);

  if (!match) {
    throw new Error("Unsupported historical interval");
  }

  const amount = Number(match[1]);
  const unit = match[2];

  const unitMilliseconds: Record<string, number> = {
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
    w: 7 * 24 * 60 * 60 * 1000,
  };

  return timestamp + amount * unitMilliseconds[unit];
};

// Analyze historical candle data quality
export const analyzeHistoricalDataQuality = (
  candles: Candle[],
  interval: string,
  now: number = Date.now(),
): HistoricalDataQuality => {
  if (!Array.isArray(candles)) {
    throw new Error("Historical candles must be an array");
  }

  if (!Number.isFinite(now)) {
    throw new Error("Invalid current timestamp");
  }

  // Validate interval before processing
  getNextOpenTime(now, interval);

  const warnings: string[] = [];
  const missingGaps: MissingCandleGap[] = [];

  let invalidTimestamps = 0;
  let futureCandles = 0;
  let incompleteCandles = 0;
  let duplicates = 0;
  let isChronological = true;

  const seenTimestamps = new Set<number>();

  // Check each candle
  for (const candle of candles) {
    const validTimestamp =
      Number.isSafeInteger(candle.openTime) &&
      Number.isSafeInteger(candle.closeTime) &&
      candle.openTime >= 0 &&
      candle.closeTime >= candle.openTime;

    if (!validTimestamp) {
      invalidTimestamps++;
      continue;
    }

    if (candle.openTime > now) {
      futureCandles++;
    }

    // A candle is incomplete until its close time has passed
    if (candle.closeTime >= now) {
        incompleteCandles++;
      }

    if (seenTimestamps.has(candle.openTime)) {
      duplicates++;
    }

    seenTimestamps.add(candle.openTime);
  }

  // Check chronological order
  for (let i = 1; i < candles.length; i++) {
    if (candles[i].openTime <= candles[i - 1].openTime) {
      isChronological = false;
      break;
    }
  }

  // Detect missing intervals between consecutive candles
  for (let i = 0; i < candles.length - 1; i++) {
    const current = candles[i];
    const next = candles[i + 1];

    if (
      !Number.isSafeInteger(current.openTime) ||
      !Number.isSafeInteger(next.openTime) ||
      next.openTime <= current.openTime
    ) {
      continue;
    }

    let expectedNext = getNextOpenTime(
      current.openTime,
      interval,
    );

    let missingIntervals = 0;

    // Prevent excessive processing for unusually large gaps
    while (
      expectedNext < next.openTime &&
      missingIntervals < 10000
    ) {
      missingIntervals++;
      expectedNext = getNextOpenTime(
        expectedNext,
        interval,
      );
    }

    if (missingIntervals > 0 || expectedNext !== next.openTime) {
  missingGaps.push({
    after: current.openTime,
    before: next.openTime,
    missingIntervals:
      expectedNext === next.openTime
        ? missingIntervals
        : missingIntervals + 1,
  });
}
  }

  const totalMissingCandles = missingGaps.reduce(
    (total, gap) => total + gap.missingIntervals,
    0,
  );

  // Generate quality warnings
  if (invalidTimestamps > 0) {
    warnings.push("Invalid candle timestamps detected");
  }

  if (futureCandles > 0) {
    warnings.push("Future candle timestamps detected");
  }

if (incompleteCandles > 0) {
  warnings.push(
    "Unclosed candles detected (current market candle may still be forming)"
  );
}

  if (duplicates > 0) {
    warnings.push("Duplicate candle timestamps detected");
  }

  if (!isChronological) {
    warnings.push("Historical candles are not chronological");
  }

  if (missingGaps.length > 0) {
    warnings.push("Missing historical candle intervals detected");
  }

  return {
    totalCandles: candles.length,
    invalidTimestamps,
    futureCandles,
    incompleteCandles,
    duplicates,
    isChronological,
    missingGaps,
    totalMissingCandles,
    isValid:
      invalidTimestamps === 0 &&
      futureCandles === 0 &&
      duplicates === 0 &&
      isChronological,
    warnings,
  };
};
