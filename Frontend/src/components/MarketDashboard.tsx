
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getMarketTicker,
  type CryptoTicker,
} from "../services/marketService";
import { useLiveMarket, type LiveTicker } from "../services/liveMarket";
import { SUPPORTED_COINS } from "../data/supportedCoins";
import CoinIcon from "../pages/CoinIcon";

import {
  Search,
  RefreshCw,
  Star,
  TrendingUp,
  TrendingDown,
  Clock,
  AlertCircle,
  ArrowUpDown,
  BarChart3,
  Coins,
  Activity,
  Wallet,
} from "lucide-react";

const coins = [
  { symbol: "BTCUSDT", name: "Bitcoin", short: "BTC", icon: "BTC" },
  { symbol: "ETHUSDT", name: "Ethereum", short: "ETH", icon: "ETH" },
  { symbol: "BNBUSDT", name: "BNB", short: "BNB", icon: "BNB" },
  { symbol: "SOLUSDT", name: "Solana", short: "SOL", icon: "SOL" },
  { symbol: "XRPUSDT", name: "XRP", short: "XRP", icon: "XRP" },
];

// Holdings used for portfolio value calculation. Value is computed dynamically
// from live Binance prices (not static/random).
const DEMO_HOLDINGS: Record<string, number> = {
  BTCUSDT: 0.05,
  ETHUSDT: 0.75,
  BNBUSDT: 5,
  SOLUSDT: 20,
  XRPUSDT: 1000,
};

type SortOption = "price" | "change" | "volume" | "trades";

const formatPrice = (value: string) =>
  Number(value).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 6,
  });

const formatSignedPrice = (value: string) => {
  const n = Number(value);
  const sign = n >= 0 ? "+" : "-";
  return `${sign}${Math.abs(n).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 6,
  })}`;
};

const formatVolume = (value: string) =>
  Number(value).toLocaleString("en-US", {
    maximumFractionDigits: 2,
  });

const formatCount = (value?: number) =>
  typeof value === "number" ? value.toLocaleString("en-US") : "--";

