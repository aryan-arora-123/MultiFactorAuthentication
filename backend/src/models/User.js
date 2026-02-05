import mongoose from "mongoose";

const backupCodeSchema = new mongoose.Schema(
  {
    codeHash: { type: String, required: true },
    used: { type: Boolean, default: false },
    usedAt: { type: Date },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      index: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    emailVerificationToken: {
      type: String,
    },
    emailVerificationExpires: {
      type: Date,
    },
    mfaEnabled: {
      type: Boolean,
      default: false,
    },
    currentMfaSecretId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MFASecret",
    },
    mfaResetToken: {
      type: String,
    },
    mfaResetExpires: {
      type: Date,
    },
    backupCodes: [backupCodeSchema],
    failedLoginAttempts: {
      type: Number,
      default: 0,
    },
    lockUntil: {
      type: Date,
    },
    lastLoginAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.virtual("isLocked").get(function () {
  return !!(this.lockUntil && this.lockUntil > new Date());
});

export const User = mongoose.model("User", userSchema);

