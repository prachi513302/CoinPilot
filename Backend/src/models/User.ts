
import mongoose, { Schema, Document } from "mongoose";

export interface IUser extends Document {
  fullName: string;
  email: string;
  password?: string;
  googleId?: string;
  authProvider: "local" | "google";
  role: "user" | "admin";

  // Forgot Password OTP fields
  resetOtpHash?: string;
  resetOtpExpiresAt?: Date;
  resetOtpAttempts: number;
  resetOtpVerifiedAt?: Date;

  // Password reset token fields
  passwordResetTokenHash?: string;
  passwordResetTokenExpiresAt?: Date;

  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      minlength: 8,
      select: false,
    },

    googleId: {
      type: String,
      unique: true,
      sparse: true,
    },

    authProvider: {
      type: String,
      enum: ["local", "google"],
      default: "local",
    },

    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
    },

    // Forgot Password OTP
    resetOtpHash: {
      type: String,
      select: false,
    },

    resetOtpExpiresAt: {
      type: Date,
      select: false,
    },

    resetOtpAttempts: {
      type: Number,
      default: 0,
      select: false,
    },

    resetOtpVerifiedAt: {
      type: Date,
      select: false,
    },

    // Password reset token
    passwordResetTokenHash: {
      type: String,
      select: false,
    },

    passwordResetTokenExpiresAt: {
      type: Date,
      select: false,
    },
  },
  {
    timestamps: true,
  }
);

const User = mongoose.model<IUser>("User", userSchema);

export default User;