const MarketDashboard = () => {
  const [restMarketData, setRestMarketData] = useState<CryptoTicker[]>([]);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("volume");
  const [selectedPairs, setSelectedPairs] = useState<string[]>([]);
  const [showSelectedOnly, setShowSelectedOnly] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const { livePrices, liveStatus } = useLiveMarket();
  const liveStatusRef = useRef(liveStatus);

  useEffect(() => {
    liveStatusRef.current = liveStatus;
  }, [liveStatus]);

  const applyMarketResults = useCallback((results: CryptoTicker[]) => {
    setRestMarketData((previous) => {
      const bySymbol = new Map(previous.map((item) => [item.symbol, item]));
      results.forEach((item) => {
        bySymbol.set(item.symbol, { ...bySymbol.get(item.symbol), ...item });
      });
      return coins
        .map((coin) => bySymbol.get(coin.symbol))
        .filter((item): item is CryptoTicker => Boolean(item));
    });
    setLastUpdated(new Date());
    setError("");
  }, []);

  const fetchMarketData = useCallback(async () => {
    setRefreshing(true);

    try {
      const results = await Promise.all(
        coins.map((coin) => getMarketTicker(coin.symbol))
      );
      applyMarketResults(results);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load market data"
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [applyMarketResults]);

  useEffect(() => {
    let active = true;

    const loadInitial = async () => {
      try {
        const results = await Promise.all(
          coins.map((coin) => getMarketTicker(coin.symbol))
        );
        if (active) {
          applyMarketResults(results);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load market data"
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void loadInitial();

    const interval = setInterval(() => {
      if (liveStatusRef.current !== "live" && !document.hidden) {
        void fetchMarketData();
      }
    }, 30000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [applyMarketResults, fetchMarketData]);

  const marketData = useMemo(() => {
    if (livePrices.length === 0) {
      return restMarketData;
    }

    const bySymbol = new Map(
      restMarketData.map((item) => [item.symbol, item])
    );

    livePrices.forEach((item: LiveTicker) => {
      const current = bySymbol.get(item.symbol);

      bySymbol.set(item.symbol, {
        symbol: item.symbol,
        priceChange: item.priceChange || current?.priceChange || "0",
        priceChangePercent:
          item.priceChangePercent || current?.priceChangePercent || "0",
        weightedAvgPrice:
          item.weightedAvgPrice || current?.weightedAvgPrice || item.lastPrice,
        lastPrice: item.lastPrice || item.price,
        openPrice: item.openPrice || current?.openPrice,
        highPrice: item.highPrice || current?.highPrice || item.lastPrice,
        lowPrice: item.lowPrice || current?.lowPrice || item.lastPrice,
        volume: item.volume || current?.volume || "0",
        quoteVolume: item.quoteVolume || current?.quoteVolume || "0",
        tradeCount: item.tradeCount ?? current?.count,
        bidPrice: item.bidPrice || current?.bidPrice,
        askPrice: item.askPrice || current?.askPrice,
        count: item.tradeCount ?? current?.count,
      });
    });

    return Array.from(bySymbol.values());
  }, [restMarketData, livePrices]);

  const displayLastUpdated = useMemo(() => {
    let latestMs = lastUpdated ? lastUpdated.getTime() : 0;

    livePrices.forEach((item) => {
      if (item.updatedAt) {
        const ms = new Date(item.updatedAt).getTime();
        if (Number.isFinite(ms) && ms > latestMs) {
          latestMs = ms;
        }
      }
    });

    return latestMs > 0 ? new Date(latestMs) : null;
  }, [lastUpdated, livePrices]);

  const toggleSelected = (symbol: string) => {
    setSelectedPairs((previous) =>
      previous.includes(symbol)
        ? previous.filter((item) => item !== symbol)
        : [...previous, symbol]
    );
  };

  const getCoin = useCallback((symbol: string) => {
    const upper = symbol.toUpperCase();
    const primary = coins.find((coin) => coin.symbol === upper);
    if (primary) return primary;

    const supported = SUPPORTED_COINS.find((coin) => coin.symbol === upper);
    if (supported) {
      return {
        symbol: supported.symbol,
        name: supported.name,
        short: supported.baseAsset,
        icon: supported.baseAsset,
      };
    }

    const short = upper.replace(/USDT$/i, "");
    return {
      symbol: upper,
      name: upper,
      short,
      icon: short,
    };
  }, []);

  const filteredData = useMemo(() => {
    const query = search.toLowerCase();

    return marketData
      .filter((item) => {
        const coin = getCoin(item.symbol);

        const matchesSearch =
          item.symbol.toLowerCase().includes(query) ||
          coin.name.toLowerCase().includes(query) ||
          coin.short.toLowerCase().includes(query);

        const matchesSelected =
          !showSelectedOnly ||
          selectedPairs.includes(item.symbol);

        return matchesSearch && matchesSelected;
      })
      .sort((a, b) => {
        if (sortBy === "price") {
          return Number(b.lastPrice) - Number(a.lastPrice);
        }

        if (sortBy === "change") {
          return (
            Number(b.priceChangePercent) -
            Number(a.priceChangePercent)
          );
        }

        return Number(b.quoteVolume) - Number(a.quoteVolume);
      });
  }, [marketData, search, sortBy, selectedPairs, showSelectedOnly, getCoin]);

  const topPerformer = useMemo(
    () =>
      marketData.length
        ? [...marketData].sort(
            (a, b) =>
              Number(b.priceChangePercent) -
              Number(a.priceChangePercent)
          )[0]
        : undefined,
    [marketData]
  );

  const totalVolume = marketData.reduce(
    (total, item) => total + Number(item.quoteVolume || 0),
    0
  );

  const totalTrades = marketData.reduce(
    (total, item) => total + Number(item.count || item.tradeCount || 0),
    0
  );

  // Portfolio value is computed dynamically from live Binance prices.
  // Holdings amounts are predefined; total value is computed from live prices (not static).
  const portfolio = useMemo(() => {
    let value = 0;
    let prev = 0;
    let hasData = false;

    for (const [symbol, qty] of Object.entries(DEMO_HOLDINGS)) {
      const ticker = marketData.find((item) => item.symbol === symbol);
      const price = Number(ticker?.lastPrice || 0);
      const change = Number(ticker?.priceChange || 0);
      if (price > 0) {
        hasData = true;
        value += qty * price;
        prev += qty * (price - change);
      }
    }

    const changeValue = value - prev;
    const changePct = prev > 0 ? (changeValue / prev) * 100 : 0;

    const holdings = Object.entries(DEMO_HOLDINGS).map(([symbol, qty]) => {
      const ticker = marketData.find((item) => item.symbol === symbol);
      const coin = coins.find((c) => c.symbol === symbol);
      const price = Number(ticker?.lastPrice || 0);
      return {
        symbol,
        name: coin?.name || symbol,
        short: coin?.short || symbol.replace("USDT", ""),
        qty,
        price,
        value: qty * price,
      };
    });

    return { value, prev, changeValue, changePct, hasData, holdings };
  }, [marketData]);

  const stats = [
    {
      title: "Tracked Assets",
      value: coins.length.toString().padStart(2, "0"),
      subtitle: "Cryptocurrencies tracked",
      icon: Coins,
      iconColor: "text-sky-400",
      iconBg: "bg-sky-400/10",
    },
    {
      title: "Selected Pairs",
      value: selectedPairs.length.toString().padStart(2, "0"),
      subtitle: "Watchlist pairs",
      icon: Wallet,
      iconColor: "text-violet-400",
      iconBg: "bg-violet-400/10",
    },
    {
      title: "Top Performer",
      value: topPerformer
        ? getCoin(topPerformer.symbol)?.short || topPerformer.symbol
        : "--",
      subtitle: topPerformer
        ? `${Number(topPerformer.priceChangePercent) >= 0 ? "+" : ""}${Number(topPerformer.priceChangePercent).toFixed(2)}% (${formatSignedPrice(topPerformer.priceChange)})`
        : "Waiting for live data",
      icon: TrendingUp,
      iconColor: "text-emerald-400",
      iconBg: "bg-emerald-400/10",
    },
    {
      title: "24h Trading Volume",
      value: `$${(totalVolume / 1_000_000).toFixed(2)}M`,
      subtitle: `Combined volume • ${totalTrades.toLocaleString("en-US")} trades`,
      icon: BarChart3,
      iconColor: "text-amber-400",
      iconBg: "bg-amber-400/10",
    },
  ];

  return (
    <div className="min-h-full w-full space-y-7 text-slate-100">

      {/* Page Heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-medium text-sky-400">
            <Activity size={15} />
            MARKET CENTER
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Market Overview
          </h1>

          <p className="mt-2 text-sm text-slate-400">
            Monitor cryptocurrency prices and market performance.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchMarketData}
          disabled={refreshing}
          className="cp-primary-btn gap-1.5 self-start text-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:self-auto"
        >
          <RefreshCw
            size={15}
            className={refreshing ? "animate-spin" : ""}
          />
          {refreshing ? "Refreshing..." : "Refresh Data"}
        </button>
      </div>

      {/* Last Updated */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
        <span className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          Live data from Binance
        </span>

        <span className="text-slate-600">•</span>

        <span className="flex items-center gap-1.5">
          <Clock size={13} />
          {displayLastUpdated
            ? `Updated at ${displayLastUpdated.toLocaleTimeString()}`
            : "Waiting for market data"}
        </span>
      </div>

      {/* Error State */}
      {error && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3 text-sm text-red-300">
            <AlertCircle size={19} />
            {error}
          </div>

          <button
            onClick={fetchMarketData}
            className="rounded-lg bg-red-500/20 px-4 py-2 text-sm font-semibold text-red-200 hover:bg-red-500/30"
          >
            Try Again
          </button>
        </div>
      )}

      {/* Portfolio Overview (dynamic, based on live Binance prices) */}
      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-[#151e2d] shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-800 p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-bold text-white">Total Portfolio Value</h2>
            <p className="mt-1 text-sm text-slate-400">
              Calculated from live Binance prices
            </p>
          </div>
          <span className="w-fit rounded-full border border-sky-500/20 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-300">
            Live from Binance
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 p-5 lg:grid-cols-3">
          <div className="lg:col-span-1">
            <p className="text-sm font-medium text-slate-400">Current value</p>
            <div className="mt-3 text-3xl font-bold tracking-tight text-white">
              {portfolio.hasData
                ? portfolio.value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 })
                : "--"}
            </div>
            <div className={`mt-2 flex items-center gap-2 text-sm font-semibold ${portfolio.changeValue >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
              {portfolio.hasData ? (
                <>
                  {portfolio.changeValue >= 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
                  <span>
                    {portfolio.changeValue >= 0 ? "+" : "-"}
                    {Math.abs(portfolio.changeValue).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 })}
                    {" "}({portfolio.changePct >= 0 ? "+" : ""}{portfolio.changePct.toFixed(2)}%) 24h
                  </span>
                </>
              ) : (
                <span className="text-slate-500">Waiting for live prices…</span>
              )}
            </div>

            <div className="mt-5 space-y-2 text-xs text-slate-400">
              <div className="flex items-center justify-between">
                <span>Holdings</span>
                <span className="text-slate-200">{portfolio.holdings.length} assets</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Pricing source</span>
                <span className="text-slate-200">Binance (live)</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-medium text-slate-300">Holdings breakdown</p>
              <p className="text-xs text-slate-500">Value = holding × live price</p>
            </div>
            <div className="space-y-3">
              {portfolio.holdings.map((h) => {
                const pct = portfolio.value > 0 ? (h.value / portfolio.value) * 100 : 0;
                return (
                  <div key={h.symbol} className="rounded-xl border border-slate-800 bg-[#101827]/60 p-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-700 bg-slate-800 text-[10px] font-bold text-sky-300">
                          <CoinIcon baseAsset={h.short} name={h.name} size={28} />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-white">{h.name}</p>
                          <p className="text-xs text-slate-500">{h.qty} {h.short} @ {h.price ? formatPrice(String(h.price)) : "--"}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold tabular-nums text-white">
                          {h.value ? h.value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }) : "--"}
                        </p>
                        <p className="text-xs tabular-nums text-slate-500">{pct.toFixed(1)}%</p>
                      </div>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div className="h-full rounded-full bg-sky-500/70" style={{ width: `${Math.min(100, pct)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div
              key={stat.title}
              className="group rounded-2xl border border-slate-800 bg-[#151e2d] p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:border-slate-600 hover:shadow-lg"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-400">
                    {stat.title}
                  </p>

                  <h3 className="mt-3 text-2xl font-bold tracking-tight text-white">
                    {loading ? "--" : stat.value}
                  </h3>

                  <p className="mt-2 text-xs text-slate-500">
                    {loading ? "Loading data..." : stat.subtitle}
                  </p>
                </div>

                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl ${stat.iconBg}`}
                >
                  <Icon size={21} className={stat.iconColor} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Market Table Section */}
      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-[#151e2d] shadow-sm">

        {/* Table Heading */}
        <div className="flex flex-col justify-between gap-4 border-b border-slate-800 p-5 lg:flex-row lg:items-center">
          <div>
            <h2 className="text-lg font-bold text-white">
              Cryptocurrency Markets
            </h2>

            <p className="mt-1 text-sm text-slate-400">
              Live prices and 24-hour market statistics.
            </p>
          </div>

          <span className="w-fit rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-400">
            {marketData.length} Pairs Tracked
          </span>
        </div>

        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-slate-800 p-5 xl:flex-row">
          <div className="relative flex-1">
            <Search
              size={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500"
            />

            <input
              type="text"
              placeholder="Search by coin name or symbol..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-[#101827] py-3 pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/10"
            />
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative">
              <ArrowUpDown
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as SortOption)
                }
                className="w-full appearance-none rounded-xl border border-slate-700 bg-[#101827] py-3 pl-9 pr-9 text-sm text-slate-200 outline-none focus:border-sky-500 sm:w-48"
              >
                <option value="volume">Sort by Volume</option>
                <option value="price">Sort by Price</option>
                <option value="change">Sort by 24h Change</option>
                <option value="trades">Sort by Trades</option>
              </select>
            </div>

            <button
              onClick={() => setShowSelectedOnly(!showSelectedOnly)}
              className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium transition ${
                showSelectedOnly
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-400"
                  : "border-slate-700 bg-[#101827] text-slate-300 hover:bg-slate-800"
              }`}
            >
              <Star
                size={16}
                fill={showSelectedOnly ? "currentColor" : "none"}
              />
              Favorites ({selectedPairs.length})
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1280px] text-left">
            <thead className="bg-[#101827]">
              <tr className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="px-5 py-4">Favorite</th>
                <th className="px-5 py-4">Asset</th>
                <th className="px-5 py-4 text-right">Price</th>
                <th className="px-5 py-4 text-right">24h Change</th>
                <th className="px-5 py-4 text-right">24h Change ($)</th>
                <th className="px-5 py-4 text-right">24h High</th>
                <th className="px-5 py-4 text-right">24h Low</th>
                <th className="px-5 py-4 text-right">Volume (USDT)</th>
                <th className="px-5 py-4 text-right">Trades (24h)</th>
                <th className="px-5 py-4 text-right">Bid / Ask</th>
                <th className="px-5 py-4 text-right">Spread</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-800/80">
              {filteredData.map((item) => {
                const coin = getCoin(item.symbol);
                const positive =
                  Number(item.priceChangePercent) >= 0;
                const selected =
                  selectedPairs.includes(item.symbol);

                return (
                  <tr
                    key={item.symbol}
                    className="transition-colors hover:bg-slate-800/40"
                  >
                    <td className="px-5 py-5">
                      <button
                        onClick={() => toggleSelected(item.symbol)}
                        aria-label={
                          selected
                            ? "Remove favorite"
                            : "Add favorite"
                        }
                        className={`rounded-lg p-2 transition hover:bg-slate-700 ${
                          selected
                            ? "text-amber-400"
                            : "text-slate-500 hover:text-amber-400"
                        }`}
                      >
                        <Star
                          size={18}
                          fill={selected ? "currentColor" : "none"}
                        />
                      </button>
                    </td>

                    <td className="px-5 py-5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-700 bg-slate-800 text-xs font-bold text-sky-300">
                          <CoinIcon
                            baseAsset={coin.short}
                            name={coin.name}
                            size={32}
                          />
                        </div>

                        <div>
                          <p className="text-sm font-semibold text-white">
                            {coin.name}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {coin.short}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-5 text-right text-sm font-semibold tabular-nums text-white">
                      {formatPrice(item.lastPrice)}
                    </td>

                    <td className="px-5 py-5 text-right">
                      <span
                        className={`inline-flex items-center justify-end gap-1 text-sm font-semibold tabular-nums ${
                          positive
                            ? "text-emerald-400"
                            : "text-rose-400"
                        }`}
                      >
                        {positive ? (
                          <TrendingUp size={15} />
                        ) : (
                          <TrendingDown size={15} />
                        )}

                        {positive ? "+" : ""}
                        {Number(item.priceChangePercent).toFixed(2)}%
                      </span>
                    </td>

                    <td className={`px-5 py-5 text-right text-sm font-semibold tabular-nums ${positive ? "text-emerald-400" : "text-rose-400"}`}>
                      {formatSignedPrice(item.priceChange)}
                    </td>

                    <td className="px-5 py-5 text-right text-sm tabular-nums text-slate-300">
                      {formatPrice(item.highPrice)}
                    </td>

                    <td className="px-5 py-5 text-right text-sm tabular-nums text-slate-300">
                      {formatPrice(item.lowPrice)}
                    </td>

                    <td className="px-5 py-5 text-right text-sm tabular-nums text-slate-300">
                      {formatVolume(item.quoteVolume)}
                    </td>

                    <td className="px-5 py-5 text-right text-sm tabular-nums text-slate-300">
                      {formatCount(item.count ?? item.tradeCount)}
                    </td>

                    <td className="px-5 py-5 text-right text-xs tabular-nums text-slate-300">
                      <div>{item.bidPrice ? formatPrice(item.bidPrice) : "--"}</div>
                      <div className="text-slate-500">{item.askPrice ? formatPrice(item.askPrice) : "--"}</div>
                    </td>

                    <td className="px-5 py-5 text-right text-sm tabular-nums text-slate-300">
                      {item.bidPrice && item.askPrice
                        ? formatPrice(String(Math.max(0, Number(item.askPrice) - Number(item.bidPrice))))
                        : "--"}
                    </td>
                  </tr>
                );
              })}

              {loading && (
                <tr>
                  <td
                    colSpan={11}
                    className="px-5 py-12 text-center text-sm text-slate-400"
                  >
                    <RefreshCw
                      size={22}
                      className="mx-auto mb-3 animate-spin text-sky-400"
                    />
                    Loading market information...
                  </td>
                </tr>
              )}

              {!loading && filteredData.length === 0 && (
                <tr>
                  <td
                    colSpan={11}
                    className="px-5 py-14 text-center"
                  >
                    <Search
                      size={28}
                      className="mx-auto mb-3 text-slate-600"
                    />
                    <p className="font-medium text-slate-300">
                      No cryptocurrencies found
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Try another search or change your filters.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer */}
        <div className="flex flex-col justify-between gap-2 border-t border-slate-800 bg-[#101827]/60 px-5 py-4 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>
            Showing{" "}
            <span className="font-semibold text-slate-300">
              {filteredData.length}
            </span>{" "}
            of {marketData.length} trading pairs
          </p>

          <p className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            {liveStatus === "live"
              ? "Live websocket updates"
              : "Reconnecting to live prices"}
          </p>
        </div>
      </section>
    </div>
  );
};

export default MarketDashboard;
