import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { LoadingState } from "../components/ui/LoadingState";
import { PageHeader } from "../components/ui/PageHeader";
import { useLiveMarket } from "../services/liveMarket";
import { getMarketTicker, type CryptoTicker } from "../services/marketService";

const MARKET_COINS = [
  { symbol: "BTCUSDT", name: "Bitcoin" },
  { symbol: "ETHUSDT", name: "Ethereum" },
  { symbol: "BNBUSDT", name: "BNB" },
  { symbol: "SOLUSDT", name: "Solana" },
  { symbol: "XRPUSDT", name: "XRP" },
  { symbol: "ADAUSDT", name: "Cardano" },
  { symbol: "DOGEUSDT", name: "Dogecoin" },
  { symbol: "AVAXUSDT", name: "Avalanche" },
  { symbol: "LINKUSDT", name: "Chainlink" },
  { symbol: "DOTUSDT", name: "Polkadot" },
];

export function MarketsPage() {
  const { livePrices } = useLiveMarket();
  const [restTickers, setRestTickers] = useState<CryptoTicker[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    Promise.allSettled(MARKET_COINS.map((c) => getMarketTicker(c.symbol)))
      .then((results) => {
        if (!active) return;
        const ok = results
          .filter(
            (r): r is PromiseFulfilledResult<CryptoTicker> =>
              r.status === "fulfilled"
          )
          .map((r) => r.value);
        if (ok.length === 0) {
          setError("Unable to load market tickers from backend.");
        } else {
          setRestTickers(ok);
          setError(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const rows = useMemo(() => {
    const liveMap = new Map(livePrices.map((p) => [p.symbol.toUpperCase(), p]));
    const restMap = new Map(
      restTickers.map((t) => [t.symbol.toUpperCase(), t])
    );

    const q = search.trim().toUpperCase();
    return MARKET_COINS.filter(
      (c) => !q || c.symbol.includes(q) || c.name.toUpperCase().includes(q)
    ).map((coin) => {
      const live = liveMap.get(coin.symbol);
      const rest = restMap.get(coin.symbol);
      const price = Number(live?.lastPrice ?? rest?.lastPrice ?? NaN);
      const change = Number(
        live?.priceChangePercent ?? rest?.priceChangePercent ?? NaN
      );
      const volume = Number(live?.quoteVolume ?? rest?.quoteVolume ?? NaN);
      return {
        symbol: coin.symbol,
        name: coin.name,
        price: Number.isFinite(price) ? price : null,
        change: Number.isFinite(change) ? change : null,
        volume: Number.isFinite(volume) ? volume : null,
      };
    });
  }, [livePrices, restTickers, search]);

  return (
    <div>
      <PageHeader
        kicker="Markets"
        title="USDT pairs"
        description="Live Binance spot pairs via CoinPilot backend. Select any coin to view candlesticks and technical indicators."
        actions={
          <Link className="cp-primary-btn" to="/scanner">
            Open Scanner
          </Link>
        }
      />
      <Card>
        <div style={{ marginBottom: 14 }}>
          <input
            className="cp-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by symbol or name..."
            aria-label="Filter markets"
          />
          
        </div>

        {loading && restTickers.length === 0 && livePrices.length === 0 ? (
          <LoadingState message="Loading USDT market pairs..." />
        ) : error && livePrices.length === 0 && restTickers.length === 0 ? (
          <ErrorState message={error} />
        ) : rows.length === 0 ? (
          <EmptyState
            title="No matching pairs"
            message="No supported USDT pairs matched your filter."
          />
        ) : (
          <div className="cp-table-wrap">
            <table className="cp-table">
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Last price</th>
                  <th>24h change</th>
                  <th>24h volume (USDT)</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.symbol}>
                    <td>
                      <strong>{row.name}</strong>
                      <div style={{ color: "var(--muted)", fontSize: 12 }}>
                        {row.symbol}
                      </div>
                    </td>
                    <td style={{ fontFamily: "var(--mono)" }}>
                      {row.price !== null
                        ? `$${row.price.toLocaleString("en-US", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: row.price < 1 ? 4 : 2,
                          })}`
                        : "--"}
                    </td>
                    <td
                      className={
                        row.change === null
                          ? ""
                          : row.change >= 0
                            ? "cp-trend up"
                            : "cp-trend down"
                      }
                      style={{ fontFamily: "var(--mono)" }}
                    >
                      {row.change !== null
                        ? `${row.change >= 0 ? "+" : ""}${row.change.toFixed(2)}%`
                        : "--"}
                    </td>
                    <td style={{ fontFamily: "var(--mono)" }}>
                      {row.volume !== null
                        ? `$${row.volume.toLocaleString("en-US", {
                            maximumFractionDigits: 0,
                          })}`
                        : "--"}
                    </td>
                    <td>
                      <Link to={`/markets/${row.symbol}`}>Details</Link>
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
