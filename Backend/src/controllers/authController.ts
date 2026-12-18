

import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { OAuth2Client } from "google-auth-library";
import crypto from "crypto";

import User from "../models/User.js";
import { signAuthToken } from "../utils/jwt.js";
import { sendEmail } from "../utils/sendEmail.js";


const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let cachedGoogleClient: { clientId: string; client: OAuth2Client } | null = null;

function getGoogleClient(): OAuth2Client {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();

  if (!clientId) {
    throw new Error("GOOGLE_CLIENT_ID is not set");
  }

  if (!cachedGoogleClient || cachedGoogleClient.clientId !== clientId) {
    cachedGoogleClient = {
      clientId,
      client: new OAuth2Client({ clientId }),
    };
  }

  return cachedGoogleClient.client;
}

// Read required string
function readRequiredString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

// Check duplicate email error
function isDuplicateEmailError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === 11000
  );
}

// ================= REGISTER USER =================

export const registerUser = async (req: Request, res: Response) => {
  try {
    const fullName = readRequiredString(req.body?.fullName);
    const email =
      readRequiredString(req.body?.email)?.toLowerCase() ?? null;
    const password = req.body?.password;

    if (!fullName || !email || typeof password !== "string" || !password) {
      return res.status(400).json({
        success: false,
        message: "All fields are required",
      });
    }

    if (fullName.length > 80) {
      return res.status(400).json({
        success: false,
        message: "Full name must be 80 characters or fewer",
      });
    }

    if (!EMAIL_PATTERN.test(email) || email.length > 254) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address",
      });
    }

    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({
        success: false,
        message: "Password must contain between 8 and 128 characters",
      });
    }

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email already registered",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const newUser = await User.create({
      fullName,
      email,
      password: hashedPassword,
      authProvider: "local",
      role: "user",
    });

    return res.status(201).json({
      success: true,
      message: "User registered successfully",
      user: {
        id: newUser._id,
        fullName: newUser.fullName,
        email: newUser.email,
        role: newUser.role,
      },
    });
  } catch (error) {
    if (isDuplicateEmailError(error)) {
      return res.status(409).json({
        success: false,
        message: "Email already registered",
      });
    }

    if (error instanceof mongoose.Error.ValidationError) {
      return res.status(400).json({
        success: false,
        message: "Invalid registration details",
      });
    }

    console.error("Registration error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

// ================= EMAIL PASSWORD LOGIN =================

export const loginUser = async (req: Request, res: Response) => {
  try {
    const email =
      readRequiredString(req.body?.email)?.toLowerCase() ?? null;
    const password = req.body?.password;

    if (!email || typeof password !== "string" || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    const user = await User.findOne({ email }).select("+password");

    if (!user || !user.password) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const isPasswordValid = await bcrypt.compare(
      password,
      user.password
    );

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const token = signAuthToken({
      userId: user._id.toString(),
      role: user.role,
    });

    return res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "JWT_SECRET is not set") {
      console.error("Login error:", error);

      return res.status(500).json({
        success: false,
        message: "JWT configuration error",
      });
    }

    console.error("Login error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

// ================= GOOGLE LOGIN =================

export const googleLogin = async (req: Request, res: Response) => {
  try {
    const credential = readRequiredString(req.body?.credential);

    if (!credential) {
      return res.status(400).json({
        success: false,
        message: "Google credential is required",
      });
    }

    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();

    if (!clientId) {
      console.error("GOOGLE_CLIENT_ID is not configured");

      return res.status(500).json({
        success: false,
        message: "Google authentication configuration error",
      });
    }

    // Verify Google ID token
    let payload;

    try {
      const ticket = await getGoogleClient().verifyIdToken({
        idToken: credential,
        audience: clientId,
      });

      payload = ticket.getPayload();
    } catch (error) {
      console.error("Google ID token verification failed:", error);

      return res.status(401).json({
        success: false,
        message: "Invalid Google ID token",
      });
    }

    // Validate Google account
    if (
      !payload ||
      !payload.sub ||
      !payload.email ||
      payload.email_verified !== true
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid or unverified Google account",
      });
    }

    const googleId = payload.sub;
    const email = payload.email.toLowerCase();
    const fullName =
      payload.name?.trim() || email.split("@")[0];

    // Find existing user
    let user = await User.findOne({
      $or: [
        { googleId },
        { email },
      ],
    });

    if (user) {
      // Check Google account ownership
      if (user.googleId && user.googleId !== googleId) {
        return res.status(409).json({
          success: false,
          message: "This email is linked to another Google account",
        });
      }

      // Link Google account to existing user
      if (!user.googleId) {
        user.googleId = googleId;
        await user.save();
      }
    } else {
      // Create new Google user
      user = await User.create({
        fullName,
        email,
        googleId,
        authProvider: "google",
        role: "user",
      });
    }

    // Generate CoinPilot JWT
    const token = signAuthToken({
      userId: user._id.toString(),
      role: user.role,
    });

    return res.status(200).json({
      success: true,
      message: "Google login successful",
      token,
      user: {
        id: user._id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
      },
    });

  } catch (error) {
    if (isDuplicateEmailError(error)) {
      return res.status(409).json({
        success: false,
        message: "Account already exists. Please try again.",
      });
    }

    if (error instanceof Error && error.message === "JWT_SECRET is not set") {
      return res.status(500).json({
        success: false,
        message: "JWT configuration error",
      });
    }

    console.error("Google login error:", error);

    return res.status(500).json({
      success: false,
      message: "Google authentication failed",
    });
  }
};

const hashValue = (value: string): string => {
  return crypto.createHash("sha256").update(value).digest("hex");
};

const constantTimeHashEquals = (left: string, right: string): boolean => {
  const leftBuf = Buffer.from(left, "hex");
  const rightBuf = Buffer.from(right, "hex");
  if (leftBuf.length === 0 || leftBuf.length !== rightBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(leftBuf, rightBuf);
};

export const forgotPassword = async (req: Request, res: Response) => {
  try {
    const email =
      readRequiredString(req.body?.email)?.toLowerCase() ?? null;

    if (!email || !EMAIL_PATTERN.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address",
      });
    }

    const user = await User.findOne({ email }).select("+password");

    // Use a generic response to avoid revealing registered accounts.
    const response = {
      success: true,
      message: "If the account exists, an OTP will be sent to your email.",
    };

    const hasLocalPassword =
      Boolean(user) &&
      (user!.authProvider === "local" || Boolean(user!.password));

    if (!user || !hasLocalPassword) {
      return res.status(200).json(response);
    }

    const otp = crypto.randomInt(100000, 1000000).toString();

    user.resetOtpHash = hashValue(otp);
    user.resetOtpExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
    user.resetOtpAttempts = 0;

    user.resetOtpVerifiedAt = undefined;
    user.passwordResetTokenHash = undefined;
    user.passwordResetTokenExpiresAt = undefined;

    await user.save();

    try {
      await sendEmail({
        to: user.email,
        subject: "CoinPilot - Password Reset OTP",
        html: `
          <div style="font-family: Arial, sans-serif;">
            <h2>CoinPilot Password Reset</h2>
            <p>Your password reset OTP is:</p>
            <h1 style="letter-spacing: 8px;">${otp}</h1>
            <p>This OTP expires in 5 minutes.</p>
            <p>If you did not request this, please ignore this email.</p>
          </div>
        `,
      });
    } catch (emailError) {
      user.resetOtpHash = undefined;
      user.resetOtpExpiresAt = undefined;
      user.resetOtpAttempts = 0;
      await user.save();

      console.error("OTP email error:", emailError);

      return res.status(500).json({
        success: false,
        message: "Unable to send OTP. Please try again later.",
      });
    }

    return res.status(200).json(response);
  } catch (error) {
    console.error("Forgot password error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};


export const verifyResetOtp = async (req: Request, res: Response) => {
  try {
    const email =
      readRequiredString(req.body?.email)?.toLowerCase() ?? null;
    const otp = readRequiredString(req.body?.otp);

    if (!email || !otp || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({
        success: false,
        message: "Valid email and 6-digit OTP are required",
      });
    }

    const user = await User.findOne({ email }).select(
      "+resetOtpHash +resetOtpExpiresAt +resetOtpAttempts"
    );

    if (!user || !user.resetOtpHash || !user.resetOtpExpiresAt) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired OTP",
      });
    }

    if (user.resetOtpExpiresAt.getTime() < Date.now()) {
      user.resetOtpHash = undefined;
      user.resetOtpExpiresAt = undefined;
      user.resetOtpAttempts = 0;
      await user.save();

      return res.status(400).json({
        success: false,
        message: "OTP has expired. Please request a new one.",
      });
    }

    const attempts = user.resetOtpAttempts ?? 0;

    if (attempts >= 5) {
      await User.updateOne(
        { _id: user._id },
        {
          $unset: { resetOtpHash: 1, resetOtpExpiresAt: 1 },
          $set: { resetOtpAttempts: 0 },
        }
      );

      return res.status(429).json({
        success: false,
        message: "Too many incorrect attempts. Request a new OTP.",
      });
    }

    const incomingOtpHash = hashValue(otp);

    if (!constantTimeHashEquals(incomingOtpHash, user.resetOtpHash)) {
      const updatedUser = await User.findOneAndUpdate(
        {
          _id: user._id,
          resetOtpHash: user.resetOtpHash,
          resetOtpAttempts: { $lt: 5 },
        },
        { $inc: { resetOtpAttempts: 1 } },
        { new: true }
      ).select("+resetOtpAttempts");

      const nextAttempts = updatedUser?.resetOtpAttempts ?? 5;

      if (!updatedUser || nextAttempts >= 5) {
        await User.updateOne(
          { _id: user._id },
          {
            $unset: { resetOtpHash: 1, resetOtpExpiresAt: 1 },
            $set: { resetOtpAttempts: 0 },
          }
        );

        return res.status(429).json({
          success: false,
          message: "Too many incorrect attempts. Request a new OTP.",
        });
      }

      return res.status(400).json({
        success: false,
        message: `Incorrect OTP. ${5 - nextAttempts} attempt(s) remaining.`,
      });
    }

    // Clear OTP atomically and issue a short-lived reset token.
    const resetToken = crypto.randomBytes(32).toString("hex");
    const now = new Date();

    const verifiedUser = await User.findOneAndUpdate(
      {
        _id: user._id,
        resetOtpHash: user.resetOtpHash,
        resetOtpExpiresAt: { $gt: now },
        resetOtpAttempts: { $lt: 5 },
      },
      {
        $unset: {
          resetOtpHash: 1,
          resetOtpExpiresAt: 1,
        },
        $set: {
          resetOtpAttempts: 0,
          resetOtpVerifiedAt: now,
          passwordResetTokenHash: hashValue(resetToken),
          passwordResetTokenExpiresAt: new Date(
            now.getTime() + 10 * 60 * 1000
          ),
        },
      },
      { new: true }
    );

    if (!verifiedUser) {
      return res.status(429).json({
        success: false,
        message: "OTP is no longer valid. Please request a new OTP.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "OTP verified successfully",
      resetToken,
    });
  } catch (error) {
    console.error("OTP verification error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const resetPassword = async (req: Request, res: Response) => {
  try {
    const resetToken = readRequiredString(req.body?.resetToken);
    const newPassword = req.body?.newPassword;

    if (
      !resetToken ||
      typeof newPassword !== "string" ||
      newPassword.length < 8 ||
      newPassword.length > 128
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid reset token and password are required",
      });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 12);

    // Atomically consume the single-use reset token so concurrent requests cannot reuse it.
    const user = await User.findOneAndUpdate(
      {
        passwordResetTokenHash: hashValue(resetToken),
        passwordResetTokenExpiresAt: { $gt: new Date() },
        resetOtpVerifiedAt: { $exists: true },
      },
      {
        $set: { password: hashedPassword },
        $unset: {
          passwordResetTokenHash: 1,
          passwordResetTokenExpiresAt: 1,
          resetOtpVerifiedAt: 1,
        },
      },
      { new: true }
    );

    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired password reset token",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Password reset successfully. Please login.",
    });
  } catch (error) {
    console.error("Reset password error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};
