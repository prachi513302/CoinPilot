
import { apiClient, extractApiErrorMessage } from "./api";

export interface Watchlist {
  _id: string;
  userId: string;
  symbols: string[];
  createdAt: string;
  updatedAt: string;
}

interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

function ensureAuthenticated(): void {
  if (!localStorage.getItem("token")) {
    throw new Error("Please login to access your watchlist.");
  }
}

// GET WATCHLIST
export const getWatchlist = async (): Promise<Watchlist> => {
  ensureAuthenticated();
  try {
    const response = await apiClient.get<ApiResponse<Watchlist>>("/watchlist");
    return response.data.data;
  } catch (error) {
    throw new Error(
      extractApiErrorMessage(error, "Unable to fetch watchlist.")
    );
  }
};

// ADD SYMBOL
export const addWatchlistSymbol = async (
  symbol: string
): Promise<Watchlist> => {
  ensureAuthenticated();
  try {
    const response = await apiClient.post<ApiResponse<Watchlist>>(
      "/watchlist",
      { symbol }
    );
    return response.data.data;
  } catch (error) {
    throw new Error(
      extractApiErrorMessage(error, "Unable to add cryptocurrency.")
    );
  }
};

// REMOVE SYMBOL
export const removeWatchlistSymbol = async (
  symbol: string
): Promise<Watchlist> => {
  ensureAuthenticated();
  try {
    const response = await apiClient.delete<ApiResponse<Watchlist>>(
      `/watchlist/${encodeURIComponent(symbol)}`
    );
    return response.data.data;
  } catch (error) {
    throw new Error(
      extractApiErrorMessage(error, "Unable to remove cryptocurrency.")
    );
  }
};

// REORDER SYMBOLS
export const reorderWatchlist = async (
  symbols: string[]
): Promise<Watchlist> => {
  ensureAuthenticated();
  try {
    const response = await apiClient.patch<ApiResponse<Watchlist>>(
      "/watchlist/reorder",
      { symbols }
    );
    return response.data.data;
  } catch (error) {
    throw new Error(
      extractApiErrorMessage(error, "Unable to reorder watchlist.")
    );
  }
};
