
import { Response } from "express";
import mongoose from "mongoose";
import Alert from "../models/Alert.js";
import { AuthRequest } from "../middleware/authMiddleware.js";
import { invalidateAlertCache } from "../services/alertEvaluatorService.js";
import { getBodyObject, getParamString } from "../utils/requestHelpers.js";

// GET ALERT ID SAFELY
const getAlertId = (req: AuthRequest): string | undefined => {
  return getParamString(req.params.id);
};

// GET ALL ALERTS
export const getAlerts = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const alerts = await Alert.find({
      userId: req.user!.userId,
    })
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({
      success: true,
      message: "Alerts fetched successfully.",
      data: alerts,
    });
  } catch (error) {
    console.error("Get alerts error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch alerts.",
    });
  }
};

// CREATE ALERT
export const createAlert = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const body = getBodyObject(req.body);

    if (!body) {
      res.status(400).json({
        success: false,
        message: "Invalid alert payload.",
      });
      return;
    }

    const { symbol, condition, targetPrice } = body;

    const normalizedSymbol =
      typeof symbol === "string" ? symbol.trim().toUpperCase() : "";

    const price = Number(targetPrice);

    if (!/^[A-Z0-9]{5,20}$/.test(normalizedSymbol)) {
      res.status(400).json({
        success: false,
        message: "Invalid cryptocurrency symbol.",
      });
      return;
    }

    if (condition !== "above" && condition !== "below") {
      res.status(400).json({
        success: false,
        message: "Condition must be above or below.",
      });
      return;
    }

    if (
      targetPrice === undefined ||
      targetPrice === null ||
      targetPrice === "" ||
      !Number.isFinite(price) ||
      price <= 0
    ) {
      res.status(400).json({
        success: false,
        message: "Target price must be greater than zero.",
      });
      return;
    }

    const alert = await Alert.create({
      userId: req.user!.userId,
      symbol: normalizedSymbol,
      condition,
      targetPrice: price,
    });

    invalidateAlertCache(normalizedSymbol);

    res.status(201).json({
      success: true,
      message: "Alert created successfully.",
      data: alert,
    });
  } catch (error) {
    console.error("Create alert error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to create alert.",
    });
  }
};

// UPDATE ALERT
export const updateAlert = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const alertId = getAlertId(req);

    if (!alertId || !mongoose.isValidObjectId(alertId)) {
      res.status(400).json({
        success: false,
        message: "Invalid alert ID.",
      });
      return;
    }

    const body = getBodyObject(req.body);

    if (!body) {
      res.status(400).json({
        success: false,
        message: "Invalid alert payload.",
      });
      return;
    }

    const { symbol, condition, targetPrice } = body;

    const updates: {
      symbol?: string;
      condition?: "above" | "below";
      targetPrice?: number;
      isCurrentlyTriggered?: boolean;
    } = {};

    if (symbol !== undefined) {
      if (
        typeof symbol !== "string" ||
        !/^[A-Z0-9]{5,20}$/.test(symbol.trim().toUpperCase())
      ) {
        res.status(400).json({
          success: false,
          message: "Invalid cryptocurrency symbol.",
        });
        return;
      }

      updates.symbol = symbol.trim().toUpperCase();
    }

    if (condition !== undefined) {
      if (condition !== "above" && condition !== "below") {
        res.status(400).json({
          success: false,
          message: "Invalid alert condition.",
        });
        return;
      }

      updates.condition = condition;
    }

    if (targetPrice !== undefined) {
      const price = Number(targetPrice);

      if (
        targetPrice === null ||
        targetPrice === "" ||
        !Number.isFinite(price) ||
        price <= 0
      ) {
        res.status(400).json({
          success: false,
          message: "Target price must be greater than zero.",
        });
        return;
      }

      updates.targetPrice = price;
    }

    if (
      updates.symbol !== undefined ||
      updates.condition !== undefined ||
      updates.targetPrice !== undefined
    ) {
      updates.isCurrentlyTriggered = false;
    }

    const alert = await Alert.findOneAndUpdate(
      {
        _id: alertId,
        userId: req.user!.userId,
      },
      { $set: updates },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!alert) {
      res.status(404).json({
        success: false,
        message: "Alert not found.",
      });
      return;
    }

    invalidateAlertCache(alert.symbol);

    res.status(200).json({
      success: true,
      message: "Alert updated successfully.",
      data: alert,
    });
  } catch (error) {
    console.error("Update alert error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update alert.",
    });
  }
};

