import { getUserSessions } from "../services/session.service.js";
import { logoutSession } from "../services/auth.service.js";

export const listSessions = async (req, res, next) => {
  try {
    const sessions = await getUserSessions(req.auth.userId);
    return res.json({
      success: true,
      sessions: sessions.map((s) => ({
        id: s._id,
        deviceName: s.deviceName,
        ip: s.ip,
        userAgent: s.userAgent,
        isCurrent: s.isCurrent,
        lastUsedAt: s.lastUsedAt,
        createdAt: s.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
};

export const revokeSessionById = async (req, res, next) => {
  try {
    const { id } = req.params;
    await logoutSession(id, req.auth.userId);
    return res.json({
      success: true,
      message: "Session revoked",
    });
  } catch (err) {
    next(err);
  }
};

