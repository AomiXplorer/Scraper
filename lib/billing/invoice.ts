import "server-only";
import { RequestError } from "@/lib/accounts/guard";

/** Accept JSON numbers or canonical database numeric strings, never formatted currency/booleans. */
export function invoiceInteger(value: unknown): number | undefined {
  if (typeof value === "string") {
    value = value.trim();
    if (!/^\d+(?:\.0{1,2})?$/.test(value as string)) return;
    value = Number(value);
  }
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

/** Felixpedia's deposit UI uses Unix milliseconds; its API example uses ISO strings. */
export function invoiceExpiry(value: unknown): string | undefined {
  let milliseconds: number | undefined;
  const numeric = invoiceInteger(value);
  if (numeric !== undefined) milliseconds = numeric < 100000000000 ? numeric * 1000 : numeric;
  else if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T.+(?:Z|[+-]\d{2}:\d{2})$/i.test(value.trim())) milliseconds = Date.parse(value);
  if (milliseconds === undefined || !Number.isFinite(milliseconds) || milliseconds <= 0 || milliseconds > 8640000000000000) return;
  return new Date(milliseconds).toISOString();
}

/** Felixpedia reports a closed deposit as "canceled" (one L); both spellings mean the same state. */
export function invoiceStatus(value: unknown): "pending" | "paid" | "expired" | "cancelled" | "unknown" {
  if (typeof value !== "string") return "unknown";
  const status = value.trim().toLowerCase();
  if (status === "pending") return "pending";
  if (status === "success" || status === "paid") return "paid";
  if (status === "expired") return "expired";
  if (status === "canceled" || status === "cancelled") return "cancelled";
  return "unknown";
}

export function invoiceQr(value: unknown, base = process.env.FELIXPEDIA_BASE_URL || "https://felixpedia.orderhostid.my.id"): string | undefined {
  if (typeof value !== "string" || value.length > 1500000) return;
  const text = value.trim();
  const data = text.match(/^data:image\/(png|jpeg|webp);base64,([\s\S]+)$/i);
  const encoded = (data ? data[2] : text).replace(/\s/g, "");
  if (/^[a-zA-Z0-9+/]+={0,2}$/.test(encoded) && encoded.length >= 16 && (data || /^(iVBORw0KGgo|\/9j\/|UklGR)/.test(encoded))) {
    const bytes = Buffer.from(encoded, "base64");
    const mime = bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ? "png"
      : bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 ? "jpeg"
      : bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP" ? "webp" : undefined;
    if (mime && (!data || data[1].toLowerCase() === mime)) return `data:image/${mime};base64,${bytes.toString("base64")}`;
    return;
  }
  if (text.length > 8000 || (!/^https:\/\//i.test(text) && !text.startsWith("/"))) return;
  try { const url = new URL(text, base); if (url.protocol === "https:" && !url.username && !url.password) return url.href; } catch { /* invalid URL */ }
}

/** Keep only invoice evidence from the trusted server response; no headers, credentials or extra fields. */
export function invoiceSnapshot(value: unknown): Record<string, string | number> {
  const snapshot: Record<string, string | number> = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return snapshot;
  for (const field of ["id", "amount", "fee", "total_payment", "qr_image", "status", "expired_at"]) {
    const item = (value as Record<string, unknown>)[field];
    if (typeof item === "number" || (typeof item === "string" && item.length <= (field === "qr_image" ? 1500000 : 200))) snapshot[field] = item;
  }
  return snapshot;
}

export function normalizeInvoice(value: unknown, expectedAmount: number) {
  const deposit = invoiceSnapshot(value);
  const id = typeof deposit.id === "string" ? deposit.id.trim() : "";
  const amount = invoiceInteger(deposit.amount);
  let fee = invoiceInteger(deposit.fee), total = invoiceInteger(deposit.total_payment);
  // One monetary field may be omitted by the service; derive it only from the other two.
  if (deposit.fee === undefined && total !== undefined && amount !== undefined && total >= amount) fee = total - amount;
  if (deposit.total_payment === undefined && fee !== undefined && amount !== undefined) total = amount + fee;
  const invalid: string[] = [];
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) invalid.push("id");
  if (amount !== expectedAmount) invalid.push("amount");
  if (fee === undefined) invalid.push("fee");
  if (total === undefined || !Number.isSafeInteger(total) || amount === undefined || fee === undefined || total !== amount + fee) invalid.push("total_payment");
  if (invoiceStatus(deposit.status) !== "pending") invalid.push("status");
  if (invalid.length) throw new RequestError(502, "GATEWAY_INVALID_RESPONSE", "Nominal atau identitas invoice gateway tidak sesuai. Paket belum diaktifkan.", { invalid_fields: invalid });
  return { id, fee: fee!, total_payment: total!, qr_image: invoiceQr(deposit.qr_image), expired_at: invoiceExpiry(deposit.expired_at) };
}
