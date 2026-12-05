import crypto from "node:crypto";

/** Free keys are generated; Premium/admin custom keys are exact, case-sensitive secrets. */
export const KEY_PREFIX = "aomix_";
export const KEY_BODY_LENGTH = 16;
export const KEY_MIN_BODY = 1;
export const KEY_MAX_BODY = 128;
export const KEY_MAX_INPUT = KEY_MAX_BODY;

const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
/** 252 = 7 × 36, so `byte % 36` stays uniform instead of favouring the first letters. */
const UNBIASED_LIMIT = 252;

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

/** Custom input is the whole secret: no prefix insertion, lowercasing, or reserved words. */
export function customKeyBody(raw: string): CustomKeyCheck {
  const body = raw;
  if (body.length < KEY_MIN_BODY || body.length > KEY_MAX_BODY) {
    return { ok: false, message: "API key custom harus 1 sampai 128 karakter." };
  }
  if (!/^[\x21-\x7e]+$/.test(body)) {
    return { ok: false, message: "API key custom boleh huruf besar/kecil, angka, dan simbol tanpa spasi atau baris baru." };
  }
  return { ok: true, body };
}
