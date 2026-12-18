import { Router } from "express";
import { authenticateUser } from "../middleware/authMiddleware.js";
import {
  evaluateScannerBody,
  getScannerConfig,
  getScannerResults,
} from "../controllers/scannerController.js";

const router = Router();

router.use(authenticateUser);

router.get("/config", getScannerConfig);
router.get("/", getScannerResults);
router.post("/evaluate", evaluateScannerBody);

export default router;
