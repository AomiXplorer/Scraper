import "server-only";
import { createGuardedFetch } from "@/lib/net/guard";
import { redisEnabled } from "@/lib/redis";
import { RequestError } from "@/lib/accounts/guard";

export function billingConfigured(): boolean {
  return Boolean(process.env.FELIXPEDIA_API_KEY?.trim() && process.env.ADMIN_SESSION_SECRET && redisEnabled);
}
export async function gatewayRequest(action: "create" | "status" | "cancel", payload: { amount: number } | { deposit_id: string }): Promise<Record<string, unknown>> {
  if (!process.env.FELIXPEDIA_API_KEY?.trim()) throw new RequestError(503, "PAYMENT_UNAVAILABLE", "Pembayaran belum tersedia. Coba lagi nanti.");
  const base = new URL(process.env.FELIXPEDIA_BASE_URL || "https://felixpedia.orderhostid.my.id");
  if (base.protocol !== "https:" || base.username || base.password || base.search || base.hash) throw new RequestError(503, "PAYMENT_UNAVAILABLE", "Konfigurasi pembayaran tidak valid.");
  try {
    const signal = AbortSignal.timeout(15000);
    const fetch = createGuardedFetch(signal, { timeoutMs: 15000, maxBytes: 2 * 1024 * 1024 });
    const response = await fetch(`${base.href.replace(/\/$/, "")}/api/deposit/${action}`, {
      method: "POST", redirect: "manual", cache: "no-store",
      headers: { "content-type": "application/json", "x-api-key": process.env.FELIXPEDIA_API_KEY.trim(), "user-agent": "Aomi-Billing/1.0", accept: "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new RequestError(response.status === 429 ? 429 : 502, "GATEWAY_UNAVAILABLE", response.status === 429 ? "Gateway membatasi pengecekan. Tunggu 35 detik." : "Gateway belum dapat memproses pembayaran. Coba lagi nanti.");
    const body = await response.json();
    if (!body || body.success !== true) throw new RequestError(502, "GATEWAY_REJECTED", "Gateway belum mengonfirmasi permintaan ini. Coba cek status lagi nanti.");
    return body;
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(502, "GATEWAY_UNAVAILABLE", "Gateway tidak dapat dihubungi. Status pembayaran belum berubah.");
  }
}
export function validQr(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 1500000) return false;
  if (/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(value)) return true;
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password; } catch { return false; }
}
