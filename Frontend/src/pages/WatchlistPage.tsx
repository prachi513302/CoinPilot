
import { useEffect, useState, type FormEvent } from "react";

import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";

import { useLiveMarket } from "../services/liveMarket";

import {
  getWatchlist,
  addWatchlistSymbol,
  removeWatchlistSymbol,
  reorderWatchlist,
} from "../services/watchlistService";

export function WatchlistPage() {
  const { livePrices, liveStatus } = useLiveMarket();

  const [symbols, setSymbols] = useState<string[]>([]);
  const [symbolInput, setSymbolInput] = useState("");

  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem("token")));
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!localStorage.getItem("token")) {
      return;
    }

    let active = true;

    const initWatchlist = async () => {
      try {
        const watchlist = await getWatchlist();
        if (active) {
          setSymbols(watchlist.symbols || []);
          setError("");
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load watchlist."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void initWatchlist();

    return () => {
      active = false;
    };
  }, []);

  // ADD CRYPTOCURRENCY
  const handleAddSymbol = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    const normalizedSymbol = symbolInput.trim().toUpperCase();

    if (!normalizedSymbol) {
      setError("Please enter a cryptocurrency symbol.");
      return;
    }

    if (!/^[A-Z0-9]{5,20}$/.test(normalizedSymbol)) {
      setError("Enter a valid trading pair, such as BTCUSDT.");
      return;
    }

    if (symbols.includes(normalizedSymbol)) {
      setError("This cryptocurrency is already in your watchlist.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setMessage("");

      const watchlist = await addWatchlistSymbol(normalizedSymbol);

      setSymbols(watchlist.symbols || []);
      setSymbolInput("");
      setMessage(`${normalizedSymbol} added successfully.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to add cryptocurrency."
      );
    } finally {
      setSaving(false);
    }
  };

  // REMOVE CRYPTOCURRENCY
  const handleRemoveSymbol = async (symbol: string) => {
    try {
      setSaving(true);
      setError("");
      setMessage("");

      const watchlist = await removeWatchlistSymbol(symbol);

      setSymbols(watchlist.symbols || []);
      setMessage(`${symbol} removed successfully.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to remove cryptocurrency."
      );
    } finally {
      setSaving(false);
    }
  };

  // REORDER CRYPTOCURRENCIES
  const handleReorder = async (
    index: number,
    direction: "up" | "down"
  ) => {
    const newSymbols = [...symbols];

    const newIndex =
      direction === "up" ? index - 1 : index + 1;

    if (newIndex < 0 || newIndex >= newSymbols.length) {
      return;
    }

    [newSymbols[index], newSymbols[newIndex]] = [
      newSymbols[newIndex],
      newSymbols[index],
    ];

    try {
      setSaving(true);
      setError("");
      setMessage("");

      const watchlist = await reorderWatchlist(newSymbols);

      setSymbols(watchlist.symbols || []);
      setMessage("Watchlist order updated successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to reorder watchlist."
      );
    } finally {
      setSaving(false);
    }
  };

  // GET LIVE PRICE
  const getLivePrice = (symbol: string) => {
    return livePrices.find(
      (price) => price.symbol.toUpperCase() === symbol.toUpperCase()
    );
  };

  const formatPrice = (price?: string) => {
    if (!price || !Number.isFinite(Number(price))) {
      return "—";
    }

    return `${Number(price).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 8,
    })} USDT`;
  };

  return (
    <div>
      <PageHeader
        kicker="Watchlist"
        title="My Watchlist"
        description="Track your favourite cryptocurrencies and monitor their live market prices."
      />

      <Card>
        <form
          onSubmit={handleAddSymbol}
          style={{
            display: "flex",
            gap: "12px",
            flexWrap: "wrap",
            marginBottom: "20px",
          }}
        >
          <input
            type="text"
            value={symbolInput}
            onChange={(event) =>
              setSymbolInput(event.target.value.toUpperCase())
            }
            placeholder="Enter pair (e.g. BTCUSDT)"
            disabled={saving}
            style={{
              flex: "1",
              minWidth: "200px",
              padding: "12px",
              borderRadius: "8px",
              border: "1px solid var(--border-color, #ccc)",
              background: "var(--surface, transparent)",
              color: "inherit",
            }}
          />

          <button
            type="submit"
            className="cp-primary-btn"
            disabled={saving}
          >
            {saving ? "Please wait..." : "+ Add Coin"}
          </button>
        </form>

        {error && (
          <p style={{ color: "#ef4444", marginBottom: "12px" }}>
            {error}
          </p>
        )}

        {message && (
          <p style={{ color: "#16a34a", marginBottom: "12px" }}>
            {message}
          </p>
        )}

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "16px",
            gap: "10px",
            flexWrap: "wrap",
          }}
        >
          <h3>Saved Cryptocurrencies ({symbols.length})</h3>

          <span
            style={{
              color: liveStatus === "live" ? "#16a34a" : "#f59e0b",
              fontSize: "13px",
            }}
          >
            ● {liveStatus === "live" ? "Live Market" : liveStatus}
          </span>
        </div>

        {loading ? (
          <p>Loading your watchlist...</p>
        ) : symbols.length === 0 ? (
          <EmptyState
            title="No symbols yet"
            message="Add your favourite cryptocurrency trading pairs to start tracking them."
          />
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                textAlign: "left",
              }}
            >
              <thead>
                <tr>
                  <th style={{ padding: "12px" }}>#</th>
                  <th style={{ padding: "12px" }}>Asset</th>
                  <th style={{ padding: "12px" }}>Live Price</th>
                  <th style={{ padding: "12px" }}>24h Change</th>
                  <th style={{ padding: "12px" }}>Actions</th>
                </tr>
              </thead>

              <tbody>
                {symbols.map((symbol, index) => {
                  const market = getLivePrice(symbol);

                  const change = Number(
                    market?.priceChangePercent || 0
                  );

                  return (
                    <tr key={symbol}>
                      <td style={{ padding: "12px" }}>
                        {index + 1}
                      </td>

                      <td style={{ padding: "12px" }}>
                        <strong>{symbol.replace("USDT", "")}</strong>
                        <div
                          style={{
                            fontSize: "12px",
                            opacity: 0.65,
                          }}
                        >
                          {symbol}
                        </div>
                      </td>

                      <td style={{ padding: "12px" }}>
                        {formatPrice(
                          market?.lastPrice || market?.price
                        )}
                      </td>

                      <td
                        style={{
                          padding: "12px",
                          color:
                            change > 0
                              ? "#16a34a"
                              : change < 0
                                ? "#ef4444"
                                : "inherit",
                        }}
                      >
                        {market
                          ? `${change > 0 ? "+" : ""}${change.toFixed(2)}%`
                          : "—"}
                      </td>

                      <td style={{ padding: "12px" }}>
                        <div
                          style={{
                            display: "flex",
                            gap: "6px",
                            flexWrap: "wrap",
                          }}
                        >
                          <button
                            type="button"
                            disabled={saving || index === 0}
                            onClick={() =>
                              void handleReorder(index, "up")
                            }
                            title="Move up"
                          >
                            ↑
                          </button>

                          <button
                            type="button"
                            disabled={
                              saving || index === symbols.length - 1
                            }
                            onClick={() =>
                              void handleReorder(index, "down")
                            }
                            title="Move down"
                          >
                            ↓
                          </button>

                          <button
                            type="button"
                            disabled={saving}
                            onClick={() =>
                              void handleRemoveSymbol(symbol)
                            }
                            style={{ color: "#ef4444" }}
                          >
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
