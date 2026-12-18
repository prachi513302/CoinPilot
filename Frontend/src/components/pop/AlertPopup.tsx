
import { useEffect, useState, type FormEvent } from "react";
import { useLocation } from "react-router-dom";

import {
  subscribeAlertTriggered,
  subscribeLiveMarket,
  type AlertTriggered,
} from "../../services/liveMarket";

import {
  executePaperTrade,
  getPaperWallet,
  type PaperTrade,
  type PaperTradeSide,
  type PaperWallet,
} from "../../services/paperTradingService";

import "./AlertPopup.css";

export const AlertPopup = () => {
  const [alert, setAlert] = useState<AlertTriggered | null>(null);
  const [currentPrice, setCurrentPrice] = useState<number | null>(null);

  const [tradingSide, setTradingSide] =
    useState<PaperTradeSide | null>(null);

  const [wallet, setWallet] = useState<PaperWallet | null>(null);
  const [walletLoading, setWalletLoading] = useState(false);

  const [quantity, setQuantity] = useState("0.001");
  const [tradeLoading, setTradeLoading] = useState(false);

  const [tradeError, setTradeError] = useState("");
  const [tradeSuccess, setTradeSuccess] = useState("");

  const [executedTrade, setExecutedTrade] =
    useState<PaperTrade | null>(null);

  const location = useLocation();
  const hasToken = Boolean(localStorage.getItem("token"));

  // ------------------------------------------------
  // LISTEN FOR PRICE ALERTS
  // ------------------------------------------------

  useEffect(() => {
    if (!hasToken) {
      return;
    }

    const unsubscribe = subscribeAlertTriggered((newAlert) => {
      setAlert(newAlert);
      setCurrentPrice(newAlert.triggeredPrice);
    });

    return unsubscribe;
  }, [hasToken, location.pathname]);

  const activeAlert = hasToken ? alert : null;

  // ------------------------------------------------
  // LISTEN FOR LIVE MARKET PRICE UPDATES
  // ------------------------------------------------

  useEffect(() => {
    if (!activeAlert) {
      return;
    }

    const unsubscribe = subscribeLiveMarket((prices) => {
      const ticker = prices.find(
        (item) =>
          item.symbol.toUpperCase() ===
          activeAlert.symbol.toUpperCase()
      );

      if (ticker) {
        const latestPrice = Number(
          ticker.price || ticker.lastPrice
        );

        if (Number.isFinite(latestPrice) && latestPrice > 0) {
          setCurrentPrice(latestPrice);
        }
      }
    });

    return unsubscribe;
  }, [activeAlert]);

  // ------------------------------------------------
  // LOAD WALLET WHEN TRADING MODAL OPENS
  // ------------------------------------------------

  useEffect(() => {
    if (!tradingSide) {
      return;
    }

    let cancelled = false;

    const loadWallet = async () => {
      try {
        setWalletLoading(true);
        setTradeError("");

        const walletData = await getPaperWallet();

        if (!cancelled) {
          setWallet(walletData);
        }
      } catch (error) {
        if (!cancelled) {
          setTradeError(
            error instanceof Error
              ? error.message
              : "Unable to load paper wallet."
          );
        }
      } finally {
        if (!cancelled) {
          setWalletLoading(false);
        }
      }
    };

    loadWallet();

    return () => {
      cancelled = true;
    };
  }, [tradingSide]);

  // ------------------------------------------------
  // FORMAT PRICE
  // ------------------------------------------------

  const formatPrice = (price: number): string => {
    return new Intl.NumberFormat("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 8,
    }).format(price);
  };

  // ------------------------------------------------
  // OPEN TRADING MODAL
  // ------------------------------------------------

  const openTradeModal = (side: PaperTradeSide) => {
    setTradingSide(side);
    setQuantity("0.001");
    setTradeError("");
    setTradeSuccess("");
    setExecutedTrade(null);
    setWallet(null);
  };

  // ------------------------------------------------
  // CLOSE TRADING MODAL
  // ------------------------------------------------

  const closeTradeModal = () => {
    if (tradeLoading) {
      return;
    }

    setTradingSide(null);
    setTradeError("");
    setTradeSuccess("");
    setExecutedTrade(null);
    setWallet(null);
  };

  // ------------------------------------------------
  // CLOSE ALERT POPUP
  // ------------------------------------------------

  const closeAlert = () => {
    if (tradeLoading) {
      return;
    }

    setTradingSide(null);
    setTradeError("");
    setTradeSuccess("");
    setExecutedTrade(null);
    setWallet(null);
    setAlert(null);
    setCurrentPrice(null);
  };

  useEffect(() => {
    if (!activeAlert) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }

      if (tradingSide) {
        if (!tradeLoading) {
          setTradingSide(null);
          setTradeError("");
          setTradeSuccess("");
          setExecutedTrade(null);
          setWallet(null);
        }
        return;
      }

      setAlert(null);
      setCurrentPrice(null);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeAlert, tradingSide, tradeLoading]);

  // ------------------------------------------------
  // ESTIMATED TRADE VALUES
  // ------------------------------------------------

  const tradeQuantity = Number(quantity);

  const estimatedPrice =
    currentPrice ?? activeAlert?.triggeredPrice ?? 0;

  const estimatedTotal =
    Number.isFinite(tradeQuantity) && tradeQuantity > 0
      ? tradeQuantity * estimatedPrice
      : 0;

  const estimatedFee = estimatedTotal * 0.001;

  const existingPosition = wallet?.positions.find(
    (position) =>
      position.symbol.toUpperCase() ===
      activeAlert?.symbol.toUpperCase()
  );

  // ------------------------------------------------
  // EXECUTE TRADE
  // ------------------------------------------------

  const handleTradeSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!activeAlert || !tradingSide) {
      return;
    }

    if (
      !Number.isFinite(tradeQuantity) ||
      tradeQuantity <= 0
    ) {
      setTradeError("Please enter a valid positive quantity.");
      return;
    }

    try {
      setTradeLoading(true);
      setTradeError("");
      setTradeSuccess("");
      setExecutedTrade(null);

      const result = await executePaperTrade(
        activeAlert.symbol,
        tradingSide,
        tradeQuantity
      );

      setWallet(result.wallet);
      setExecutedTrade(result.trade);
      setTradeSuccess(result.message);
    } catch (error) {
      setTradeError(
        error instanceof Error
          ? error.message
          : "Unable to execute paper trade."
      );
    } finally {
      setTradeLoading(false);
    }
  };

  if (!activeAlert) {
    return null;
  }

  return (
    <>
      {/* ------------------------------------------
          PRICE ALERT POPUP
      ------------------------------------------ */}

      <div className="alert-popup-container" onClick={closeAlert}>
        <div
          className="alert-popup"
          role="dialog"
          aria-modal="true"
          aria-labelledby="alert-popup-heading"
          key={`${activeAlert.alertId}-${activeAlert.triggeredAt}`}
          onClick={(event) => event.stopPropagation()}
        >
          <div className="alert-popup-header">
            <div className="alert-popup-title">
              <span className="alert-popup-icon">!</span>

              <div>
                <h3 id="alert-popup-heading">Price Alert Triggered</h3>

                <span className="alert-popup-subtitle">
                  {activeAlert.symbol}
                </span>
              </div>
            </div>

            <button
              type="button"
              className="alert-popup-close"
              onClick={closeAlert}
              aria-label="Close alert"
            >
              ×
            </button>
          </div>

          <p className="alert-popup-message">
            {activeAlert.symbol} has reached your{" "}
            {activeAlert.condition} price alert!
          </p>

          <div className="alert-popup-details">
            <div>
              <span>Condition</span>
              <strong>Price {activeAlert.condition}</strong>
            </div>

            <div>
              <span>Target Price</span>
              <strong>
                ${formatPrice(activeAlert.targetPrice)}
              </strong>
            </div>

            <div>
              <span>Triggered Price</span>
              <strong>
                ${formatPrice(activeAlert.triggeredPrice)}
              </strong>
            </div>

            <div>
              <span>Current Live Price</span>

              <strong className="alert-triggered-price">
                {currentPrice !== null
                  ? `$${formatPrice(currentPrice)}`
                  : "Waiting for price..."}
              </strong>
            </div>
          </div>

          <div className="alert-popup-footer">
            <span>
              Triggered at:{" "}
              {new Date(activeAlert.triggeredAt).toLocaleString()}
            </span>
          </div>

          {/* BUY AND SELL ACTIONS */}

          <div className="alert-trading-actions">
            <button
              type="button"
              className="alert-buy-button"
              onClick={() => openTradeModal("buy")}
            >
              Buy {activeAlert.symbol}
            </button>

            <button
              type="button"
              className="alert-sell-button"
              onClick={() => openTradeModal("sell")}
            >
              Sell {activeAlert.symbol}
            </button>
          </div>

          {/* CLOSE ALERT */}

          <button
            type="button"
            className="alert-popup-action"
            onClick={closeAlert}
          >
            Close
          </button>
        </div>
      </div>

      {/* ------------------------------------------
          PAPER TRADING MODAL
      ------------------------------------------ */}

      {tradingSide && (
        <div
          className="paper-trade-modal-overlay"
          onClick={closeTradeModal}
        >
          <div
            className="paper-trade-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="paper-trade-heading"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="paper-trade-header">
              <div>
                <span className="paper-trade-label">
                  PAPER TRADING
                </span>

                <h2 id="paper-trade-heading">
                  {tradingSide === "buy" ? "Buy" : "Sell"}{" "}
                  {activeAlert.symbol}
                </h2>
              </div>

              <button
                type="button"
                className="paper-trade-close"
                aria-label="Close paper trading modal"
                onClick={closeTradeModal}
                disabled={tradeLoading}
              >
                ×
              </button>
            </div>

            {walletLoading ? (
              <div className="paper-trade-loading">
                Loading virtual wallet...
              </div>
            ) : (
              <>
                <div className="paper-wallet-balance">
                  <span>Available Virtual Balance</span>

                  <strong>
                    {wallet
                      ? `${formatPrice(wallet.balance)} USDT`
                      : "Unavailable"}
                  </strong>
                </div>

                <div className="paper-trade-market-info">
                  <div>
                    <span>Indicative Market Price</span>

                    <strong>
                      ${formatPrice(estimatedPrice)}
                    </strong>
                  </div>

                  {tradingSide === "sell" && (
                    <div>
                      <span>Available Holdings</span>

                      <strong>
                        {existingPosition?.quantity ?? 0}{" "}
                        {activeAlert.symbol.replace("USDT", "")}
                      </strong>
                    </div>
                  )}
                </div>

                <form onSubmit={handleTradeSubmit}>
                  <label
                    className="paper-trade-input-label"
                    htmlFor="paper-trade-quantity"
                  >
                    Quantity
                  </label>

                  <input
                    id="paper-trade-quantity"
                    type="number"
                    min="0.00000001"
                    step="any"
                    value={quantity}
                    onChange={(event) =>
                      setQuantity(event.target.value)
                    }
                    placeholder="Enter quantity"
                    disabled={
                      tradeLoading || Boolean(tradeSuccess)
                    }
                    required
                  />

                  <div className="paper-trade-estimate">
                    <div>
                      <span>Estimated Total</span>

                      <strong>
                        {formatPrice(estimatedTotal)} USDT
                      </strong>
                    </div>

                    <div>
                      <span>Estimated Fee (0.1%)</span>

                      <strong>
                        {formatPrice(estimatedFee)} USDT
                      </strong>
                    </div>

                    {tradingSide === "buy" && (
                      <div>
                        <span>Total Including Fee</span>

                        <strong>
                          {formatPrice(
                            estimatedTotal + estimatedFee
                          )}{" "}
                          USDT
                        </strong>
                      </div>
                    )}

                    {tradingSide === "sell" && (
                      <div>
                        <span>Estimated Proceeds After Fee</span>

                        <strong>
                          {formatPrice(
                            estimatedTotal - estimatedFee
                          )}{" "}
                          USDT
                        </strong>
                      </div>
                    )}
                  </div>

                  {tradeError && (
                    <div className="paper-trade-error">
                      {tradeError}
                    </div>
                  )}

                  {tradeSuccess && executedTrade && (
                    <div className="paper-trade-success">
                      <strong>{tradeSuccess}</strong>

                      <div>
                        Execution Price: $
                        {formatPrice(executedTrade.price)}
                      </div>

                      <div>
                        Quantity: {executedTrade.quantity}
                      </div>

                      <div>
                        Trade Fee:{" "}
                        {formatPrice(executedTrade.fee)} USDT
                      </div>

                      {executedTrade.side === "sell" && (
                        <div>
                          Realized P/L:{" "}
                          {formatPrice(
                            executedTrade.realizedPnl
                          )}{" "}
                          USDT
                        </div>
                      )}

                      <div>
                        Updated Balance:{" "}
                        {formatPrice(
                          executedTrade.balanceAfter
                        )}{" "}
                        USDT
                      </div>
                    </div>
                  )}

                  {!tradeSuccess && (
                    <button
                      type="submit"
                      className={
                        tradingSide === "buy"
                          ? "paper-trade-submit buy"
                          : "paper-trade-submit sell"
                      }
                      disabled={
                        tradeLoading ||
                        walletLoading ||
                        !wallet
                      }
                    >
                      {tradeLoading
                        ? "Processing..."
                        : `Confirm ${tradingSide.toUpperCase()}`}
                    </button>
                  )}

                  {tradeSuccess && (
                    <button
                      type="button"
                      className="paper-trade-done"
                      onClick={closeTradeModal}
                    >
                      Done
                    </button>
                  )}
                </form>

                <p className="paper-trade-disclaimer">
                  This is a simulated trade using virtual funds.
                  The actual execution price is determined by
                  the backend market price.
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
};
