import { createHash, createHmac } from "node:crypto";
export function rateBucket(ip: string, period: string) {
  const secret = process.env.RATE_LIMIT_SECRET;
  if (!secret || secret.length < 32) throw new Error("RATE_LIMIT_SECRET must contain at least 32 characters");
  return createHmac("sha256", secret).update(ip).digest("hex") + ":" + period;
}
export function reportToken(idempotencyKey: string) {
  const secret = process.env.REPORT_TOKEN_SECRET;
  if (!secret || secret.length < 32) throw new Error("REPORT_TOKEN_SECRET must contain at least 32 characters");
  return createHmac("sha256", secret).update("safesos-report:" + idempotencyKey).digest("base64url");
}
export function tokenHash(token: string) { return createHash("sha256").update(token).digest("hex"); }
