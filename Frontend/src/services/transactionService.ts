import { apiFetch } from "./api";

export type TransactionSide = "buy" | "sell";

export interface PortfolioTransaction {
  _id: string;
  userId: string;
  portfolioId: string;
  symbol: string;
  side: TransactionSide;
  quantity: number;
  price: number;
  fee: number;
  transactedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTransactionInput {
  portfolioId: string;
  symbol: string;
  side: TransactionSide;
  quantity: number;
  price: number;
  fee?: number;
  transactedAt?: string;
}

interface TransactionListResponse {
  success: boolean;
  message: string;
  data: PortfolioTransaction[];
}

interface TransactionResponse {
  success: boolean;
  message: string;
  data: PortfolioTransaction;
}

interface ApiResponse {
  success: boolean;
  message: string;
}

export async function getTransactions(filters?: {
  portfolioId?: string;
  symbol?: string;
}): Promise<PortfolioTransaction[]> {
  const params = new URLSearchParams();

  if (filters?.portfolioId) {
    params.set("portfolioId", filters.portfolioId);
  }
  if (filters?.symbol) {
    params.set("symbol", filters.symbol);
  }

  const query = params.toString();
  const path = `/transactions${query ? `?${query}` : ""}`;

  const result = await apiFetch<TransactionListResponse>(path, {
    method: "GET",
    cache: "no-store",
    fallbackError: "Unable to fetch transactions.",
  });

  return Array.isArray(result.data) ? result.data : [];
}

export async function addTransaction(
  payload: CreateTransactionInput
): Promise<PortfolioTransaction> {
  const result = await apiFetch<TransactionResponse>("/transactions", {
    method: "POST",
    body: JSON.stringify(payload),
    fallbackError: "Unable to add transaction.",
  });

  return result.data;
}

export async function deleteTransaction(id: string): Promise<void> {
  await apiFetch<ApiResponse>(`/transactions/${id}`, {
    method: "DELETE",
    fallbackError: "Unable to delete transaction.",
  });
}
