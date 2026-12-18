
import { apiFetch } from "./api";

// PORTFOLIO INTERFACE
export interface Portfolio {
  _id: string;
  userId: string;
  name: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

// HOLDING INTERFACE
export interface Holding {
  symbol: string;
  totalBuyQuantity: number;
  totalSellQuantity: number;
  remainingQuantity: number;
  averageCost: number;
  remainingCost: number;
  realisedPnl: number;
  transactionCount: number;
  currentPrice: number | null;
  marketValue: number | null;
  unrealisedPnl: number | null;
  unrealisedPnlPercent: number | null;
  totalPnl: number | null;
  priceAvailable: boolean;
  priceUpdatedAt: string | null;
}

// API RESPONSE INTERFACES
interface PortfolioListResponse {
  success: boolean;
  message: string;
  data: Portfolio[];
}

interface PortfolioResponse {
  success: boolean;
  message: string;
  data: Portfolio;
}

interface HoldingsResponse {
  success: boolean;
  message: string;
  data: Holding[];
}

interface ApiResponse {
  success: boolean;
  message: string;
}

// GET ALL PORTFOLIOS
export async function getPortfolios(): Promise<Portfolio[]> {
  const result = await apiFetch<PortfolioListResponse>("/portfolios", {
    method: "GET",
    cache: "no-store",
    fallbackError: "Unable to fetch portfolios.",
  });

  return result.data;
}

// CREATE PORTFOLIO
export async function createPortfolio(
  name: string,
  description: string
): Promise<Portfolio> {
  const result = await apiFetch<PortfolioResponse>("/portfolios", {
    method: "POST",
    body: JSON.stringify({ name, description }),
    fallbackError: "Unable to create portfolio.",
  });

  return result.data;
}

// UPDATE PORTFOLIO
export async function updatePortfolio(
  id: string,
  name: string,
  description: string
): Promise<Portfolio> {
  const result = await apiFetch<PortfolioResponse>(`/portfolios/${id}`, {
    method: "PUT",
    body: JSON.stringify({ name, description }),
    fallbackError: "Unable to update portfolio.",
  });

  return result.data;
}

// DELETE PORTFOLIO
export async function deletePortfolio(id: string): Promise<void> {
  await apiFetch<ApiResponse>(`/portfolios/${id}`, {
    method: "DELETE",
    fallbackError: "Unable to delete portfolio.",
  });
}

// GET CALCULATED HOLDINGS
export async function getHoldings(): Promise<Holding[]> {
  const result = await apiFetch<HoldingsResponse>(
    "/transactions/holdings",
    {
      method: "GET",
      cache: "no-store",
      fallbackError: "Unable to fetch holdings.",
    }
  );

  if (!Array.isArray(result.data)) {
    throw new Error("Invalid holdings response from server.");
  }

  return result.data;
}
