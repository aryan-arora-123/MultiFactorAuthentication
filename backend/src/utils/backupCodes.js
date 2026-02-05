import crypto from "crypto";

const hashCode = (code) =>
  crypto.createHash("sha256").update(code).digest("hex");

export const generateBackupCodes = (count = 10) => {
  const plainCodes = [];
  const hashedCodes = [];

  for (let i = 0; i < count; i++) {
    const code = crypto.randomBytes(4).toString("hex").toUpperCase(); // 8 hex chars
    plainCodes.push(code);
    hashedCodes.push({
      codeHash: hashCode(code),
      used: false,
    });
  }

  return { plainCodes, hashedCodes };
};

export const verifyAndConsumeBackupCode = (user, code) => {
  const codeHash = hashCode(code);
  const backup = user.backupCodes.find(
    (c) => c.codeHash === codeHash && !c.used
  );
  if (!backup) {
    return false;
  }
  backup.used = true;
  backup.usedAt = new Date();
  return true;
};

