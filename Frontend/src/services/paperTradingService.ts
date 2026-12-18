
import { apiFetch } from "./api";

// --------------------------------------------------
// INTERFACES
// --------------------------------------------------

export interface PaperPosition {
  symbol: string;
  quantity: number;
  averageBuyPrice: number;
}

export interface PaperWallet {
  _id: string;
  userId: string;
  balance: number;
  positions: PaperPosition[];
  createdAt: string;
  updatedAt: string;
}

export type PaperTradeSide = "buy" | "sell";

export interface PaperTrade {
  _id: string;
  symbol: string;
  side: PaperTradeSide;
  quantity: number;
  price: number;
  total: number;
  fee: number;
  realizedPnl: number;
  balanceAfter: number;
  executedAt: string;
}

interface PaperWalletResponse {
  success: boolean;
  message: string;
  wallet: PaperWallet;
}

interface PaperTradeResponse {
  success: boolean;
  message: string;
  wallet: PaperWallet;
  trade: PaperTrade;
}

// --------------------------------------------------
// GET PAPER WALLET
// --------------------------------------------------

export async function getPaperWallet(): Promise<PaperWallet> {
  const result = await apiFetch<PaperWalletResponse>(
    "/paper-trading/wallet",
    {
      method: "GET",
      cache: "no-store",
      fallbackError: "Unable to retrieve paper wallet.",
    }
  );

  return result.wallet;
}

// --------------------------------------------------
// EXECUTE PAPER BUY / SELL
// --------------------------------------------------

export async function executePaperTrade(
  symbol: string,
  side: PaperTradeSide,
  quantity: number
): Promise<PaperTradeResponse> {
  return apiFetch<PaperTradeResponse>("/paper-trading/trade", {
    method: "POST",
    body: JSON.stringify({
      symbol,
      side,
      quantity,
    }),
    fallbackError: "Unable to execute paper trade.",
  });
}

// --------------------------------------------------
// GET PAPER TRADE HISTORY
// --------------------------------------------------

export async function getPaperTradeHistory(
  page = 1,
  limit = 20
): Promise<{
  trades: PaperTrade[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}> {
  const result = await apiFetch<{
    success: boolean;
    message?: string;
    trades: PaperTrade[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
    };
  }>(`/paper-trading/history?page=${page}&limit=${limit}`, {
    method: "GET",
    cache: "no-store",
    fallbackError: "Unable to retrieve paper trade history.",
  });

  return {
    trades: result.trades,
    pagination: result.pagination,
  };
}
