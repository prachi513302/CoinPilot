import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorState } from "../components/ui/ErrorState";
import { LoadingState } from "../components/ui/LoadingState";
import { PageHeader } from "../components/ui/PageHeader";
import { StatCard } from "../components/ui/StatCard";

import {
  getPaperTradeHistory,
  getPaperWallet,
  type PaperTrade,
  type PaperWallet,
} from "../services/paperTradingService";
import { getPortfolios, type Portfolio } from "../services/portfolioService";
import {
  addTransaction,
  deleteTransaction,
  getTransactions,
  type PortfolioTransaction,
  type TransactionSide,
} from "../services/transactionService";

type HistoryTab = "paper" | "portfolio";
type SideFilter = "all" | "buy" | "sell";
type SortOrder = "newest" | "oldest";

const PAGE_LIMIT = 20;

function formatNumber(value: number, maxFractionDigits = 2): string {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: maxFractionDigits > 2 ? 0 : 2,
    maximumFractionDigits: maxFractionDigits,
  }).format(value);
}

function formatUsd(value: number): string {
  return `$${formatNumber(value, 2)}`;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return date.toLocaleString();
}

export function TransactionHistoryPage() {
  const isLoggedIn = Boolean(localStorage.getItem("token"));

  const [activeTab, setActiveTab] = useState<HistoryTab>("paper");

  // Paper trades state
  const [wallet, setWallet] = useState<PaperWallet | null>(null);
  const [paperTrades, setPaperTrades] = useState<PaperTrade[]>([]);
  const [paperPage, setPaperPage] = useState(1);
  const [paperTotal, setPaperTotal] = useState(0);
  const [paperTotalPages, setPaperTotalPages] = useState(0);
  const [paperLoading, setPaperLoading] = useState(isLoggedIn);
  const [paperError, setPaperError] = useState("");

  // Portfolio transactions state
  const [portfolios, setPortfolios] = useState<Portfolio[]>([]);
  const [portfolioTxs, setPortfolioTxs] = useState<PortfolioTransaction[]>([]);
  const [portfolioLoading, setPortfolioLoading] = useState(isLoggedIn);
  const [portfolioError, setPortfolioError] = useState("");
  const [deletingTxId, setDeletingTxId] = useState<string | null>(null);

  // Add portfolio transaction form
  const [showAddForm, setShowAddForm] = useState(false);
  const [txPortfolioId, setTxPortfolioId] = useState("");
  const [txSymbol, setTxSymbol] = useState("BTC");
  const [txSide, setTxSide] = useState<TransactionSide>("buy");
  const [txQuantity, setTxQuantity] = useState("");
  const [txPrice, setTxPrice] = useState("");
  const [txFee, setTxFee] = useState("0");
  const [txDate, setTxDate] = useState("");
  const [txSaving, setTxSaving] = useState(false);
  const [txFormError, setTxFormError] = useState("");

  // Shared filters
  const [search, setSearch] = useState("");
  const [sideFilter, setSideFilter] = useState<SideFilter>("all");
  const [portfolioFilter, setPortfolioFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");

  const loadPaperData = useCallback(async (page: number) => {
    if (!localStorage.getItem("token")) {
      return;
    }

    try {
      setPaperLoading(true);
      setPaperError("");

      const [walletData, historyData] = await Promise.all([
        getPaperWallet(),
        getPaperTradeHistory(page, PAGE_LIMIT),
      ]);

      setWallet(walletData);
      setPaperTrades(historyData.trades);
      setPaperTotal(historyData.pagination.total);
      setPaperTotalPages(historyData.pagination.totalPages);
    } catch (err) {
      setPaperError(
        err instanceof Error
          ? err.message
          : "Unable to load paper trading history."
      );
    } finally {
      setPaperLoading(false);
    }
  }, []);

  const loadPortfolioData = useCallback(async () => {
    if (!localStorage.getItem("token")) {
      return;
    }

    try {
      setPortfolioLoading(true);
      setPortfolioError("");

      const [portfolioList, txList] = await Promise.all([
        getPortfolios(),
        getTransactions(),
      ]);

      setPortfolios(portfolioList);
      setPortfolioTxs(txList);

      if (portfolioList.length > 0) {
        setTxPortfolioId((prev) => prev || portfolioList[0]._id);
      }
    } catch (err) {
      setPortfolioError(
        err instanceof Error
          ? err.message
          : "Unable to load portfolio transactions."
      );
    } finally {
      setPortfolioLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isLoggedIn) {
      return;
    }

    let active = true;

    const initPaperData = async () => {
      try {
        const [walletData, historyData] = await Promise.all([
          getPaperWallet(),
          getPaperTradeHistory(paperPage, PAGE_LIMIT),
        ]);

        if (!active) return;

        setWallet(walletData);
        setPaperTrades(historyData.trades);
        setPaperTotal(historyData.pagination.total);
        setPaperTotalPages(historyData.pagination.totalPages);
        setPaperError("");
      } catch (err) {
        if (!active) return;
        setPaperError(
          err instanceof Error
            ? err.message
            : "Unable to load paper trading history."
        );
      } finally {
        if (active) {
          setPaperLoading(false);
        }
      }
    };

    void initPaperData();

    return () => {
      active = false;
    };
  }, [isLoggedIn, paperPage]);

  useEffect(() => {
    if (!isLoggedIn) {
      return;
    }

    let active = true;

    const initPortfolioData = async () => {
      try {
        const [portfolioList, txList] = await Promise.all([
          getPortfolios(),
          getTransactions(),
        ]);

        if (!active) return;

        setPortfolios(portfolioList);
        setPortfolioTxs(txList);
        setPortfolioError("");

        if (portfolioList.length > 0) {
          setTxPortfolioId((prev) => prev || portfolioList[0]._id);
        }
      } catch (err) {
        if (!active) return;
        setPortfolioError(
          err instanceof Error
            ? err.message
            : "Unable to load portfolio transactions."
        );
      } finally {
        if (active) {
          setPortfolioLoading(false);
        }
      }
    };

    void initPortfolioData();

    return () => {
      active = false;
    };
  }, [isLoggedIn]);

  const portfolioNameMap = useMemo(() => {
    const map = new Map<string, string>();
    portfolios.forEach((p) => map.set(p._id, p.name));
    return map;
  }, [portfolios]);

  const filteredPaperTrades = useMemo(() => {
    const query = search.trim().toLowerCase();

    return paperTrades
      .filter((trade) => {
        if (query && !trade.symbol.toLowerCase().includes(query)) {
          return false;
        }
        if (sideFilter !== "all" && trade.side !== sideFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const timeA = new Date(a.executedAt).getTime();
        const timeB = new Date(b.executedAt).getTime();
        return sortOrder === "newest" ? timeB - timeA : timeA - timeB;
      });
  }, [paperTrades, search, sideFilter, sortOrder]);

  const filteredPortfolioTxs = useMemo(() => {
    const query = search.trim().toLowerCase();

    return portfolioTxs
      .filter((tx) => {
        if (
          portfolioFilter !== "all" &&
          tx.portfolioId !== portfolioFilter
        ) {
          return false;
        }
        if (query && !tx.symbol.toLowerCase().includes(query)) {
          return false;
        }
        if (sideFilter !== "all" && tx.side !== sideFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const timeA = new Date(a.transactedAt).getTime();
        const timeB = new Date(b.transactedAt).getTime();
        return sortOrder === "newest" ? timeB - timeA : timeA - timeB;
      });
  }, [portfolioTxs, portfolioFilter, search, sideFilter, sortOrder]);

  const totalRealizedPnl = useMemo(() => {
    return paperTrades.reduce(
      (sum, trade) => sum + (trade.side === "sell" ? trade.realizedPnl : 0),
      0
    );
  }, [paperTrades]);

  const handleAddTransaction = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTxFormError("");

    const quantityNum = Number(txQuantity);
    const priceNum = Number(txPrice);
    const feeNum = txFee.trim() === "" ? 0 : Number(txFee);

    if (!txPortfolioId) {
      setTxFormError("Please select a portfolio first.");
      return;
    }

    if (!txSymbol.trim()) {
      setTxFormError("Please enter a cryptocurrency symbol.");
      return;
    }

    if (!Number.isFinite(quantityNum) || quantityNum <= 0) {
      setTxFormError("Quantity must be greater than zero.");
      return;
    }

    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      setTxFormError("Price must be greater than zero.");
      return;
    }

    if (!Number.isFinite(feeNum) || feeNum < 0) {
      setTxFormError("Fee cannot be negative.");
      return;
    }

    try {
      setTxSaving(true);

      await addTransaction({
        portfolioId: txPortfolioId,
        symbol: txSymbol.trim().toUpperCase(),
        side: txSide,
        quantity: quantityNum,
        price: priceNum,
        fee: feeNum,
        ...(txDate ? { transactedAt: new Date(txDate).toISOString() } : {}),
      });

      setTxQuantity("");
      setTxPrice("");
      setTxFee("0");
      setTxDate("");
      setShowAddForm(false);
      await loadPortfolioData();
    } catch (err) {
      setTxFormError(
        err instanceof Error ? err.message : "Failed to save transaction."
      );
    } finally {
      setTxSaving(false);
    }
  };

  const handleDeleteTransaction = async (id: string) => {
    try {
      setDeletingTxId(id);
      setPortfolioError("");
      await deleteTransaction(id);
      setPortfolioTxs((prev) => prev.filter((item) => item._id !== id));
    } catch (err) {
      setPortfolioError(
        err instanceof Error ? err.message : "Failed to delete transaction."
      );
    } finally {
      setDeletingTxId(null);
    }
  };

  const handleRefresh = () => {
    if (activeTab === "paper") {
      void loadPaperData(paperPage);
    } else {
      void loadPortfolioData();
    }
  };

  return (
    <div className="cp-page-stack">
      <PageHeader
        kicker="Activity & Ledger"
        title="Transaction History"
        description="Review your paper trading executions and recorded portfolio buy/sell transactions."
        actions={
          isLoggedIn ? (
            <button
              type="button"
              className="cp-ghost-btn"
              onClick={handleRefresh}
              disabled={paperLoading || portfolioLoading}
            >
              {paperLoading || portfolioLoading ? "Refreshing..." : "Refresh"}
            </button>
          ) : undefined
        }
      />

      {!isLoggedIn ? (
        <Card title="Authentication Required">
          <EmptyState
            title="Please sign in"
            message="Sign in to view your paper trading ledger and portfolio transaction history."
            action={
              <Link className="cp-ghost-btn" to="/login">
                Sign in
              </Link>
            }
          />
        </Card>
      ) : (
        <>
          <div className="cp-grid stats">
            <StatCard
              label="Virtual Wallet Balance"
              value={
                paperLoading && !wallet
                  ? "Loading..."
                  : wallet
                    ? `${formatNumber(wallet.balance, 2)} USDT`
                    : "—"
              }
              hint="Available paper trading funds"
            />
            <StatCard
              label="Paper Trades"
              value={paperLoading && !wallet ? "Loading..." : String(paperTotal)}
              hint="Total executed simulated orders"
            />
            <StatCard
              label="Paper Realized P&L"
              value={
                paperLoading && !wallet
                  ? "Loading..."
                  : `${totalRealizedPnl >= 0 ? "+" : ""}${formatNumber(totalRealizedPnl, 2)} USDT`
              }
              hint="Realized profit/loss on shown trades"
              trend={totalRealizedPnl >= 0 ? "up" : "down"}
            />
            <StatCard
              label="Portfolio Transactions"
              value={
                portfolioLoading && portfolioTxs.length === 0
                  ? "Loading..."
                  : String(portfolioTxs.length)
              }
              hint="Manual portfolio buy/sell entries"
            />
          </div>

          <div className="cp-tabs" role="tablist" aria-label="Transaction sources">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "paper"}
              className={`cp-tab${activeTab === "paper" ? " active" : ""}`}
              onClick={() => setActiveTab("paper")}
            >
              Paper Trades ({paperTotal})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "portfolio"}
              className={`cp-tab${activeTab === "portfolio" ? " active" : ""}`}
              onClick={() => setActiveTab("portfolio")}
            >
              Portfolio Transactions ({portfolioTxs.length})
            </button>
          </div>

          <Card>
            <div className="cp-tx-filters">
              <label className="cp-filter-field">
                <span>Search symbol</span>
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter by coin (e.g. BTC)"
                />
              </label>

              <label className="cp-filter-field">
                <span>Side</span>
                <select
                  aria-label="Filter by side"
                  value={sideFilter}
                  onChange={(e) => setSideFilter(e.target.value as SideFilter)}
                >
                  <option value="all">All sides</option>
                  <option value="buy">Buy</option>
                  <option value="sell">Sell</option>
                </select>
              </label>

              {activeTab === "portfolio" && (
                <label className="cp-filter-field">
                  <span>Portfolio</span>
                  <select
                    aria-label="Filter by portfolio"
                    value={portfolioFilter}
                    onChange={(e) => setPortfolioFilter(e.target.value)}
                  >
                    <option value="all">All portfolios</option>
                    {portfolios.map((portfolio) => (
                      <option key={portfolio._id} value={portfolio._id}>
                        {portfolio.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="cp-filter-field">
                <span>Sort order</span>
                <select
                  aria-label="Sort transactions"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                </select>
              </label>

              {activeTab === "portfolio" && (
                <div className="cp-filter-actions">
                  <button
                    type="button"
                    className="cp-btn"
                    onClick={() => {
                      setTxFormError("");
                      setShowAddForm((prev) => !prev);
                    }}
                  >
                    {showAddForm ? "Cancel" : "+ Add Transaction"}
                  </button>
                </div>
              )}
            </div>
          </Card>

          {activeTab === "paper" ? (
            <>
              {wallet && wallet.positions.length > 0 && (
                <Card title="Open Paper Positions">
                  <div className="cp-rule-list">
                    {wallet.positions.map((pos) => (
                      <span key={pos.symbol} className="cp-rule-pill neutral">
                        {pos.symbol}: {formatNumber(pos.quantity, 8)} @{" "}
                        {formatUsd(pos.averageBuyPrice)}
                      </span>
                    ))}
                  </div>
                </Card>
              )}

              <Card title="Paper Trade History">
                {paperLoading ? (
                  <LoadingState message="Loading paper trades..." />
                ) : paperError ? (
                  <ErrorState
                    message={paperError}
                    onRetry={() => void loadPaperData(paperPage)}
                  />
                ) : filteredPaperTrades.length === 0 ? (
                  <EmptyState
                    title="No paper trades found"
                    message={
                      paperTrades.length === 0
                        ? "Execute a simulated Buy or Sell from a triggered price alert to see your paper trades here."
                        : "No paper trades match the current filters."
                    }
                  />
                ) : (
                  <>
                    <div className="cp-table-wrap">
                      <table className="cp-table">
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Symbol</th>
                            <th>Side</th>
                            <th>Quantity</th>
                            <th>Price</th>
                            <th>Total</th>
                            <th>Fee</th>
                            <th>Realized P&amp;L</th>
                            <th>Balance After</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredPaperTrades.map((trade) => (
                            <tr key={trade._id}>
                              <td>{formatDateTime(trade.executedAt)}</td>
                              <td>
                                <strong>{trade.symbol}</strong>
                              </td>
                              <td>
                                <span className={`cp-side-pill ${trade.side}`}>
                                  {trade.side.toUpperCase()}
                                </span>
                              </td>
                              <td className="cp-mono">
                                {formatNumber(trade.quantity, 8)}
                              </td>
                              <td className="cp-mono">
                                {formatUsd(trade.price)}
                              </td>
                              <td className="cp-mono">
                                {formatNumber(trade.total, 2)} USDT
                              </td>
                              <td className="cp-mono">
                                {formatNumber(trade.fee, 4)} USDT
                              </td>
                              <td
                                className={`cp-mono${
                                  trade.side === "sell"
                                    ? trade.realizedPnl >= 0
                                      ? " cp-trend up"
                                      : " cp-trend down"
                                    : ""
                                }`}
                              >
                                {trade.side === "sell"
                                  ? `${trade.realizedPnl >= 0 ? "+" : ""}${formatNumber(trade.realizedPnl, 2)} USDT`
                                  : "—"}
                              </td>
                              <td className="cp-mono">
                                {formatNumber(trade.balanceAfter, 2)} USDT
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {paperTotalPages > 1 && (
                      <div className="cp-pagination">
                        <button
                          type="button"
                          className="cp-ghost-btn"
                          disabled={paperPage <= 1 || paperLoading}
                          onClick={() =>
                            setPaperPage((p) => Math.max(1, p - 1))
                          }
                        >
                          Previous
                        </button>
                        <span>
                          Page {paperPage} of {paperTotalPages}
                        </span>
                        <button
                          type="button"
                          className="cp-ghost-btn"
                          disabled={paperPage >= paperTotalPages || paperLoading}
                          onClick={() =>
                            setPaperPage((p) =>
                              Math.min(paperTotalPages, p + 1)
                            )
                          }
                        >
                          Next
                        </button>
                      </div>
                    )}
                  </>
                )}
              </Card>
            </>
          ) : (
            <>
              {showAddForm && (
                <Card title="Record Portfolio Transaction">
                  {portfolios.length === 0 ? (
                    <EmptyState
                      title="No portfolio found"
                      message="Create a portfolio first before adding manual transactions."
                      action={
                        <Link className="cp-ghost-btn" to="/portfolio">
                          Go to Portfolio
                        </Link>
                      }
                    />
                  ) : (
                    <form className="cp-form" onSubmit={handleAddTransaction}>
                      <div className="cp-scanner-filters">
                        <label className="cp-filter-field">
                          <span>Portfolio</span>
                          <select
                            value={txPortfolioId}
                            onChange={(e) => setTxPortfolioId(e.target.value)}
                            required
                          >
                            {portfolios.map((p) => (
                              <option key={p._id} value={p._id}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="cp-filter-field">
                          <span>Symbol</span>
                          <input
                            type="text"
                            value={txSymbol}
                            onChange={(e) => setTxSymbol(e.target.value)}
                            placeholder="BTC"
                            required
                          />
                        </label>

                        <label className="cp-filter-field">
                          <span>Side</span>
                          <select
                            value={txSide}
                            onChange={(e) =>
                              setTxSide(e.target.value as TransactionSide)
                            }
                          >
                            <option value="buy">Buy</option>
                            <option value="sell">Sell</option>
                          </select>
                        </label>

                        <label className="cp-filter-field">
                          <span>Quantity</span>
                          <input
                            type="number"
                            min="0.00000001"
                            step="any"
                            value={txQuantity}
                            onChange={(e) => setTxQuantity(e.target.value)}
                            placeholder="0.1"
                            required
                          />
                        </label>

                        <label className="cp-filter-field">
                          <span>Price (USD)</span>
                          <input
                            type="number"
                            min="0.00000001"
                            step="any"
                            value={txPrice}
                            onChange={(e) => setTxPrice(e.target.value)}
                            placeholder="45000"
                            required
                          />
                        </label>

                        <label className="cp-filter-field">
                          <span>Fee (USD)</span>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={txFee}
                            onChange={(e) => setTxFee(e.target.value)}
                            placeholder="0"
                          />
                        </label>

                        <label className="cp-filter-field">
                          <span>Date &amp; Time (optional)</span>
                          <input
                            type="datetime-local"
                            value={txDate}
                            onChange={(e) => setTxDate(e.target.value)}
                          />
                        </label>
                      </div>

                      {txFormError && (
                        <p className="cp-auth-error" role="alert">
                          {txFormError}
                        </p>
                      )}

                      <div className="cp-filter-actions">
                        <button
                          type="submit"
                          className="cp-btn"
                          disabled={txSaving}
                        >
                          {txSaving ? "Saving..." : "Save Transaction"}
                        </button>
                      </div>
                    </form>
                  )}
                </Card>
              )}

              <Card title="Portfolio Transaction Ledger">
                {portfolioLoading ? (
                  <LoadingState message="Loading portfolio transactions..." />
                ) : portfolioError ? (
                  <ErrorState
                    message={portfolioError}
                    onRetry={() => void loadPortfolioData()}
                  />
                ) : filteredPortfolioTxs.length === 0 ? (
                  <EmptyState
                    title="No portfolio transactions found"
                    message={
                      portfolioTxs.length === 0
                        ? "Add a portfolio buy or sell transaction to track your cost basis and realized gains."
                        : "No portfolio transactions match the current filters."
                    }
                  />
                ) : (
                  <div className="cp-table-wrap">
                    <table className="cp-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Portfolio</th>
                          <th>Asset</th>
                          <th>Side</th>
                          <th>Quantity</th>
                          <th>Price</th>
                          <th>Fee</th>
                          <th>Total</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredPortfolioTxs.map((tx) => (
                          <tr key={tx._id}>
                            <td>{formatDateTime(tx.transactedAt)}</td>
                            <td>
                              {portfolioNameMap.get(tx.portfolioId) ??
                                "Portfolio"}
                            </td>
                            <td>
                              <strong>{tx.symbol}</strong>
                            </td>
                            <td>
                              <span className={`cp-side-pill ${tx.side}`}>
                                {tx.side.toUpperCase()}
                              </span>
                            </td>
                            <td className="cp-mono">
                              {formatNumber(tx.quantity, 8)}
                            </td>
                            <td className="cp-mono">{formatUsd(tx.price)}</td>
                            <td className="cp-mono">{formatUsd(tx.fee)}</td>
                            <td className="cp-mono">
                              {formatUsd(tx.quantity * tx.price)}
                            </td>
                            <td>
                              <button
                                type="button"
                                className="cp-ghost-btn cp-btn-sm"
                                disabled={deletingTxId === tx._id}
                                onClick={() =>
                                  void handleDeleteTransaction(tx._id)
                                }
                              >
                                {deletingTxId === tx._id
                                  ? "Deleting..."
                                  : "Delete"}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </>
          )}
        </>
      )}
    </div>
  );
}
