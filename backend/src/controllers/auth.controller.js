import { registerUser, verifyEmailToken, authenticateUser, rotateRefreshToken, logoutSession, logoutAllSessions } from "../services/auth.service.js";
import { env } from "../config/env.js";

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

const clearRefreshCookie = (res) => {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    path: "/api/auth/refresh-token",
  });
};

export const register = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res
        .status(400)
        .json({ success: false, message: "Email and password are required" });
    }

    await registerUser(email, password, req);

    return res.status(201).json({
      success: true,
      message: "Registration successful. Please check your email to verify your account.",
    });
  } catch (err) {
    next(err);
  }
};

export const verifyEmail = async (req, res, next) => {
  try {
    const { token } = req.body;
    if (!token) {
      return res
        .status(400)
        .json({ success: false, message: "Verification token is required" });
    }

    await verifyEmailToken(token);

    return res.json({
      success: true,
      message: "Email verified successfully. You can now log in.",
    });
  } catch (err) {
    next(err);
  }
};

export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res
        .status(400)
        .json({ success: false, message: "Email and password are required" });
    }

    const result = await authenticateUser(email, password, req);

    if (result.mfaRequired) {
      return res.json({
        success: true,
        mfaRequired: true,
        isNewDevice: result.isNewDevice,
        mfaToken: result.mfaToken,
      });
    }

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

export const refreshToken = async (req, res, next) => {
  try {
    const token =
      req.cookies?.[REFRESH_COOKIE_NAME] ||
      req.body?.refreshToken;

    if (!token) {
      return res
        .status(401)
        .json({ success: false, message: "Refresh token missing" });
    }

    const result = await rotateRefreshToken(token, req);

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
    clearRefreshCookie(res);
    next(err);
  }
};

export const logout = async (req, res, next) => {
  try {
    const sessionId = req.auth?.sessionId;
    const userId = req.auth?.userId;
    if (!sessionId || !userId) {
      return res
        .status(400)
        .json({ success: false, message: "Session not found" });
    }

    await logoutSession(sessionId, userId);
    clearRefreshCookie(res);

    return res.json({ success: true, message: "Logged out from current device" });
  } catch (err) {
    next(err);
  }
};

export const logoutAll = async (req, res, next) => {
  try {
    const userId = req.auth?.userId;
    await logoutAllSessions(userId);
    clearRefreshCookie(res);
    return res.json({
      success: true,
      message: "Logged out from all devices",
    });
  } catch (err) {
    next(err);
  }
};

export const me = async (req, res, next) => {
  try {
    const user = req.user;
    return res.json({
      success: true,
      user: {
        id: user._id,
        email: user.email,
        mfaEnabled: user.mfaEnabled,
        isEmailVerified: user.isEmailVerified,
      },
    });
  } catch (err) {
    next(err);
  }
};

