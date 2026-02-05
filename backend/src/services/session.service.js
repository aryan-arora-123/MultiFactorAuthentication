import { Session } from "../models/Session.js";

export const getUserSessions = async (userId) => {
  const sessions = await Session.find({ user: userId, isRevoked: false })
    .sort({ updatedAt: -1 })
    .lean();
  return sessions;
};

