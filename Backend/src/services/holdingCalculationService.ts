
export class HoldingCalculationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HoldingCalculationError";
  }
}

export interface HoldingTransaction {
  symbol: string;
  side: "buy" | "sell";
  quantity: number;
  price: number;
  fee: number;
  transactedAt: Date | string;
}

export interface Holding {
  symbol: string;
  totalBuyQuantity: number;
  totalSellQuantity: number;
  remainingQuantity: number;
  averageCost: number;
  remainingCost: number;
  realisedPnl: number;
  transactionCount: number;
}

export function calculateHoldings(
  transactions: HoldingTransaction[]
): Holding[] {
  const groupedTransactions = new Map<
    string,
    HoldingTransaction[]
  >();

  // Group transactions by cryptocurrency symbol
  for (const transaction of transactions) {
    const symbol = transaction.symbol.trim().toUpperCase();

    if (!groupedTransactions.has(symbol)) {
      groupedTransactions.set(symbol, []);
    }

    groupedTransactions.get(symbol)!.push(transaction);
  }

  const holdings: Holding[] = [];

  // Calculate holdings separately for each cryptocurrency
  for (const [symbol, records] of groupedTransactions) {
    const sortedTransactions = [...records].sort(
      (a, b) =>
        new Date(a.transactedAt).getTime() -
        new Date(b.transactedAt).getTime()
    );

    let totalBuyQuantity = 0;
    let totalSellQuantity = 0;

    let remainingQuantity = 0;
    let remainingCost = 0;

    let realisedPnl = 0;

    for (const transaction of sortedTransactions) {
      const { side, quantity, price, fee } = transaction;

      if (
        !Number.isFinite(quantity) ||
        !Number.isFinite(price) ||
        !Number.isFinite(fee) ||
        quantity <= 0 ||
        price <= 0 ||
        fee < 0
      ) {
        throw new HoldingCalculationError(
          `Invalid transaction data for ${symbol}.`
        );
      }

      if (side === "buy") {
        // Include buying fee in the purchase cost
        const purchaseCost = quantity * price + fee;

        totalBuyQuantity += quantity;
        remainingQuantity += quantity;
        remainingCost += purchaseCost;
      } else if (side === "sell") {
        // Prevent selling more coins than currently held
        if (quantity > remainingQuantity + 1e-10) {
          throw new HoldingCalculationError(
            `Insufficient ${symbol} holdings. Available: ${remainingQuantity}, requested: ${quantity}.`
          );
        }

        if (remainingQuantity <= 0) {
          throw new HoldingCalculationError(
            `Cannot sell ${symbol} because no holdings are available.`
          );
        }

        // Weighted average cost before selling
        const averageCost = remainingCost / remainingQuantity;

        // Cost basis of the quantity being sold
        const soldCost = averageCost * quantity;

        // Include selling fee in selling proceeds
        const sellingProceeds = quantity * price - fee;

        // Calculate realised profit or loss
        realisedPnl += sellingProceeds - soldCost;

        totalSellQuantity += quantity;
        remainingQuantity -= quantity;
        remainingCost -= soldCost;

        // Avoid tiny floating-point residuals
        if (remainingQuantity < 1e-10) {
          remainingQuantity = 0;
          remainingCost = 0;
        }
      }
    }

    const averageCost =
      remainingQuantity > 0
        ? remainingCost / remainingQuantity
        : 0;

    holdings.push({
      symbol,
      totalBuyQuantity,
      totalSellQuantity,
      remainingQuantity,
      averageCost,
      remainingCost,
      realisedPnl,
      transactionCount: records.length,
    });
  }

  return holdings;
}