// ENABLE / DISABLE ALERT
export const toggleAlert = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const alertId = getAlertId(req);

    if (!alertId || !mongoose.isValidObjectId(alertId)) {
      res.status(400).json({
        success: false,
        message: "Invalid alert ID.",
      });
      return;
    }

    const existingAlert = await Alert.findOne({
      _id: alertId,
      userId: req.user!.userId,
    });

    if (!existingAlert) {
      res.status(404).json({
        success: false,
        message: "Alert not found.",
      });
      return;
    }

    const body = getBodyObject(req.body);
    const isEnabled =
      typeof body?.isEnabled === "boolean"
        ? body.isEnabled
        : !existingAlert.isEnabled;

    existingAlert.isEnabled = isEnabled;

    if (!isEnabled) {
      existingAlert.isCurrentlyTriggered = false;
    }

    await existingAlert.save();
    invalidateAlertCache(existingAlert.symbol);

    res.status(200).json({
      success: true,
      message: `Alert ${isEnabled ? "enabled" : "disabled"} successfully.`,
      data: existingAlert,
    });
  } catch (error) {
    console.error("Toggle alert error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to toggle alert.",
    });
  }
};

// DELETE ALERT
export const deleteAlert = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const alertId = getAlertId(req);

    if (!alertId || !mongoose.isValidObjectId(alertId)) {
      res.status(400).json({
        success: false,
        message: "Invalid alert ID.",
      });
      return;
    }

    const alert = await Alert.findOneAndDelete({
      _id: alertId,
      userId: req.user!.userId,
    });

    if (!alert) {
      res.status(404).json({
        success: false,
        message: "Alert not found.",
      });
      return;
    }

    invalidateAlertCache(alert.symbol);

    res.status(200).json({
      success: true,
      message: "Alert deleted successfully.",
    });
  } catch (error) {
    console.error("Delete alert error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete alert.",
    });
  }
};

// GET ALERT HISTORY
export const getAlertHistory = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const alertId = getAlertId(req);

    if (!alertId || !mongoose.isValidObjectId(alertId)) {
      res.status(400).json({
        success: false,
        message: "Invalid alert ID.",
      });
      return;
    }

    const alert = await Alert.findOne({
      _id: alertId,
      userId: req.user!.userId,
    })
      .select("history")
      .lean();

    if (!alert) {
      res.status(404).json({
        success: false,
        message: "Alert not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Alert history fetched successfully.",
      data: alert.history,
    });
  } catch (error) {
    console.error("Get alert history error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch alert history.",
    });
  }
};

// DELETE ONE HISTORY RECORD
export const deleteAlertHistoryItem = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const alertId = getAlertId(req);

    const rawHistoryId = req.params.historyId;
    const historyId = Array.isArray(rawHistoryId)
      ? rawHistoryId[0]
      : rawHistoryId;

    if (!alertId || !mongoose.isValidObjectId(alertId)) {
      res.status(400).json({
        success: false,
        message: "Invalid alert ID.",
      });
      return;
    }

    if (!historyId || !mongoose.isValidObjectId(historyId)) {
      res.status(400).json({
        success: false,
        message: "Invalid history ID.",
      });
      return;
    }

    const alert = await Alert.findOneAndUpdate(
      {
        _id: alertId,
        userId: req.user!.userId,
        "history._id": historyId,
      },
      {
        $pull: {
          history: {
            _id: new mongoose.Types.ObjectId(historyId),
          },
        },
      },
      { new: true }
    );

    if (!alert) {
      res.status(404).json({
        success: false,
        message: "Alert or history record not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "History record deleted successfully.",
      data: alert.history,
    });
  } catch (error) {
    console.error("Delete alert history item error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete history record.",
    });
  }
};

// CLEAR ALL HISTORY FOR ONE ALERT
export const clearAlertHistory = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const alertId = getAlertId(req);

    if (!alertId || !mongoose.isValidObjectId(alertId)) {
      res.status(400).json({
        success: false,
        message: "Invalid alert ID.",
      });
      return;
    }

    const alert = await Alert.findOneAndUpdate(
      {
        _id: alertId,
        userId: req.user!.userId,
      },
      {
        $set: {
          history: [],
        },
      },
      { new: true }
    );

    if (!alert) {
      res.status(404).json({
        success: false,
        message: "Alert not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Alert history cleared successfully.",
      data: alert.history,
    });
  } catch (error) {
    console.error("Clear alert history error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to clear alert history.",
    });
  }
};
