
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

import { Card } from "../components/ui/Card";
import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { StatCard } from "../components/ui/StatCard";

import {
  getPortfolios,
  createPortfolio,
  updatePortfolio,
  deletePortfolio,
  getHoldings,
  type Portfolio,
  type Holding,
} from "../services/portfolioService";

// FORMAT CURRENCY IN INDIAN RUPEES
function formatCurrency(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "—";
  }

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
}

// FORMAT CRYPTO QUANTITY
function formatQuantity(value: number): string {
  return value.toLocaleString("en-US", {
    maximumFractionDigits: 8,
  });
}

export function PortfolioPage() {
  const [portfolios, setPortfolios] = useState<Portfolio[]>([]);
  const [holdings, setHoldings] = useState<Holding[]>([]);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem("token")));
  const [holdingsLoading, setHoldingsLoading] = useState(() =>
    Boolean(localStorage.getItem("token"))
  );
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [error, setError] = useState("");
  const [holdingsError, setHoldingsError] = useState("");

  // FETCH PORTFOLIOS
  async function loadPortfolios() {
    try {
      setLoading(true);
      setError("");

      const data = await getPortfolios();
      setPortfolios(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load portfolios."
      );
    } finally {
      setLoading(false);
    }
  }

  // FETCH HOLDINGS
  async function loadHoldings(showLoader = true) {
    try {
      if (showLoader) {
        setHoldingsLoading(true);
      }

      setHoldingsError("");

      const data = await getHoldings();
      setHoldings(data);
    } catch (err) {
      console.error("Holdings loading error:", err);

      setHoldingsError(
        err instanceof Error
          ? err.message
          : "Unable to load holdings."
      );
    } finally {
      if (showLoader) {
        setHoldingsLoading(false);
      }
    }
  }

  // LOAD DATA AND AUTOMATICALLY REFRESH HOLDINGS
  useEffect(() => {
    if (!localStorage.getItem("token")) {
      return;
    }

    let active = true;

    const initPortfolioData = async () => {
      try {
        const [portfolioData, holdingData] = await Promise.all([
          getPortfolios(),
          getHoldings(),
        ]);

        if (!active) return;

        setPortfolios(portfolioData);
        setHoldings(holdingData);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load portfolios."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
          setHoldingsLoading(false);
        }
      }
    };

    void initPortfolioData();

    // Refresh holdings every 5 seconds while tab is visible
    const intervalId = window.setInterval(() => {
      if (!document.hidden) {
        void loadHoldings(false);
      }
    }, 5000);

    // Stop refreshing when leaving the page
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  // RESET FORM
  function resetForm() {
    setName("");
    setDescription("");
    setEditingId(null);
    setShowForm(false);
    setError("");
  }

  // OPEN EDIT FORM
  function handleEdit(portfolio: Portfolio) {
    setEditingId(portfolio._id);
    setName(portfolio.name);
    setDescription(portfolio.description || "");
    setShowForm(true);
    setError("");
  }

  // ADD OR UPDATE PORTFOLIO
  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!name.trim()) {
      setError("Portfolio name is required.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      if (editingId) {
        await updatePortfolio(
          editingId,
          name.trim(),
          description.trim()
        );
      } else {
        await createPortfolio(
          name.trim(),
          description.trim()
        );
      }

      resetForm();
      await loadPortfolios();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  }

  // DELETE PORTFOLIO
  async function handleDelete(id: string) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this portfolio?"
    );

    if (!confirmed) return;

    try {
      setDeletingId(id);
      setError("");

      await deletePortfolio(id);

      if (editingId === id) {
        resetForm();
      }

      await loadPortfolios();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to delete portfolio."
      );
    } finally {
      setDeletingId(null);
    }
  }

  // DASHBOARD TOTALS
  const totalCostBasis = holdings.reduce(
    (total, holding) => total + holding.remainingCost,
    0
  );

  const totalRealisedPnl = holdings.reduce(
    (total, holding) => total + holding.realisedPnl,
    0
  );

  const activeHoldings = holdings.filter(
    (holding) => holding.remainingQuantity > 0
  );

  const hasMissingPrices = activeHoldings.some(
    (holding) =>
      !holding.priceAvailable || holding.marketValue === null
  );

  const totalMarketValue = hasMissingPrices
    ? null
    : activeHoldings.reduce(
        (total, holding) => total + (holding.marketValue ?? 0),
        0
      );

  const totalUnrealisedPnl = hasMissingPrices
    ? null
    : activeHoldings.reduce(
        (total, holding) => total + (holding.unrealisedPnl ?? 0),
        0
      );

  const isLoggedIn = Boolean(localStorage.getItem("token"));

  const currentUser = (() => {
    try {
      const raw = localStorage.getItem("user");

      return raw
        ? (JSON.parse(raw) as {
            email?: string;
            fullName?: string;
          })
        : null;
    } catch {
      return null;
    }
  })();

  return (
    <div>
      <PageHeader
        kicker="Portfolio"
        title="Holdings overview"
        description={
          currentUser?.email
            ? `Track your cryptocurrency holdings, market value, and profit or loss. Signed in as ${currentUser.email}.`
            : "Track your cryptocurrency holdings, market value, and profit or loss."
        }
      />

      {/* PORTFOLIO SUMMARY */}
      <div className="cp-grid stats">
        <StatCard
          label="Total market value"
          value={
            holdingsLoading
              ? "Loading..."
              : formatCurrency(totalMarketValue)
          }
          hint="Based on live Binance prices"
        />

        <StatCard
          label="Cost basis"
          value={
            holdingsLoading
              ? "Loading..."
              : formatCurrency(totalCostBasis)
          }
          hint="Remaining investment cost"
        />

        <StatCard
          label="Unrealised P&L"
          value={
            holdingsLoading
              ? "Loading..."
              : formatCurrency(totalUnrealisedPnl)
          }
          hint="Profit or loss on current holdings"
        />

        <StatCard
          label="Realised P&L"
          value={
            holdingsLoading
              ? "Loading..."
              : formatCurrency(totalRealisedPnl)
          }
          hint="Profit or loss from completed sells"
        />
      </div>

      {!isLoggedIn ? (
        <div style={{ marginTop: 20 }}>
          <Card title="Manage Portfolios">
            <EmptyState
              title="Please sign in"
              message="Sign in to view and manage your cryptocurrency portfolios."
              action={
                <Link className="cp-ghost-btn" to="/login">
                  Sign in
                </Link>
              }
            />
          </Card>
        </div>
      ) : (
        <>
          {/* HOLDINGS TABLE */}
          <div style={{ marginTop: 20 }}>
            <Card title="Your Cryptocurrency Holdings">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 16,
                  gap: 12,
                  flexWrap: "wrap",
                }}
              >
                <span style={{ fontSize: 13, opacity: 0.7 }}>
                  Automatic refresh: Every 5 seconds
                </span>

                <button
                  type="button"
                  className="cp-ghost-btn"
                  onClick={() => void loadHoldings(true)}
                  disabled={holdingsLoading}
                >
                  {holdingsLoading
                    ? "Refreshing..."
                    : "↻ Refresh Holdings"}
                </button>
              </div>

              {holdingsError && (
                <p style={{ color: "red", marginBottom: 12 }}>
                  {holdingsError}
                </p>
              )}

              {holdingsLoading ? (
                <p>Loading holdings...</p>
              ) : holdings.length === 0 ? (
                <EmptyState
                  title="No holdings found"
                  message={
                    currentUser?.email
                      ? `No holdings found for ${currentUser.email}. Add buy transactions for this account, or sign in with the same account used in Postman.`
                      : "Add buy transactions to see your cryptocurrency holdings and profit/loss calculations."
                  }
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
                        {[
                          "Asset",
                          "Quantity",
                          "Average cost",
                          "Current price",
                          "Market value",
                          "Unrealised P&L",
                          "Realised P&L",
                        ].map((heading) => (
                          <th
                            key={heading}
                            style={{
                              padding: 12,
                              borderBottom: "1px solid #888",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {heading}
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody>
                      {holdings.map((holding) => (
                        <tr key={holding.symbol}>
                          <td
                            style={{
                              padding: 12,
                              borderBottom: "1px solid #888",
                              fontWeight: 600,
                            }}
                          >
                            {holding.symbol}
                          </td>

                          <td style={{ padding: 12 }}>
                            {formatQuantity(holding.remainingQuantity)}
                          </td>

                          <td style={{ padding: 12 }}>
                            {formatCurrency(holding.averageCost)}
                          </td>

                          <td style={{ padding: 12 }}>
                            {holding.priceAvailable
                              ? formatCurrency(holding.currentPrice)
                              : "Price unavailable"}
                          </td>

                          <td style={{ padding: 12 }}>
                            {formatCurrency(holding.marketValue)}
                          </td>

                          <td
                            style={{
                              padding: 12,
                              color:
                                holding.unrealisedPnl === null
                                  ? "inherit"
                                  : holding.unrealisedPnl >= 0
                                    ? "green"
                                    : "red",
                            }}
                          >
                            {formatCurrency(holding.unrealisedPnl)}
                          </td>

                          <td
                            style={{
                              padding: 12,
                              color:
                                holding.realisedPnl >= 0
                                  ? "green"
                                  : "red",
                            }}
                          >
                            {formatCurrency(holding.realisedPnl)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {hasMissingPrices && !holdingsLoading && (
                <p style={{ marginTop: 12, fontSize: 13, opacity: 0.75 }}>
                  Some live prices are unavailable. Summary market value
                  and unrealised P&L are hidden until all active holdings
                  have prices.
                </p>
              )}
            </Card>
          </div>

          {/* PORTFOLIO MANAGEMENT */}
          <div style={{ marginTop: 20 }}>
            <Card title="Manage Portfolios">
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 12,
                  flexWrap: "wrap",
                  marginBottom: 20,
                }}
              >
                <div>
                  <h3>My Portfolios</h3>
                  <p>Manage your cryptocurrency investments.</p>
                </div>

                <button
                  type="button"
                  className="cp-ghost-btn"
                  onClick={() => {
                    if (showForm) {
                      resetForm();
                    } else {
                      setEditingId(null);
                      setName("");
                      setDescription("");
                      setError("");
                      setShowForm(true);
                    }
                  }}
                >
                  {showForm ? "Cancel" : "+ Add Portfolio"}
                </button>
              </div>

              {error && (
                <p style={{ color: "red", marginBottom: 12 }}>
                  {error}
                </p>
              )}

              {showForm && (
                <form
                  onSubmit={handleSubmit}
                  style={{
                    display: "grid",
                    gap: 12,
                    marginBottom: 24,
                    padding: 16,
                    border: "1px solid #888",
                    borderRadius: 10,
                  }}
                >
                  <h3>
                    {editingId ? "Edit Portfolio" : "Create Portfolio"}
                  </h3>

                  <label
                    htmlFor="portfolioName"
                    style={{ display: "grid", gap: 8 }}
                  >
                    Portfolio Name

                    <input
                      id="portfolioName"
                      type="text"
                      placeholder="Enter portfolio name"
                      value={name}
                      maxLength={50}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </label>

                  <label
                    htmlFor="portfolioDescription"
                    style={{ display: "grid", gap: 8 }}
                  >
                    Description (Optional)

                    <textarea
                      id="portfolioDescription"
                      placeholder="Enter portfolio description"
                      value={description}
                      maxLength={250}
                      rows={3}
                      onChange={(e) => setDescription(e.target.value)}
                    />
                  </label>

                  <button
                    type="submit"
                    className="cp-ghost-btn"
                    disabled={saving}
                  >
                    {saving
                      ? "Saving..."
                      : editingId
                        ? "Update Portfolio"
                        : "Create Portfolio"}
                  </button>
                </form>
              )}

              {loading ? (
                <p>Loading portfolios...</p>
              ) : portfolios.length === 0 ? (
                <EmptyState
                  title="No portfolios found"
                  message="Create your first portfolio to start tracking your crypto investments."
                />
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fit, minmax(250px, 1fr))",
                    gap: 16,
                  }}
                >
                  {portfolios.map((portfolio) => (
                    <div
                      key={portfolio._id}
                      style={{
                        border: "1px solid #888",
                        borderRadius: 10,
                        padding: 16,
                      }}
                    >
                      <h3>{portfolio.name}</h3>

                      <p style={{ marginTop: 8, opacity: 0.8 }}>
                        {portfolio.description ||
                          "No description available."}
                      </p>

                      <p
                        style={{
                          marginTop: 10,
                          fontSize: 12,
                          opacity: 0.7,
                        }}
                      >
                        Created:{" "}
                        {new Date(
                          portfolio.createdAt
                        ).toLocaleDateString("en-IN")}
                      </p>

                      <div
                        style={{
                          display: "flex",
                          gap: 10,
                          marginTop: 16,
                          flexWrap: "wrap",
                        }}
                      >
                        <button
                          type="button"
                          className="cp-ghost-btn"
                          onClick={() => handleEdit(portfolio)}
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          className="cp-ghost-btn"
                          disabled={deletingId === portfolio._id}
                          onClick={() => handleDelete(portfolio._id)}
                        >
                          {deletingId === portfolio._id
                            ? "Deleting..."
                            : "Delete"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
