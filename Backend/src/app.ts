
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";

import cors from "cors";
import helmet from "helmet";

import { getCorsOriginOption } from "./config/cors.js";
import watchlistRoutes from "./routes/watchlistRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import marketRoutes from "./routes/marketRoutes.js";
import transactionRoutes from "./routes/transactionRoutes.js";
import alertRoutes from "./routes/alertRoutes.js";
import portfolioRoutes from "./routes/portfolioRoutes.js";
import technicalIndicatorRoutes from "./routes/technicalIndicatorRoutes.js";
import scannerRoutes from "./routes/scannerRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";
import paperTradingRoutes from "./routes/paperTradingRoutes.js";

export function createApp() {
  const app = express();

  // Security headers
  app.use(helmet());

  // CORS Security
  app.use(
    cors({
      origin: getCorsOriginOption(),
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      allowedHeaders: ["Content-Type", "Authorization"],
      credentials: true,
    })
  );

  // JSON middleware
  app.use(express.json({ limit: "1mb" }));

  // Health check
  app.get("/api/health", (_req, res) => {
    res.status(200).json({
      success: true,
      message: "CoinPilot Backend is running successfully!",
    });
  });

  // API routes
  app.use("/api/auth", authRoutes);
  app.use("/api/market", marketRoutes);
  app.use("/api/transactions", transactionRoutes);
  app.use("/api/portfolios", portfolioRoutes);
  app.use("/api/watchlist", watchlistRoutes);
  app.use("/api/alerts", alertRoutes);
  app.use("/api/indicators", technicalIndicatorRoutes);
  app.use("/api/scanner", scannerRoutes);
  app.use("/api/ai", aiRoutes);
  app.use("/api/reports", reportRoutes);
  app.use("/api/paper-trading", paperTradingRoutes);

  // 404 handler
  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      message: "API endpoint not found.",
    });
  });

  // Global error handler
  app.use(
    (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
      void _next;
      if (
        err instanceof SyntaxError &&
        "status" in err &&
        (err as { status?: number }).status === 400
      ) {
        res.status(400).json({
          success: false,
          message: "Invalid JSON request body.",
        });
        return;
      }

      console.error("Unhandled Express error:", err);

      res.status(500).json({
        success: false,
        message: "Internal server error.",
      });
    }
  );

  return app;
}
