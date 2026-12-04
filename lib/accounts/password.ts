import bcrypt from "bcryptjs";

/** bcrypt cost: high enough to be expensive offline, low enough for a serverless request. */
const BCRYPT_COST = 10;
const MAX_PASSWORD_BYTES = 72; // bcrypt truncates past this, so reject instead of silently truncating.

export class ValidationError extends Error {
  field: string;
  constructor(field: string, message: string) {
    super(message);
    this.name = "ValidationError";
    this.field = field;
  }
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (!password || !hash) return false;
  try {
    return await bcrypt.compare(password, hash);
  } catch {
    return false;
  }
}

/** Constant-time-ish fallback so a missing user costs about as much as a wrong password. */
const DUMMY_HASH = bcrypt.hashSync("aomi-dummy-password", BCRYPT_COST);

export async function burnPasswordCheck(password: string): Promise<void> {
  await bcrypt.compare(password || "x", DUMMY_HASH).catch(() => undefined);
}

export function normalizeEmail(value: unknown): string {
  if (typeof value !== "string") throw new ValidationError("email", "Email wajib diisi.");
  const email = value.trim().toLowerCase();
  if (email.length < 5 || email.length > 254) throw new ValidationError("email", "Email tidak valid.");
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) throw new ValidationError("email", "Format email tidak valid.");
  return email;
}

export function normalizeUsername(value: unknown): string {
  if (typeof value !== "string") throw new ValidationError("username", "Username wajib diisi.");
  const username = value.trim();
  if (username.length < 3 || username.length > 24) throw new ValidationError("username", "Username 3 sampai 24 karakter.");
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(username)) throw new ValidationError("username", "Username hanya huruf, angka, titik, garis bawah, atau strip.");
  if (/[._-]{2,}/.test(username)) throw new ValidationError("username", "Username tidak boleh berisi tanda berulang.");
  return username;
}

export function validatePassword(value: unknown): string {
  if (typeof value !== "string") throw new ValidationError("password", "Password wajib diisi.");
  if (value.length < 8) throw new ValidationError("password", "Password minimal 8 karakter.");
  if (value.length > 128) throw new ValidationError("password", "Password maksimal 128 karakter.");
  if (Buffer.byteLength(value, "utf8") > MAX_PASSWORD_BYTES) throw new ValidationError("password", "Password terlalu panjang.");
  if (/^\s+$/.test(value)) throw new ValidationError("password", "Password tidak boleh hanya spasi.");
  return value;
}

/** 0-4 strength hint for the register form. */
export function passwordStrength(password: string): number {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) && /[^a-zA-Z0-9]/.test(password)) score += 1;
  return Math.min(score, 4);
}
