
import { Router } from "express";

import { authenticateUser } from "../middleware/authMiddleware.js";

import {
  getPaperWallet,
  executePaperTrade,
  getPaperTradeHistory,
} from "../controllers/paperTradingController.js";

const router = Router();

// All Paper Trading routes require authentication.
router.use(authenticateUser);

// Get or create virtual wallet.
router.get("/wallet", getPaperWallet);

// Execute a Buy or Sell order.
router.post("/trade", executePaperTrade);

// Get paginated trade history.
router.get("/history", getPaperTradeHistory);

export default router;
