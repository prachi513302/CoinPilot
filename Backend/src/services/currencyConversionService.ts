
interface CoinGeckoResponse {
  tether?: {
    inr?: number;
  };
}

interface ConversionRate {
  rate: number;
  updatedAt: Date;
}

let cachedRate: ConversionRate | null = null;
let inFlightRateRequest: Promise<ConversionRate> | null = null;

const CACHE_DURATION = 60 * 1000;
const FETCH_TIMEOUT_MS = 5000;

export const getUsdtToInrRate = async (): Promise<ConversionRate> => {
  // Return cached rate if it is less than 60 seconds old
  if (
    cachedRate &&
    Date.now() - cachedRate.updatedAt.getTime() < CACHE_DURATION
  ) {
    return cachedRate;
  }

  if (inFlightRateRequest) {
    return inFlightRateRequest;
  }

  inFlightRateRequest = (async () => {
    try {
      const response = await fetch(
        "https://api.coingecko.com/api/v3/simple/price?ids=tether&vs_currencies=inr",
        { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }
      );

      if (!response.ok) {
        throw new Error("Unable to fetch USDT to INR conversion rate.");
      }

      const data = (await response.json()) as CoinGeckoResponse;
      const rate = data.tether?.inr;

      if (
        typeof rate !== "number" ||
        !Number.isFinite(rate) ||
        rate <= 0
      ) {
        throw new Error("Invalid USDT to INR conversion rate.");
      }

      cachedRate = {
        rate,
        updatedAt: new Date(),
      };

      return cachedRate;
    } catch (error) {
      // Use the previous cached rate if the API temporarily fails
      if (cachedRate) {
        console.warn("Using cached USDT to INR conversion rate.");
        return cachedRate;
      }

      throw error;
    } finally {
      inFlightRateRequest = null;
    }
  })();

  return inFlightRateRequest;
};
