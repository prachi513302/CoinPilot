
import { useEffect, useMemo, useState } from "react";

import {
  getAlerts,
  type PriceAlert,
} from "../services/alertService";

import {
  subscribeAlertTriggered,
  type AlertTriggered,
} from "../services/liveMarket";

interface AlertHistoryItem {
  id: string;
  symbol: string;
  condition: "above" | "below";
  targetPrice: number;
  triggeredPrice: number;
  triggeredAt: string;
}

export const AlertHistoryPage = () => {
  const [history, setHistory] = useState<AlertHistoryItem[]>([]);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem("token")));
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [conditionFilter, setConditionFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState("newest");

  // Convert socket notification into history record.
  const addAlertToHistory = (alert: AlertTriggered) => {
    const newItem: AlertHistoryItem = {
      id: alert.alertId + "-" + alert.triggeredAt,
      symbol: alert.symbol,
      condition: alert.condition,
      targetPrice: alert.targetPrice,
      triggeredPrice: alert.triggeredPrice,
      triggeredAt: alert.triggeredAt,
    };

    setHistory((previousHistory) => {
      // Prevent duplicate records.
      const alreadyExists = previousHistory.some(
        (item) => item.id === newItem.id
      );

      if (alreadyExists) {
        return previousHistory;
      }

      return [newItem, ...previousHistory];
    });
  };

  // Load existing history from backend.
  const loadHistory = async () => {
    try {
      setLoading(true);
      setError("");

      const alerts: PriceAlert[] = await getAlerts();

      const historyItems: AlertHistoryItem[] = alerts.flatMap(
        (alert) =>
          (alert.history || []).map((item, index) => ({
            id: `${alert._id}-${index}`,
            symbol: alert.symbol,
            condition: alert.condition,
            targetPrice: alert.targetPrice,
            triggeredPrice: item.triggeredPrice,
            triggeredAt: item.triggeredAt,
          }))
      );

      historyItems.sort(
        (a, b) =>
          new Date(b.triggeredAt).getTime() -
          new Date(a.triggeredAt).getTime()
      );

      setHistory(historyItems);
    } catch (err) {
      console.error("Failed to load alert history:", err);
      setError("Unable to load alert history. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // Load history and listen for new Socket.IO notifications.
  useEffect(() => {
    if (!localStorage.getItem("token")) {
      return;
    }

    let active = true;

    const initHistory = async () => {
      try {
        const alerts: PriceAlert[] = await getAlerts();
        if (!active) return;

        const historyItems: AlertHistoryItem[] = alerts.flatMap(
          (alert) =>
            (alert.history || []).map((item, index) => ({
              id: `${alert._id}-${index}`,
              symbol: alert.symbol,
              condition: alert.condition,
              targetPrice: alert.targetPrice,
              triggeredPrice: item.triggeredPrice,
              triggeredAt: item.triggeredAt,
            }))
        );

        historyItems.sort(
          (a, b) =>
            new Date(b.triggeredAt).getTime() -
            new Date(a.triggeredAt).getTime()
        );

        setHistory(historyItems);
        setError("");
      } catch (err) {
        if (active) {
          console.error("Failed to load alert history:", err);
          setError("Unable to load alert history. Please try again.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void initHistory();

    const unsubscribe = subscribeAlertTriggered(
      addAlertToHistory
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Search, filter and sort.
  const filteredHistory = useMemo(() => {
    let result = [...history];

    if (search.trim()) {
      result = result.filter((item) =>
        item.symbol.toLowerCase().includes(search.trim().toLowerCase())
      );
    }

    if (conditionFilter !== "all") {
      result = result.filter(
        (item) => item.condition === conditionFilter
      );
    }

    result.sort((a, b) => {
      const dateA = new Date(a.triggeredAt).getTime();
      const dateB = new Date(b.triggeredAt).getTime();

      return sortOrder === "newest"
        ? dateB - dateA
        : dateA - dateB;
    });

    return result;
  }, [history, search, conditionFilter, sortOrder]);

  const formatPrice = (price: number) =>
    new Intl.NumberFormat("en-IN", {
      maximumFractionDigits: 8,
    }).format(price);

  const formatDate = (date: string) => {
    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "Invalid date";
    }

    return parsedDate.toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  return (
    <div className="min-h-full rounded-2xl bg-[#11141d] p-4 text-white sm:p-6 lg:p-8">

      {/* Header */}
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">
            Alert History
          </h1>

          <p className="mt-2 text-sm text-gray-400">
            View your previously triggered price alerts.
          </p>
        </div>

        <button
          type="button"
          onClick={loadHistory}
          disabled={loading}
          className="rounded-lg bg-[#f5b942] px-5 py-2.5 font-semibold text-[#171a23] transition hover:bg-[#e5a92e] disabled:opacity-50"
        >
          {loading ? "Loading..." : "Refresh"}
        </button>
      </div>

      {/* Summary */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">

        <div className="rounded-xl border border-[#303747] bg-[#171a23] p-5">
          <p className="text-sm text-gray-400">
            Total Triggered Alerts
          </p>

          <h2 className="mt-3 text-3xl font-bold text-[#f5b942]">
            {history.length}
          </h2>
        </div>

        <div className="rounded-xl border border-[#303747] bg-[#171a23] p-5">
          <p className="text-sm text-gray-400">
            Above Alerts
          </p>

          <h2 className="mt-3 text-3xl font-bold text-green-400">
            {history.filter((item) => item.condition === "above").length}
          </h2>
        </div>

        <div className="rounded-xl border border-[#303747] bg-[#171a23] p-5">
          <p className="text-sm text-gray-400">
            Below Alerts
          </p>

          <h2 className="mt-3 text-3xl font-bold text-yellow-400">
            {history.filter((item) => item.condition === "below").length}
          </h2>
        </div>

      </div>

      {/* Search and Filters */}
      <div className="mb-6 flex flex-col gap-4 rounded-xl border border-[#303747] bg-[#171a23] p-5 md:flex-row">

        <div className="flex-1">
          <label className="mb-2 block text-sm text-gray-400">
            Search Cryptocurrency
          </label>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search BTCUSDT, ETHUSDT..."
            className="w-full rounded-lg border border-[#303747] bg-[#222633] px-4 py-3 text-white outline-none focus:border-[#f5b942]"
          />
        </div>

        <div className="w-full md:w-48">
          <label className="mb-2 block text-sm text-gray-400">
            Filter Condition
          </label>

          <select
            value={conditionFilter}
            onChange={(e) => setConditionFilter(e.target.value)}
            className="w-full rounded-lg border border-[#303747] bg-[#222633] px-4 py-3 text-white outline-none focus:border-[#f5b942]"
          >
            <option value="all">All Conditions</option>
            <option value="above">Above</option>
            <option value="below">Below</option>
          </select>
        </div>

        <div className="w-full md:w-48">
          <label className="mb-2 block text-sm text-gray-400">
            Sort By
          </label>

          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value)}
            className="w-full rounded-lg border border-[#303747] bg-[#222633] px-4 py-3 text-white outline-none focus:border-[#f5b942]"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
          </select>
        </div>

      </div>

      {/* Loading */}
      {loading && (
        <div className="rounded-xl border border-[#303747] bg-[#171a23] p-10 text-center text-gray-400">
          Loading alert history...
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <div className="rounded-xl border border-red-500/30 bg-[#171a23] p-8 text-center">
          <p className="mb-4 text-red-400">{error}</p>

          <button
            type="button"
            onClick={loadHistory}
            className="rounded-lg bg-[#f5b942] px-5 py-2 font-semibold text-[#171a23]"
          >
            Try Again
          </button>
        </div>
      )}

      {/* Empty */}
      {!loading && !error && history.length === 0 && (
        <div className="rounded-xl border border-[#303747] bg-[#171a23] p-12 text-center">
          <div className="mb-4 text-4xl">🔔</div>

          <h3 className="text-lg font-semibold">
            No Alert History Yet
          </h3>

          <p className="mt-2 text-sm text-gray-400">
            Your triggered price alerts will appear here.
          </p>
        </div>
      )}

      {/* No Matching Results */}
      {!loading && !error && history.length > 0 && filteredHistory.length === 0 && (
        <div className="rounded-xl border border-[#303747] bg-[#171a23] p-10 text-center text-gray-400">
          No matching alerts found.
        </div>
      )}

      {/* History Table */}
      {!loading && !error && filteredHistory.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-[#303747] bg-[#171a23]">

          <div className="flex justify-between border-b border-[#303747] p-5">
            <h2 className="font-semibold">
              Triggered Notifications
            </h2>

            <span className="text-sm text-gray-400">
              {filteredHistory.length} records
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">

              <thead className="bg-[#222633] text-sm text-gray-400">
                <tr>
                  <th className="px-5 py-4">Cryptocurrency</th>
                  <th className="px-5 py-4">Condition</th>
                  <th className="px-5 py-4">Target Price</th>
                  <th className="px-5 py-4">Triggered Price</th>
                  <th className="px-5 py-4">Date & Time</th>
                  <th className="px-5 py-4">Status</th>
                </tr>
              </thead>

              <tbody>
                {filteredHistory.map((item) => (
                  <tr
                    key={item.id}
                    className="border-t border-[#303747] transition hover:bg-[#222633]"
                  >
                    <td className="px-5 py-4 font-semibold">
                      {item.symbol}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          item.condition === "above"
                            ? "bg-green-500/10 text-green-400"
                            : "bg-yellow-500/10 text-yellow-400"
                        }`}
                      >
                        {item.condition === "above" ? "Above" : "Below"}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      ${formatPrice(item.targetPrice)}
                    </td>

                    <td className="px-5 py-4 font-semibold text-green-400">
                      ${formatPrice(item.triggeredPrice)}
                    </td>

                    <td className="px-5 py-4 text-sm text-gray-400">
                      {formatDate(item.triggeredAt)}
                    </td>

                    <td className="px-5 py-4">
                      <span className="rounded-full bg-green-500/10 px-3 py-1 text-xs font-semibold text-green-400">
                        Triggered
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>

            </table>
          </div>
        </div>
      )}

    </div>
  );
};
