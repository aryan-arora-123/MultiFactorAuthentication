import speakeasy from "speakeasy";
import QRCode from "qrcode";
import crypto from "crypto";
import { MFASecret } from "../models/MFASecret.js";
import { User } from "../models/User.js";
import { Session } from "../models/Session.js";
import { LoginAttempt } from "../models/LoginAttempt.js";
import { signAccessToken, signRefreshToken, verifyMfaToken } from "../utils/jwt.js";
import { parseDeviceInfo } from "../utils/device.js";
import { generateBackupCodes, verifyAndConsumeBackupCode } from "../utils/backupCodes.js";

const HASH = (value) => crypto.createHash("sha256").update(value).digest("hex");

export const startMfaSetup = async (user) => {
  const secret = speakeasy.generateSecret({
    name: `MFA App (${user.email})`,
  });

  const mfaSecret = await MFASecret.create({
    user: user._id,
    label: "primary",
    secret: secret.base32,
    otpauthUrl: secret.otpauth_url,
    verified: false,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000), // 10 minutes
  });

  const qrCodeDataUrl = await QRCode.toDataURL(secret.otpauth_url);

  return {
    secretId: mfaSecret._id,
    qrCodeDataUrl,
    otpauthUrl: secret.otpauth_url,
    manualKey: secret.base32,
  };
};

export const verifyMfaSetup = async (userId, secretId, token) => {
  const user = await User.findById(userId);
  if (!user) {
    const err = new Error("User not found");
    err.status = 404;
    throw err;
  }

  const mfaSecret = await MFASecret.findOne({
    _id: secretId,
    user: userId,
    verified: false,
  });

  if (!mfaSecret || (mfaSecret.expiresAt && mfaSecret.expiresAt < new Date())) {
    const err = new Error("MFA setup expired or not found");
    err.status = 400;
    throw err;
  }

  const verified = speakeasy.totp.verify({
    secret: mfaSecret.secret,
    encoding: "base32",
    token,
    window: 1,
    step: 30,
  });

  if (!verified) {
    const err = new Error("Invalid OTP");
    err.status = 400;
    throw err;
  }

  mfaSecret.verified = true;
  mfaSecret.verifiedAt = new Date();
  mfaSecret.expiresAt = undefined;
  await mfaSecret.save();

  const { plainCodes, hashedCodes } = generateBackupCodes(10);
  user.mfaEnabled = true;
  user.currentMfaSecretId = mfaSecret._id;
  user.backupCodes = hashedCodes;
  await user.save();

  return {
    backupCodes: plainCodes,
  };
};

export const disableMfa = async (userId, { otp, backupCode }) => {
  const user = await User.findById(userId).populate("currentMfaSecretId");
  if (!user || !user.mfaEnabled || !user.currentMfaSecretId) {
    const err = new Error("MFA is not enabled");
    err.status = 400;
    throw err;
  }

  let verified = false;

  if (otp) {
    verified = speakeasy.totp.verify({
      secret: user.currentMfaSecretId.secret,
      encoding: "base32",
      token: otp,
      window: 1,
      step: 30,
    });
  }

  if (!verified && backupCode) {
    verified = verifyAndConsumeBackupCode(user, backupCode);
  }

  if (!verified) {
    const err = new Error("Invalid OTP or backup code");
    err.status = 400;
    throw err;
  }

  user.mfaEnabled = false;
  user.currentMfaSecretId = null;
  user.backupCodes = [];
  await user.save();

  if (user.currentMfaSecretId) {
    await MFASecret.updateOne(
      { _id: user.currentMfaSecretId },
      { $set: { disabledAt: new Date() } }
    );
  }
};

export const verifyLoginMfa = async (mfaToken, otp, req) => {
  const payload = verifyMfaToken(mfaToken);
  const userId = payload.sub;
  const user = await User.findById(userId).populate("currentMfaSecretId");
  if (!user || !user.mfaEnabled || !user.currentMfaSecretId) {
    const err = new Error("MFA is not enabled");
    err.status = 400;
    throw err;
  }

  const valid = speakeasy.totp.verify({
    secret: user.currentMfaSecretId.secret,
    encoding: "base32",
    token: otp,
    window: 1,
    step: 30,
  });

  const deviceInfo = parseDeviceInfo(req);

  if (!valid) {
    await LoginAttempt.create({
      user: user._id,
      email: user.email,
      success: false,
      reason: "MFA_FAILED",
      ip: deviceInfo.ip,
      userAgent: deviceInfo.userAgent,
    });
    const err = new Error("Invalid OTP");
    err.status = 400;
    throw err;
  }

  // Successful MFA login: create a session and tokens
  const session = await Session.create({
    user: user._id,
    refreshTokenHash: "",
    userAgent: deviceInfo.userAgent,
    ip: deviceInfo.ip,
    deviceName: deviceInfo.deviceName,
    isCurrent: true,
    isRevoked: false,
  });

  const refreshToken = signRefreshToken(
    user._id.toString(),
    session._id.toString()
  );
  session.refreshTokenHash = HASH(refreshToken);
  await session.save();

  const accessToken = signAccessToken(
    user._id.toString(),
    session._id.toString(),
    true
  );

  await LoginAttempt.create({
    user: user._id,
    email: user.email,
    success: true,
    reason: "SUCCESS",
    ip: deviceInfo.ip,
    userAgent: deviceInfo.userAgent,
    isNewDevice: payload.isNewDevice,
  });

  return { user, accessToken, refreshToken, session };
};

export const getMfaStatus = async (userId) => {
  const user = await User.findById(userId);
  if (!user) {
    const err = new Error("User not found");
    err.status = 404;
    throw err;
  }
  return {
    enabled: user.mfaEnabled,
    hasBackupCodes: !!user.backupCodes?.length,
  };
};

export const requestMfaReset = async (email) => {
  const user = await User.findOne({ email });
  if (!user) {
    // Do not reveal existence
    return;
  }
  if (!user.isEmailVerified) {
    return;
  }

  const token = crypto.randomBytes(32).toString("hex");
  user.mfaResetToken = token;
  user.mfaResetExpires = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes
  await user.save();

  // Reuse email verification utility; you'd likely create a specific template.
  // For brevity, send a generic verification-style email.
  // Frontend will handle route /mfa-reset?token=...
  // We don't import here to avoid circular deps; in a larger app you'd factor this differently.
  return { token, email: user.email };
};

export const confirmMfaReset = async (token) => {
  const user = await User.findOne({
    mfaResetToken: token,
    mfaResetExpires: { $gt: new Date() },
  });
  if (!user) {
    const err = new Error("Invalid or expired reset token");
    err.status = 400;
    throw err;
  }

  user.mfaEnabled = false;
  user.currentMfaSecretId = null;
  user.backupCodes = [];
  user.mfaResetToken = undefined;
  user.mfaResetExpires = undefined;
  await user.save();

  return user;
};

