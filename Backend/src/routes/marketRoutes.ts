
import { Router } from "express";

import {
  getMarketPrice,
  getMarketTicker,
  getMarketKlines,
  getLiveMarketPrices,
  getLiveMarketPrice,
} from "../controllers/marketController.js";

const router = Router();

// Binance REST API routes
router.get("/price/:symbol", getMarketPrice);
router.get("/ticker/:symbol", getMarketTicker);
router.get("/klines/:symbol", getMarketKlines);

// Binance WebSocket cached-price routes
router.get("/live-prices", getLiveMarketPrices);
router.get("/live-prices/:symbol", getLiveMarketPrice);

export default router;
