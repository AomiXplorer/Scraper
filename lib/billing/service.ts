import "server-only";
import crypto from "node:crypto";
import { redis, redisEnabled } from "@/lib/redis";
import { RequestError } from "@/lib/accounts/guard";
import { DEFAULT_KEY_RATE_LIMIT, type UserRow } from "@/lib/accounts/types";
import { billingPlan } from "./plans";
import { activeEntitlement } from "./entitlement";
import { billingConfigured, gatewayRequest } from "./gateway";
import { normalizeInvoice, invoiceSnapshot, invoiceQr, invoiceExpiry, invoiceStatus } from "./invoice";
import { encryptKey, decryptKey } from "./crypto";
import { billingUser, orderById, orderKey, userKey, usageKey, parse, finishOrder, RELEASE_LOCK, SETTLE_ORDER } from "./store";
import { generateKeySecret } from "@/lib/accounts/store";
import type { BillingEntitlement, BillingOrder, PublicBillingOrder } from "./types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHECK_INTERVAL = 35000;
const hash = (value: string) => crypto.createHash("sha256").update(value).digest("hex");
function available() { if (!redisEnabled || !billingConfigured()) throw new RequestError(503, "PAYMENT_UNAVAILABLE", "Pembayaran sedang tidak tersedia. Coba lagi nanti."); }
export async function ownedOrder(userId: string, id: string): Promise<BillingOrder> {
  if (!UUID.test(id)) throw new RequestError(404, "ORDER_NOT_FOUND", "Invoice tidak ditemukan.");
  const order = await orderById(id);
  if (!order || order.user_id !== userId) throw new RequestError(404, "ORDER_NOT_FOUND", "Invoice tidak ditemukan.");
  return order;
}

export async function publicOrder(order: BillingOrder): Promise<PublicBillingOrder> {
  let secret: string | null = null;
  if (order.status === "paid" && order.key_cipher && order.key_id) {
    const record = parse<{ key_hash: string; active: boolean; expires_at: string | null }>(await redis("GET", `scr:key:${order.key_id}`));
    try {
      const value = decryptKey(order.key_cipher, `${order.user_id}:${order.id}`);
      if (record?.active && (!record.expires_at || Date.parse(record.expires_at) > Date.now()) && record.key_hash === hash(value)) secret = value;
    } catch { /* A rotated session encryption secret must not prevent account access. */ }
  }
  return {
    id: order.id, plan_id: order.plan_id, plan_name: order.plan_name, amount: order.amount, status: order.status,
    created_at: order.created_at, fee: order.fee ?? 0, total_payment: order.total_payment ?? order.amount,
    qr_image: order.status === "pending" ? invoiceQr(order.qr_image ?? order.gateway_invoice?.qr_image) ?? null : null,
    deposit_reference: order.deposit_id ?? null,
    expired_at: invoiceExpiry(order.expired_at ?? order.gateway_invoice?.expired_at) ?? null, next_check_at: order.next_check_at ?? 0,
    paid_at: order.paid_at ?? null, key_id: order.key_id ?? null, key: secret,
    package_expires_at: order.package_expires_at ?? null, request_limit: order.request_limit,
  };
}

export async function latestOrder(userId: string): Promise<BillingOrder | null> {
  const user = await billingUser(userId);
  const id = user?.billing_pending_order_id || user?.billing?.order_id;
  return id ? ownedOrder(userId, id).catch(() => null) : null;
}

