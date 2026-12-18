import type { Response } from "express";
import mongoose from "mongoose";

import type { AuthRequest } from "../middleware/authMiddleware.js";
import {
  createSavedReport,
  getUserReportById,
  getUserReports,
  isValidReportType,
  validateReportInput,
} from "../services/reportService.js";

// --------------------------------------------------
// SAVE A GENERATED AI REPORT
// POST /api/reports
// --------------------------------------------------

export const saveReport = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const userId = req.user!.userId;
    const { data, error } = validateReportInput(req.body);

    if (error || !data) {
      res.status(400).json({
        success: false,
        message: error ?? "Invalid report data.",
      });
      return;
    }

    const saved = await createSavedReport(userId, data);

    res.status(201).json({
      success: true,
      message: "Report saved successfully.",
      data: saved,
    });
  } catch (error) {
    console.error("Save report error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to save report.",
    });
  }
};

// --------------------------------------------------
// GET ALL SAVED REPORTS FOR AUTHENTICATED USER
// GET /api/reports
// --------------------------------------------------

export const listReports = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const userId = req.user!.userId;
    const rawType = req.query.reportType;

    if (rawType !== undefined && rawType !== "" && !isValidReportType(rawType)) {
      res.status(400).json({
        success: false,
        message:
          "Invalid reportType filter. Expected coin-explanation, coin-comparison, or daily-summary.",
      });
      return;
    }

    const reports = await getUserReports(
      userId,
      isValidReportType(rawType) ? rawType : undefined,
    );

    res.status(200).json({
      success: true,
      message: "Saved reports fetched successfully.",
      data: reports,
    });
  } catch (error) {
    console.error("List reports error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch saved reports.",
    });
  }
};

// --------------------------------------------------
// GET ONE SAVED REPORT BY ID (OWNERSHIP ENFORCED)
// GET /api/reports/:id
// --------------------------------------------------

export const getReportById = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const userId = req.user!.userId;
    const reportId = req.params.id;

    if (
      typeof reportId !== "string" ||
      !mongoose.Types.ObjectId.isValid(reportId)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid report ID.",
      });
      return;
    }

    const report = await getUserReportById(userId, reportId);

    if (!report) {
      res.status(404).json({
        success: false,
        message: "Saved report not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Saved report fetched successfully.",
      data: report,
    });
  } catch (error) {
    console.error("Get report by ID error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch saved report.",
    });
  }
};
