
import { Router } from "express";

import { authenticateUser } from "../middleware/authMiddleware.js";

import {
  getPortfolios,
  createPortfolio,
  updatePortfolio,
  deletePortfolio,
} from "../controllers/portfolioController.js";

const router = Router();

router.use(authenticateUser);

router.get("/", getPortfolios);
router.post("/", createPortfolio);
router.put("/:id", updatePortfolio);
router.delete("/:id", deletePortfolio);

export default router;