export async function createOrder(userId: string, planId: unknown): Promise<BillingOrder> {
  available();
  const plan = billingPlan(planId);
  if (!plan) throw new RequestError(400, "INVALID_PLAN", "Paket tidak dikenal.");
  const lockKey = `scr:billing:create-lock:${userId}`, token = crypto.randomUUID();
  if (await redis("SET", lockKey, token, "NX", "EX", 30) !== "OK") throw new RequestError(409, "CHECKOUT_BUSY", "Invoice sedang disiapkan. Tunggu sebentar lalu coba lagi.");
  try {
    const user = await billingUser(userId);
    if (!user || user.status !== "active") throw new RequestError(403, "ACCOUNT_DISABLED", "Akun tidak aktif.");
    if (user.billing_pending_order_id) {
      const existing = await ownedOrder(userId, user.billing_pending_order_id);
      if (existing.status === "creating" && Date.now() - Date.parse(existing.created_at) > 120000) await finishOrder(existing, "failed");
      else if (existing.status === "creating" || existing.status === "pending") return existing;
    }
    if (activeEntitlement(user.billing)) {
      const used = Number(await redis("GET", usageKey(user.billing.order_id))) || 0;
      if (user.billing.request_limit === null || used < user.billing.request_limit) throw new RequestError(409, "PACKAGE_ACTIVE", "Paketmu masih aktif. Paket baru dapat dibeli setelah kuota habis atau masa aktif berakhir.");
    }
    const now = new Date().toISOString();
    const order: BillingOrder = { id: crypto.randomUUID(), user_id: userId, plan_id: plan.id, plan_name: plan.name, amount: plan.amount, days: plan.days, request_limit: plan.request_limit, status: "creating", created_at: now, updated_at: now };
    const reserved = await redis("EVAL", `
local raw=redis.call('GET',KEYS[1]); if not raw then return 0 end
local u=cjson.decode(raw); if u.status~='active' or u.billing_pending_order_id then return 0 end
u.billing_pending_order_id=ARGV[1]; redis.call('SET',KEYS[1],cjson.encode(u)); redis.call('SET',KEYS[2],ARGV[2]); return 1
`, 2, userKey(userId), orderKey(order.id), order.id, JSON.stringify(order));
    if (Number(reserved) !== 1) throw new RequestError(409, "CHECKOUT_BUSY", "Akun berubah. Muat ulang halaman untuk melanjutkan.");
    try {
      const body = await gatewayRequest("create", { amount: plan.amount });
      // Persist the source evidence before any display-format validation. A real
      // pending deposit must not be orphaned just because a timestamp/QR format changes.
      const snapshot = invoiceSnapshot(body.deposit);
      await redis("EVAL", `
local raw=redis.call('GET',KEYS[1]); if not raw then return 0 end
local o=cjson.decode(raw); if o.status~='creating' then return 0 end
o.gateway_invoice=cjson.decode(ARGV[1]); redis.call('SET',KEYS[1],cjson.encode(o)); return 1
`, 1, orderKey(order.id), JSON.stringify(snapshot));
      const deposit = normalizeInvoice(snapshot, plan.amount);
      const pending: BillingOrder = { ...order, gateway_invoice: snapshot, status: "pending", deposit_id: deposit.id, fee: deposit.fee, total_payment: deposit.total_payment, qr_image: deposit.qr_image, expired_at: deposit.expired_at, next_check_at: Date.now() + CHECK_INTERVAL };
      const attached = await redis("EVAL", `
local raw=redis.call('GET',KEYS[1]); if not raw then return 0 end
local o=cjson.decode(raw); if o.status~='creating' then return 0 end
if redis.call('EXISTS',KEYS[2])==1 then return 0 end
redis.call('SET',KEYS[2],ARGV[1]); redis.call('SET',KEYS[1],ARGV[2]); return 1
`, 2, orderKey(order.id), `scr:billing:deposit:${deposit.id}`, order.id, JSON.stringify(pending));
      if (Number(attached) !== 1) throw new RequestError(502, "GATEWAY_INVALID_RESPONSE", "Invoice ini tidak dapat digunakan. Hubungi admin.");
      return pending;
    } catch (error) {
      if (error instanceof RequestError && error.code === "GATEWAY_INVALID_RESPONSE") console.warn("billing.invoice_validation", { order_id: order.id, fields: error.details?.invalid_fields ?? [] });
      await finishOrder(order, "failed"); throw error;
    }
  } finally { await redis("EVAL", RELEASE_LOCK, 1, lockKey, token); }
}

