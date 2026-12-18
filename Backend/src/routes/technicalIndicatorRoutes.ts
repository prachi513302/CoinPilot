
import { Router } from "express";
import { authenticateUser } from "../middleware/authMiddleware.js";
import { getTechnicalIndicators } from "../controllers/technicalIndicatorController.js";

const router = Router();

router.use(authenticateUser);

router.get("/", getTechnicalIndicators);

export default router;
