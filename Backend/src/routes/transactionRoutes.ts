
import { Router } from "express";

import { authenticateUser } from "../middleware/authMiddleware.js";

import {
  addTransaction,
  getTransactions,
  updateTransaction,
  deleteTransaction,getHoldings,
} from "../controllers/transactionController.js";

const router = Router();

// All transaction routes require authentication
router.use(authenticateUser);

// Add transaction
router.post("/", addTransaction);

// Get all transactions
router.get("/", getTransactions);

// Update transaction
router.put("/:id", updateTransaction);

// Delete transaction
router.delete("/:id", deleteTransaction);
router.get("/holdings", getHoldings);
export default router;
