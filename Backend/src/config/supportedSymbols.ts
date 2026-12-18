export interface SupportedSymbolInfo {
  symbol: string;
  baseAsset: string;
  quoteAsset: string;
  name: string;
}

export const SUPPORTED_SYMBOL_LIST: readonly SupportedSymbolInfo[] = [
  { symbol: "BTCUSDT", baseAsset: "BTC", quoteAsset: "USDT", name: "Bitcoin" },
  { symbol: "ETHUSDT", baseAsset: "ETH", quoteAsset: "USDT", name: "Ethereum" },
  { symbol: "BNBUSDT", baseAsset: "BNB", quoteAsset: "USDT", name: "BNB" },
  { symbol: "SOLUSDT", baseAsset: "SOL", quoteAsset: "USDT", name: "Solana" },
  { symbol: "XRPUSDT", baseAsset: "XRP", quoteAsset: "USDT", name: "XRP" },
  { symbol: "ADAUSDT", baseAsset: "ADA", quoteAsset: "USDT", name: "Cardano" },
  { symbol: "DOGEUSDT", baseAsset: "DOGE", quoteAsset: "USDT", name: "Dogecoin" },
  { symbol: "AVAXUSDT", baseAsset: "AVAX", quoteAsset: "USDT", name: "Avalanche" },
  { symbol: "LINKUSDT", baseAsset: "LINK", quoteAsset: "USDT", name: "Chainlink" },
  { symbol: "DOTUSDT", baseAsset: "DOT", quoteAsset: "USDT", name: "Polkadot" },
] as const;

export const SUPPORTED_SYMBOLS: readonly string[] = SUPPORTED_SYMBOL_LIST.map(
  (item) => item.symbol
);

export const SYMBOL_METADATA_MAP: ReadonlyMap<string, SupportedSymbolInfo> =
  new Map(SUPPORTED_SYMBOL_LIST.map((item) => [item.symbol, item]));

export const SCANNER_INTERVALS = ["15m", "1h", "4h", "1d"] as const;
export type ScannerInterval = (typeof SCANNER_INTERVALS)[number];

export const DEFAULT_SCANNER_INTERVAL: ScannerInterval = "1h";

export const BINANCE_KLINE_INTERVALS = [
  "1m", "3m", "5m", "15m", "30m",
  "1h", "2h", "4h", "6h", "8h", "12h",
  "1d", "3d", "1w", "1M",
] as const;

export const MARKET_KLINE_INTERVALS = [
  "1m", "5m", "15m", "30m",
  "1h", "4h", "1d", "1w", "1M",
] as const;

export const SYMBOL_PATTERN = /^[A-Z0-9]{5,20}$/;

const BINANCE_INTERVAL_SET = new Set<string>(BINANCE_KLINE_INTERVALS);
const MARKET_INTERVAL_SET = new Set<string>(MARKET_KLINE_INTERVALS);

export function normalizeSymbol(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim().toUpperCase();
  return trimmed.length > 0 ? trimmed : null;
}

export function isValidSymbolFormat(symbol: unknown): symbol is string {
  return typeof symbol === "string" && SYMBOL_PATTERN.test(symbol.trim().toUpperCase());
}

export function isSupportedSymbol(symbol: string): boolean {
  return SYMBOL_METADATA_MAP.has(symbol.toUpperCase());
}

export function isSupportedScannerInterval(
  interval: string
): interval is ScannerInterval {
  return (SCANNER_INTERVALS as readonly string[]).includes(interval);
}

export function isSupportedBinanceInterval(interval: unknown): interval is string {
  return typeof interval === "string" && BINANCE_INTERVAL_SET.has(interval);
}

export function isSupportedMarketInterval(interval: unknown): interval is string {
  return typeof interval === "string" && MARKET_INTERVAL_SET.has(interval);
}
