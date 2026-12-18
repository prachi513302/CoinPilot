import { Router } from "express";
import { authenticateUser } from "../middleware/authMiddleware.js";
import {
  getReportById,
  listReports,
  saveReport,
} from "../controllers/reportController.js";

const router = Router();

router.use(authenticateUser);

router.get("/", listReports);
router.post("/", saveReport);
router.get("/:id", getReportById);

export default router;
