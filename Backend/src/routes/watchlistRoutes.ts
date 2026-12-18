
import { Router } from "express";

import { authenticateUser } from "../middleware/authMiddleware.js";

import {
  getWatchlist,
  addWatchlistSymbol,
  removeWatchlistSymbol,
  reorderWatchlist,
} from "../controllers/watchlistController.js";

const router = Router();

// All watchlist routes require authentication
router.use(authenticateUser);

// Get user's watchlist
router.get("/", getWatchlist);

// Add cryptocurrency
router.post("/", addWatchlistSymbol);

// Remove cryptocurrency
router.delete("/:symbol", removeWatchlistSymbol);

// Reorder cryptocurrencies
router.patch("/reorder", reorderWatchlist);

export default router;
