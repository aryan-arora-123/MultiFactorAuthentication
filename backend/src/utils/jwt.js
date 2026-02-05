import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export const signAccessToken = (userId, sessionId, mfaVerified = false) => {
  return jwt.sign(
    {
      sub: userId,
      sid: sessionId,
      mfaVerified,
    },
    env.jwt.accessSecret,
    { expiresIn: env.jwt.accessExpiresIn }
  );
};

export const signRefreshToken = (userId, sessionId) => {
  return jwt.sign(
    {
      sub: userId,
      sid: sessionId,
    },
    env.jwt.refreshSecret,
    { expiresIn: env.jwt.refreshExpiresIn }
  );
};

export const verifyAccessToken = (token) => {
  return jwt.verify(token, env.jwt.accessSecret);
};

export const verifyRefreshToken = (token) => {
  return jwt.verify(token, env.jwt.refreshSecret);
};

export const signMfaToken = (userId, isNewDevice = false) => {
  return jwt.sign(
    {
      sub: userId,
      stage: "MFA_PENDING",
      isNewDevice,
    },
    env.jwt.accessSecret,
    { expiresIn: "5m" }
  );
};

export const verifyMfaToken = (token) => {
  const payload = jwt.verify(token, env.jwt.accessSecret);
  if (payload.stage !== "MFA_PENDING") {
    const err = new Error("Invalid MFA token");
    err.status = 401;
    throw err;
  }
  return payload;
};


