
import { Request, Response, NextFunction } from "express";
import { verifyAuthToken } from "../utils/jwt.js";

// Keep this alias so existing controllers can continue using AuthRequest.
export type AuthRequest = Request;

export const authenticateUser = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      res.status(401).json({
        success: false,
        message: "Access denied. Token is required.",
      });
      return;
    }

    const token = authHeader.slice("Bearer ".length).trim();

    if (!token) {
      res.status(401).json({
        success: false,
        message: "Invalid token.",
      });
      return;
    }

    req.user = verifyAuthToken(token);

    next();
  } catch {
    res.status(401).json({
      success: false,
      message: "Invalid or expired token.",
    });
  }
};
