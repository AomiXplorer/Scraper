import "server-only";
import crypto from "node:crypto";
function key() {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret) throw new Error("Session secret is not configured");
  return crypto.createHash("sha256").update(`aomi-billing-key-v1:${secret}`).digest();
}
export function encryptKey(secret: string, owner: string): string {
  const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(owner));
  const encrypted = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map(part => part.toString("base64url")).join(".");
}
export function decryptKey(value: string, owner: string): string {
  const [iv, tag, encrypted] = value.split(".").map(part => Buffer.from(part, "base64url"));
  const decipher = crypto.createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAAD(Buffer.from(owner)); decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}