async function settleVerifiedOrder(order: BillingOrder): Promise<void> {
  const now = new Date().toISOString();
  const expires = order.days === null ? null : new Date(Date.now() + order.days * 86400000).toISOString();
  const secret = generateKeySecret().secret, keyId = crypto.randomUUID(), keyHash = hash(secret);
  const entitlement: BillingEntitlement = { order_id: order.id, plan_id: order.plan_id, key_id: keyId, starts_at: now, expires_at: expires, request_limit: order.request_limit, managed_role: true };
  const record = { id: keyId, user_id: order.user_id, name: `${order.plan_name} · pembayaran`, key_hash: keyHash, prefix: secret.slice(0, 12), type: "premium", status: "active", active: true, expires_at: expires, rate_limit: DEFAULT_KEY_RATE_LIMIT, created_at: now, updated_at: now, last_used_at: null, created_by: `payment:${order.id}` };
  const result = Number(await redis("EVAL", SETTLE_ORDER, 8,
    orderKey(order.id), userKey(order.user_id), `scr:key:${keyId}`, `scr:key:hash:${keyHash}`, "scr:keys", `scr:keys:user:${order.user_id}`, usageKey(order.id), `scr:billing:deposit:${order.deposit_id}`,
    order.user_id, order.deposit_id!, String(order.amount), now, JSON.stringify(entitlement), keyId, encryptKey(secret, `${order.user_id}:${order.id}`), JSON.stringify(record)));
  if (result < 0) throw new RequestError(409, "ACTIVATION_PENDING", "Pembayaran perlu dicocokkan lagi dengan akun. Coba lagi atau hubungi admin dengan nomor invoice.");
}

/** Status is only trusted from the authenticated gateway request for our stored deposit ID. */
export async function checkOrder(userId: string, id: string): Promise<BillingOrder> {
  available();
  let order = await ownedOrder(userId, id);
  if (order.status === "creating" && Date.now() - Date.parse(order.created_at) > 120000) {
    await finishOrder(order, "failed");
    return ownedOrder(userId, id);
  }
  if (order.status !== "pending" || (order.next_check_at ?? 0) > Date.now()) return order;
  const lockKey = `scr:billing:status-lock:${id}`, token = crypto.randomUUID();
  if (await redis("SET", lockKey, token, "NX", "EX", 25) !== "OK") return order;
  try {
    order = await ownedOrder(userId, id);
    if (order.status !== "pending" || (order.next_check_at ?? 0) > Date.now()) return order;
    // Cache even failures for 35 seconds, across browsers, sessions and API requests.
    order.next_check_at = Date.now() + CHECK_INTERVAL;
    await redis("SET", orderKey(id), JSON.stringify(order));
    const status = invoiceStatus((await gatewayRequest("status", { deposit_id: order.deposit_id! })).status);
    if (status === "paid") await settleVerifiedOrder(order);
    else if (status === "expired") await finishOrder(order, "expired");
    else if (status === "cancelled") await finishOrder(order, "cancelled");
    else if (status !== "pending") throw new RequestError(502, "GATEWAY_INVALID_RESPONSE", "Status gateway belum dikenali. Paket belum diaktifkan.");
    return await ownedOrder(userId, id);
  } finally { await redis("EVAL", RELEASE_LOCK, 1, lockKey, token); }
}

export async function cancelOrder(userId: string, id: string): Promise<BillingOrder> {
  available();
  const lockKey = `scr:billing:status-lock:${id}`, token = crypto.randomUUID();
  let order = await ownedOrder(userId, id);
  if (order.status !== "pending") return order;
  if (await redis("SET", lockKey, token, "NX", "EX", 25) !== "OK") throw new RequestError(409, "CHECKOUT_BUSY", "Status sedang diperiksa. Tunggu sebentar.");
  try {
    order = await ownedOrder(userId, id);
    if (order.status !== "pending") return order;
    try {
      await gatewayRequest("cancel", { deposit_id: order.deposit_id! });
      await finishOrder(order, "cancelled");
    } catch (error) {
      // The gateway refuses to cancel an invoice that is already final (paid, expired or cancelled
      // from its dashboard). Settle the local record from its real status so the account is not
      // left holding a pending order that blocks the next purchase. A paid invoice is never lost.
      const current = await gatewayRequest("status", { deposit_id: order.deposit_id! }).catch(() => null);
      const status = invoiceStatus(current?.status);
      if (status === "paid") await settleVerifiedOrder(order);
      else if (status === "expired") await finishOrder(order, "expired");
      else if (status === "cancelled") await finishOrder(order, "cancelled");
      else throw error;
    }
    return await ownedOrder(userId, id);
  } finally { await redis("EVAL", RELEASE_LOCK, 1, lockKey, token); }
}

/** Recovery after closing checkout: sessions and key-authenticated API calls also reconcile. */
export async function reconcileAccountBilling(user: UserRow): Promise<boolean> {
  if (!user.billing_pending_order_id || !billingConfigured()) return false;
  try { const order = await checkOrder(user.id, user.billing_pending_order_id); return ["paid", "cancelled", "expired", "failed"].includes(order.status); }
  catch { return false; }
}
