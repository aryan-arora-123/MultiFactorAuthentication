import mongoose from "mongoose";

const loginAttemptSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      index: true,
    },
    email: {
      type: String,
      index: true,
    },
    success: {
      type: Boolean,
      required: true,
    },
    reason: {
      type: String,
      enum: [
        "INVALID_CREDENTIALS",
        "ACCOUNT_LOCKED",
        "MFA_REQUIRED",
        "MFA_FAILED",
        "SUCCESS",
      ],
    },
    ip: {
      type: String,
    },
    userAgent: {
      type: String,
    },
    isNewDevice: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

export const LoginAttempt = mongoose.model("LoginAttempt", loginAttemptSchema);

