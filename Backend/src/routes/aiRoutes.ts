
import { Router } from "express";

import { authenticateUser } from "../middleware/authMiddleware.js";
import { aiRateLimiter } from "../middleware/rateLimitMiddleware.js";

import {
  prepareAIInsights,
  generateAIInsights,
  compareCoins,
  generateDailySummary,
} from "../controllers/aiController.js";

const router = Router();

router.use(authenticateUser);
router.use(aiRateLimiter);

router.post("/prepare", prepareAIInsights);

router.post("/generate", generateAIInsights);

router.post("/compare", compareCoins);

router.post("/daily-summary", generateDailySummary);

export default router;
