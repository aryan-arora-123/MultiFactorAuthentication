import {
  startMfaSetup,
  verifyMfaSetup,
  disableMfa,
  verifyLoginMfa,
  getMfaStatus,
  requestMfaReset,
  confirmMfaReset,
} from "../services/mfa.service.js";
import { sendEmailVerification } from "../utils/email.js";

const REFRESH_COOKIE_NAME = "rt";

const setRefreshCookie = (res, token) => {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/auth/refresh-token",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
};

export const getStatus = async (req, res, next) => {
  try {
    const status = await getMfaStatus(req.auth.userId);
    return res.json({ success: true, ...status });
  } catch (err) {
    next(err);
  }
};

export const startSetup = async (req, res, next) => {
  try {
    const data = await startMfaSetup(req.user);
    return res.json({ success: true, ...data });
  } catch (err) {
    next(err);
  }
};

export const verifySetup = async (req, res, next) => {
  try {
    const { secretId, otp } = req.body;
    if (!secretId || !otp) {
      return res.status(400).json({
        success: false,
        message: "secretId and otp are required",
      });
    }

    const result = await verifyMfaSetup(req.auth.userId, secretId, otp);
    return res.json({
      success: true,
      backupCodes: result.backupCodes,
    });
  } catch (err) {
    next(err);
  }
};

export const disable = async (req, res, next) => {
  try {
    const { otp, backupCode } = req.body;
    await disableMfa(req.auth.userId, { otp, backupCode });
    return res.json({
      success: true,
      message: "MFA disabled",
    });
  } catch (err) {
    next(err);
  }
};

export const verifyLogin = async (req, res, next) => {
  try {
    const { mfaToken, otp } = req.body;
    if (!mfaToken || !otp) {
      return res.status(400).json({
        success: false,
        message: "mfaToken and otp are required",
      });
    }

    const result = await verifyLoginMfa(mfaToken, otp, req);

    setRefreshCookie(res, result.refreshToken);

    return res.json({
      success: true,
      accessToken: result.accessToken,
      user: {
        id: result.user._id,
        email: result.user.email,
        mfaEnabled: result.user.mfaEnabled,
      },
    });
  } catch (err) {
    next(err);
  }
};

export const requestReset = async (req, res, next) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res
        .status(400)
        .json({ success: false, message: "Email is required" });
    }

    const result = await requestMfaReset(email);

    if (result) {
      const resetUrl = `${process.env.CLIENT_URL || "http://localhost:5173"}/mfa-reset?token=${result.token}`;
      await sendEmailVerification(result.email, result.token, resetUrl);
    }

    return res.json({
      success: true,
      message: "If an account exists for this email, a reset link has been sent.",
    });
  } catch (err) {
    next(err);
  }
};

export const confirmReset = async (req, res, next) => {
  try {
    const { token } = req.body;
    if (!token) {
      return res
        .status(400)
        .json({ success: false, message: "Token is required" });
    }

    await confirmMfaReset(token);

    return res.json({
      success: true,
      message: "MFA has been reset. You can log in and set up MFA again.",
    });
  } catch (err) {
    next(err);
  }
};

