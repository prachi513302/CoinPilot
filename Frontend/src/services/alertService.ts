
import { apiClient, extractApiErrorMessage } from "./api";

export interface PriceAlert {
  _id: string;
  symbol: string;
  condition: "above" | "below";
  targetPrice: number;
  isEnabled: boolean;
  isCurrentlyTriggered: boolean;
  history: {
    triggeredPrice: number;
    triggeredAt: string;
  }[];
  createdAt: string;
}

export const getAlerts = async (): Promise<PriceAlert[]> => {
  try {
    const response = await apiClient.get("/alerts");
    return response.data.data;
  } catch (error) {
    throw new Error(extractApiErrorMessage(error, "Unable to fetch alerts."));
  }
};

export const createAlert = async (
  symbol: string,
  condition: "above" | "below",
  targetPrice: number
): Promise<PriceAlert> => {
  try {
    const response = await apiClient.post("/alerts", {
      symbol,
      condition,
      targetPrice,
    });
    return response.data.data;
  } catch (error) {
    throw new Error(extractApiErrorMessage(error, "Unable to create alert."));
  }
};

export const updateAlert = async (
  id: string,
  targetPrice: number
): Promise<PriceAlert> => {
  try {
    const response = await apiClient.patch(`/alerts/${id}`, { targetPrice });
    return response.data.data;
  } catch (error) {
    throw new Error(extractApiErrorMessage(error, "Unable to update alert."));
  }
};

export const toggleAlert = async (
  id: string,
  isEnabled: boolean
): Promise<PriceAlert> => {
  try {
    const response = await apiClient.patch(`/alerts/${id}/toggle`, {
      isEnabled,
    });
    return response.data.data;
  } catch (error) {
    throw new Error(extractApiErrorMessage(error, "Unable to update alert."));
  }
};

export const deleteAlert = async (id: string): Promise<void> => {
  try {
    await apiClient.delete(`/alerts/${id}`);
  } catch (error) {
    throw new Error(extractApiErrorMessage(error, "Unable to delete alert."));
  }
};

export const getAlertHistory = async (id: string) => {
  try {
    const response = await apiClient.get(`/alerts/${id}/history`);
    return response.data.data;
  } catch (error) {
    throw new Error(
      extractApiErrorMessage(error, "Unable to fetch alert history.")
    );
  }
};
