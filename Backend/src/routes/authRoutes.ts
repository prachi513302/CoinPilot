
import { Router } from "express";

import {
  registerUser,
  loginUser,
  googleLogin,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
} from "../controllers/authController.js";

import {
  authenticateUser,
  type AuthRequest,
} from "../middleware/authMiddleware.js";
import { authRateLimiter } from "../middleware/rateLimitMiddleware.js";
import User from "../models/User.js";

const router = Router();

// Registration
router.post("/register", authRateLimiter, registerUser);

// Email and password login
router.post("/login", authRateLimiter, loginUser);

// Google login
router.post("/google", authRateLimiter, googleLogin);

// Protected profile route
router.get("/profile", authenticateUser, async (req, res) => {
  try {
    const authReq = req as AuthRequest;
    const userId = authReq.user?.userId;

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const user = await User.findById(userId)
      .select("_id fullName email role authProvider")
      .lean();

    if (!user) {
      res.status(404).json({
        success: false,
        message: "User not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Authentication successful",
      user: {
        userId: user._id.toString(),
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        authProvider: user.authProvider,
      },
    });
  } catch (error) {
    console.error("Profile fetch error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to fetch user profile.",
    });
  }
});

router.post("/forgot-password", authRateLimiter, forgotPassword);
router.post("/verify-reset-otp", authRateLimiter, verifyResetOtp);
router.post("/reset-password", authRateLimiter, resetPassword);

export default router;
