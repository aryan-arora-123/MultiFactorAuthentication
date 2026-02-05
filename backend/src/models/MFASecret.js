import mongoose from "mongoose";

const mfaSecretSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    label: {
      type: String,
    },
    secret: {
      type: String, // base32
      required: true,
    },
    otpauthUrl: {
      type: String,
    },
    verified: {
      type: Boolean,
      default: false,
      index: true,
    },
    verifiedAt: {
      type: Date,
    },
    disabledAt: {
      type: Date,
    },
    expiresAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

export const MFASecret = mongoose.model("MFASecret", mfaSecretSchema);

