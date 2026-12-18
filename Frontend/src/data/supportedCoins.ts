import type { KlineInterval } from "../services/binanceService";

export interface SupportedCoin {
  symbol: string;
  baseAsset: string;
  name: string;
}

export const SUPPORTED_COINS: readonly SupportedCoin[] = [
  { symbol: "BTCUSDT", baseAsset: "BTC", name: "Bitcoin" },
  { symbol: "ETHUSDT", baseAsset: "ETH", name: "Ethereum" },
  { symbol: "BNBUSDT", baseAsset: "BNB", name: "BNB" },
  { symbol: "SOLUSDT", baseAsset: "SOL", name: "Solana" },
  { symbol: "XRPUSDT", baseAsset: "XRP", name: "XRP" },
  { symbol: "ADAUSDT", baseAsset: "ADA", name: "Cardano" },
  { symbol: "DOGEUSDT", baseAsset: "DOGE", name: "Dogecoin" },
  { symbol: "AVAXUSDT", baseAsset: "AVAX", name: "Avalanche" },
  { symbol: "LINKUSDT", baseAsset: "LINK", name: "Chainlink" },
  { symbol: "DOTUSDT", baseAsset: "DOT", name: "Polkadot" },
] as const;

export const AI_TIMEFRAMES: { value: KlineInterval; label: string }[] = [
  { value: "15m", label: "15 minutes (15m)" },
  { value: "1h", label: "1 hour (1h)" },
  { value: "4h", label: "4 hours (4h)" },
  { value: "1d", label: "1 day (1d)" },
  { value: "1w", label: "1 week (1w)" },
];

export const INDICATOR_PERIOD_OPTIONS = [7, 14, 20] as const;

export function getCoinDisplayName(symbol: string): string {
  const upper = symbol.toUpperCase();
  const match = SUPPORTED_COINS.find((c) => c.symbol === upper);
  return match ? `${match.name} (${match.baseAsset})` : upper;
}

export function formatCurrencyValue(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "Unavailable";
  }

  const abs = Math.abs(value);
  const minDigits = abs > 0 && abs < 1 ? 4 : 2;
  const maxDigits = abs > 0 && abs < 1 ? 6 : 2;

  return `$${value.toLocaleString("en-US", {
    minimumFractionDigits: minDigits,
    maximumFractionDigits: maxDigits,
  })}`;
}

export function formatNumericMetric(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "Unavailable";
  }

  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  });
}

export function formatVolumeValue(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "Unavailable";
  }

  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatPercentageValue(
  value: number | null | undefined
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "Unavailable";
  }

  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}

export function formatTimestamp(value: string | null | undefined): string {
  if (!value) {
    return "Unavailable";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}
