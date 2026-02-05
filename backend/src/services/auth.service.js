import crypto from "crypto";
import { User } from "../models/User.js";
import { Session } from "../models/Session.js";
import { LoginAttempt } from "../models/LoginAttempt.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  signMfaToken,
} from "../utils/jwt.js";
import { sendEmailVerification } from "../utils/email.js";
import { parseDeviceInfo } from "../utils/device.js";

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_TIME_MS = 15 * 60 * 1000; // 15 minutes

const hashToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

export const registerUser = async (email, password, req) => {
  const existing = await User.findOne({ email });
  if (existing) {
    const err = new Error("Email already in use");
    err.status = 400;
    throw err;
  }

  const passwordHash = await hashPassword(password);

  const emailVerificationToken = crypto.randomBytes(32).toString("hex");
  const emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h

  const user = await User.create({
    email,
    passwordHash,
    emailVerificationToken,
    emailVerificationExpires,
  });

  await sendEmailVerification(email, emailVerificationToken);

  await LoginAttempt.create({
    user: user._id,
    email,
    success: true,
    reason: "SUCCESS",
    ip: req.ip,
    userAgent: req.get("user-agent"),
    isNewDevice: true,
  });

  return user;
};

export const verifyEmailToken = async (token) => {
  const user = await User.findOne({
    emailVerificationToken: token,
    emailVerificationExpires: { $gt: new Date() },
  });

  if (!user) {
    const err = new Error("Invalid or expired verification token");
    err.status = 400;
    throw err;
  }

  user.isEmailVerified = true;
  user.emailVerificationToken = undefined;
  user.emailVerificationExpires = undefined;
  await user.save();

  return user;
};

export const authenticateUser = async (email, password, req) => {
  const deviceInfo = parseDeviceInfo(req);

  const user = await User.findOne({ email });
  if (!user) {
    await LoginAttempt.create({
      email,
      success: false,
      reason: "INVALID_CREDENTIALS",
      ip: deviceInfo.ip,
      userAgent: deviceInfo.userAgent,
    });
    const err = new Error("Invalid credentials");
    err.status = 401;
    throw err;
  }

  if (user.isLocked) {
    await LoginAttempt.create({
      user: user._id,
      email,
      success: false,
      reason: "ACCOUNT_LOCKED",
      ip: deviceInfo.ip,
      userAgent: deviceInfo.userAgent,
    });
    const err = new Error("Account is locked. Try again later.");
    err.status = 423;
    throw err;
  }

  const passwordValid = await verifyPassword(password, user.passwordHash);
  if (!passwordValid) {
    user.failedLoginAttempts += 1;
    if (user.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
      user.lockUntil = new Date(Date.now() + LOCK_TIME_MS);
    }
    await user.save();

    await LoginAttempt.create({
      user: user._id,
      email,
      success: false,
      reason: "INVALID_CREDENTIALS",
      ip: deviceInfo.ip,
      userAgent: deviceInfo.userAgent,
    });

    const err = new Error("Invalid credentials");
    err.status = 401;
    throw err;
  }

  if (!user.isEmailVerified) {
    const err = new Error("Please verify your email before logging in");
    err.status = 403;
    throw err;
  }

  // Reset failed attempts on successful password auth
  user.failedLoginAttempts = 0;
  user.lockUntil = undefined;
  user.lastLoginAt = new Date();
  await user.save();

  // Detect new device by fingerprint
  const existingSession = await Session.findOne({
    user: user._id,
    isRevoked: false,
    ip: deviceInfo.ip,
    userAgent: deviceInfo.userAgent,
  });

  const isNewDevice = !existingSession;

  await LoginAttempt.create({
    user: user._id,
    email,
    success: true,
      reason: user.mfaEnabled ? "MFA_REQUIRED" : "SUCCESS",
    ip: deviceInfo.ip,
    userAgent: deviceInfo.userAgent,
    isNewDevice,
  });

  // If MFA is enabled, we will require OTP verification in a separate step.
  if (user.mfaEnabled) {
    return {
      user,
      mfaRequired: true,
      isNewDevice,
      mfaToken: signMfaToken(user._id.toString(), isNewDevice),
    };
  }

  // No MFA: create session and tokens immediately
  const session = await Session.create({
    user: user._id,
    refreshTokenHash: "", // will set after generating token
    userAgent: deviceInfo.userAgent,
    ip: deviceInfo.ip,
    deviceName: deviceInfo.deviceName,
    isCurrent: true,
    isRevoked: false,
  });

  const refreshToken = signRefreshToken(user._id.toString(), session._id.toString());
  session.refreshTokenHash = hashToken(refreshToken);
  await session.save();

  const accessToken = signAccessToken(user._id.toString(), session._id.toString(), true);

  return {
    user,
    accessToken,
    refreshToken,
    session,
    mfaRequired: false,
    isNewDevice,
  };
};

export const rotateRefreshToken = async (token, req) => {
  const payload = verifyRefreshToken(token);
  const session = await Session.findById(payload.sid);

  if (!session || session.isRevoked) {
    const err = new Error("Invalid session");
    err.status = 401;
    throw err;
  }

  const tokenHash = hashToken(token);
  if (tokenHash !== session.refreshTokenHash) {
    // Possible token reuse: revoke session
    session.isRevoked = true;
    session.isCurrent = false;
    await session.save();

    const err = new Error("Refresh token reuse detected");
    err.status = 401;
    throw err;
  }

  const user = await User.findById(session.user);
  if (!user) {
    const err = new Error("User not found");
    err.status = 401;
    throw err;
  }

  const deviceInfo = parseDeviceInfo(req);
  session.lastUsedAt = new Date();
  session.ip = deviceInfo.ip;
  session.userAgent = deviceInfo.userAgent;
  await session.save();

  const newRefreshToken = signRefreshToken(user._id.toString(), session._id.toString());
  session.refreshTokenHash = hashToken(newRefreshToken);
  await session.save();

  const accessToken = signAccessToken(
    user._id.toString(),
    session._id.toString(),
    user.mfaEnabled ? true : true
  );

  return { user, accessToken, refreshToken: newRefreshToken, session };
};

export const logoutSession = async (sessionId, userId) => {
  const session = await Session.findOne({ _id: sessionId, user: userId });
  if (!session) {
    return;
  }
  session.isRevoked = true;
  session.isCurrent = false;
  await session.save();
};

export const logoutAllSessions = async (userId) => {
  await Session.updateMany(
    { user: userId, isRevoked: false },
    { $set: { isRevoked: true, isCurrent: false } }
  );
};

