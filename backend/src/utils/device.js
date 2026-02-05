import useragent from "useragent";
import crypto from "crypto";

export const parseDeviceInfo = (req) => {
  const uaString = req.get("user-agent") || "";
  const agent = useragent.parse(uaString);

  const deviceName = `${agent.family} ${agent.major || ""}`.trim();
  const ip =
    req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
    req.socket.remoteAddress ||
    "";

  const fingerprint = crypto
    .createHash("sha256")
    .update(`${uaString}|${ip}`)
    .digest("hex");

  return {
    userAgent: uaString,
    deviceName,
    ip,
    fingerprint,
  };
};

