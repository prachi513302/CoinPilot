
import type { Response } from "express";
import mongoose from "mongoose";

import Portfolio from "../models/Portfolio.js";
import Transaction from "../models/Transaction.js";
import type { AuthRequest } from "../middleware/authMiddleware.js";

// Validate MongoDB duplicate key error
function isDuplicateError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

// Safely read portfolio ID from Express route parameters
function getPortfolioId(req: AuthRequest): string | null {
  const id: unknown = req.params.id;

  if (typeof id !== "string" || !mongoose.Types.ObjectId.isValid(id)) {
    return null;
  }

  return id;
}

// ================= GET ALL PORTFOLIOS =================

export const getPortfolios = async (
  req: AuthRequest,
  res: Response,
) => {
  try {
    const userId = req.user!.userId;

    const portfolios = await Portfolio.find({ userId })
      .sort({
        createdAt: -1,
      })
      .lean();

    return res.status(200).json({
      success: true,
      message: "Portfolios fetched successfully.",
      data: portfolios,
    });
  } catch (error) {
    console.error("Get portfolios error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch portfolios.",
    });
  }
};

// ================= CREATE PORTFOLIO =================

export const createPortfolio = async (
  req: AuthRequest,
  res: Response,
) => {
  try {
    const userId = req.user!.userId;

    const name =
      typeof req.body?.name === "string"
        ? req.body.name.trim()
        : "";

    const description =
      typeof req.body?.description === "string"
        ? req.body.description.trim()
        : "";

    if (!name) {
      return res.status(400).json({
        success: false,
        message: "Portfolio name is required.",
      });
    }

    if (name.length > 50) {
      return res.status(400).json({
        success: false,
        message: "Portfolio name cannot exceed 50 characters.",
      });
    }

    if (description.length > 250) {
      return res.status(400).json({
        success: false,
        message: "Description cannot exceed 250 characters.",
      });
    }

    const existingPortfolio = await Portfolio.findOne({
      userId,
      name,
    });

    if (existingPortfolio) {
      return res.status(409).json({
        success: false,
        message: "A portfolio with this name already exists.",
      });
    }

    const portfolio = await Portfolio.create({
      userId,
      name,
      description,
    });

    return res.status(201).json({
      success: true,
      message: "Portfolio created successfully.",
      data: portfolio,
    });
  } catch (error) {
    if (isDuplicateError(error)) {
      return res.status(409).json({
        success: false,
        message: "A portfolio with this name already exists.",
      });
    }

    console.error("Create portfolio error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create portfolio.",
    });
  }
};

// ================= UPDATE PORTFOLIO =================

export const updatePortfolio = async (
  req: AuthRequest,
  res: Response,
) => {
  try {
    const userId = req.user!.userId;
    const id = getPortfolioId(req);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Invalid portfolio ID.",
      });
    }

    const portfolio = await Portfolio.findOne({
      _id: id,
      userId,
    });

    if (!portfolio) {
      return res.status(404).json({
        success: false,
        message: "Portfolio not found.",
      });
    }

    const { name, description } = req.body ?? {};

    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        return res.status(400).json({
          success: false,
          message: "Portfolio name cannot be empty.",
        });
      }

      if (name.trim().length > 50) {
        return res.status(400).json({
          success: false,
          message: "Portfolio name cannot exceed 50 characters.",
        });
      }

      portfolio.name = name.trim();
    }

    if (description !== undefined) {
      if (typeof description !== "string") {
        return res.status(400).json({
          success: false,
          message: "Description must be text.",
        });
      }

      if (description.trim().length > 250) {
        return res.status(400).json({
          success: false,
          message: "Description cannot exceed 250 characters.",
        });
      }

      portfolio.description = description.trim();
    }

    await portfolio.save();

    return res.status(200).json({
      success: true,
      message: "Portfolio updated successfully.",
      data: portfolio,
    });
  } catch (error) {
    if (isDuplicateError(error)) {
      return res.status(409).json({
        success: false,
        message: "A portfolio with this name already exists.",
      });
    }

    console.error("Update portfolio error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update portfolio.",
    });
  }
};

// ================= DELETE PORTFOLIO =================

export const deletePortfolio = async (
  req: AuthRequest,
  res: Response,
) => {
  try {
    const userId = req.user!.userId;
    const id = getPortfolioId(req);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Invalid portfolio ID.",
      });
    }

    const portfolio = await Portfolio.findOne({
      _id: id,
      userId,
    });

    if (!portfolio) {
      return res.status(404).json({
        success: false,
        message: "Portfolio not found.",
      });
    }

    // Prevent deleting portfolios that contain transactions
    const existingTransactions = await Transaction.exists({
      portfolioId: portfolio._id,
      userId,
    });

    if (existingTransactions) {
      return res.status(409).json({
        success: false,
        message:
          "This portfolio contains transactions. Remove or transfer its transactions before deleting it.",
      });
    }

    await Portfolio.deleteOne({
      _id: portfolio._id,
      userId,
    });

    return res.status(200).json({
      success: true,
      message: "Portfolio deleted successfully.",
    });
  } catch (error) {
    console.error("Delete portfolio error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete portfolio.",
    });
  }
};
