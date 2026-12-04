import crypto from "node:crypto";

/**
 * One key format for the whole platform: `aomix_` followed by a lowercase
 * base36 body.
 *
 * Generated keys stay short (22 characters) while keeping ~82 bits of entropy,
 * so they are still far outside guessing range. Custom bodies are chosen by
 * Premium and admin accounts; they only have to be well formed and unique, and
 * the prefix is always enforced so every key looks like an Aomi key.
 */
export const KEY_PREFIX = "aomix_";
/** Body length for generated keys: 36^16 ≈ 2^82.8. */
export const KEY_BODY_LENGTH = 16;
export const KEY_MIN_BODY = 8;
export const KEY_MAX_BODY = 40;
/** Longest accepted raw custom input, prefix included. */
export const KEY_MAX_INPUT = KEY_PREFIX.length + KEY_MAX_BODY;

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
/** 252 = 7 × 36, so `byte % 36` stays uniform instead of favouring the first letters. */
const UNBIASED_LIMIT = 252;

/** Lowercase alphanumeric body, no leading or trailing separator. */
const BODY_PATTERN = /^[a-z0-9](?:[a-z0-9_-]*[a-z0-9])?$/;

/** Words that must not become a key body: they read like a platform-issued identity. */
const RESERVED_BODIES = new Set([
  "admin",
  "administrator",
  "owner",
  "root",
  "system",
  "support",
  "official",
  "staff",
  "moderator",
  "api",
  "apikey",
  "secret",
  "password",
  "null",
  "undefined",
]);

export function randomKeyBody(length = KEY_BODY_LENGTH): string {
  let body = "";
  while (body.length < length) {
    for (const byte of crypto.randomBytes(length)) {
      if (byte >= UNBIASED_LIMIT) continue;
      body += ALPHABET[byte % ALPHABET.length];
      if (body.length === length) break;
    }
  }
  return body;
}

export function formatKeySecret(body: string): string {
  return `${KEY_PREFIX}${body}`;
}

export type CustomKeyCheck = { ok: true; body: string } | { ok: false; message: string };

/**
 * Validates a user-supplied custom key and returns the canonical body.
 * The prefix is optional in the input and always normalized, so `aomix_botku`,
 * `botku` and a legacy `aomi_sk_botku` all end up as `aomix_botku`.
 */
export function customKeyBody(raw: string): CustomKeyCheck {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.length > KEY_MAX_INPUT) {
    return { ok: false, message: `Key custom maksimal ${KEY_MAX_BODY} karakter setelah awalan ${KEY_PREFIX}.` };
  }
  const body = trimmed.replace(/^aomix_/, "").replace(/^aomi_sk_/, "");
  if (body.length < KEY_MIN_BODY || body.length > KEY_MAX_BODY) {
    return { ok: false, message: `Key custom harus ${KEY_MIN_BODY} sampai ${KEY_MAX_BODY} karakter setelah awalan ${KEY_PREFIX}.` };
  }
  if (!BODY_PATTERN.test(body)) {
    return { ok: false, message: "Key custom hanya boleh huruf kecil, angka, tanda hubung, atau garis bawah, dan tidak boleh diawali atau diakhiri tanda hubung." };
  }
  if (RESERVED_BODIES.has(body)) {
    return { ok: false, message: `Kata "${body}" tidak bisa dipakai untuk key custom.` };
  }
  return { ok: true, body };
}
