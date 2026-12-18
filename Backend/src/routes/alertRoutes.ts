
import { Router } from "express";
import { authenticateUser } from "../middleware/authMiddleware.js";

import {
  getAlerts,
  createAlert,
  updateAlert,
  toggleAlert,
  deleteAlert,
  getAlertHistory,
  deleteAlertHistoryItem,
  clearAlertHistory,
} from "../controllers/alertController.js";

const router = Router();

router.use(authenticateUser);

router.get("/", getAlerts);
router.post("/", createAlert);

router.get("/:id/history", getAlertHistory);
router.delete("/:id/history", clearAlertHistory);
router.delete("/:id/history/:historyId", deleteAlertHistoryItem);
router.patch("/:id", updateAlert);
router.patch("/:id/toggle", toggleAlert);

router.delete("/:id", deleteAlert);

export default router;
