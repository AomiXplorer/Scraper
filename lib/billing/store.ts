import "server-only";
import { redis } from "@/lib/redis";
import type { UserRow } from "@/lib/accounts/types";
import type { BillingOrder } from "./types";
export const orderKey = (id: string) => `scr:billing:order:${id}`;
export const userKey = (id: string) => `scr:user:${id}`;
export const usageKey = (id: string) => `scr:billing:usage:${id}`;
export function parse<T>(value: unknown): T | null { try { return typeof value === "string" ? JSON.parse(value) as T : null; } catch { return null; } }
export async function orderById(id: string) { return parse<BillingOrder>(await redis("GET", orderKey(id))); }
export async function billingUser(id: string) { return parse<UserRow>(await redis("GET", userKey(id))); }

// All reads, comparisons and writes occur in one Redis script. A successful gateway check
// cannot issue twice, overwrite a newer order or create a key without an entitlement.
export const SETTLE_ORDER = `
local raw = redis.call('GET', KEYS[1]); if not raw then return -1 end
local o = cjson.decode(raw)
if o.status == 'paid' then return 0 end
if o.status ~= 'pending' or o.user_id ~= ARGV[1] or o.deposit_id ~= ARGV[2] or o.amount ~= tonumber(ARGV[3]) then return -2 end
if redis.call('GET', KEYS[8]) ~= o.id then return -2 end
local uraw = redis.call('GET', KEYS[2]); if not uraw then return -3 end
local u = cjson.decode(uraw); if u.status ~= 'active' then return -4 end
if u.billing_pending_order_id ~= o.id then return -2 end
for _,i in ipairs({5,6}) do local t=redis.call('TYPE',KEYS[i]).ok; if t~='none' and t~='set' then return -5 end end
local entitlement = cjson.decode(ARGV[5])
entitlement.managed_role = u.role ~= 'admin' and (u.role ~= 'premium' or (type(u.billing)=='table' and u.billing.managed_role == true)) or false
if u.role ~= 'admin' then u.role = 'premium' end
u.billing = entitlement; u.billing_pending_order_id = nil; u.updated_at = ARGV[4]
o.status='paid'; o.paid_at=ARGV[4]; o.updated_at=ARGV[4]; o.key_id=ARGV[6]; o.key_cipher=ARGV[7]; o.package_expires_at=entitlement.expires_at; o.qr_image=nil
redis.call('SET',KEYS[3],ARGV[8]); redis.call('SET',KEYS[4],ARGV[6]); redis.call('SADD',KEYS[5],ARGV[6]); redis.call('SADD',KEYS[6],ARGV[6])
redis.call('SET',KEYS[2],cjson.encode(u)); redis.call('SET',KEYS[1],cjson.encode(o)); redis.call('SET',KEYS[7],'0','NX')
return 1
`;
export const FINISH_ORDER = `
local raw=redis.call('GET',KEYS[1]); if not raw then return 0 end
local o=cjson.decode(raw); if o.status~='pending' and o.status~='creating' then return 0 end
if o.user_id~=ARGV[1] then return 0 end
o.status=ARGV[2]; o.updated_at=ARGV[3]; o.qr_image=nil
local uraw=redis.call('GET',KEYS[2]); if uraw then local u=cjson.decode(uraw); if u.billing_pending_order_id==o.id then u.billing_pending_order_id=nil; redis.call('SET',KEYS[2],cjson.encode(u)) end end
redis.call('SET',KEYS[1],cjson.encode(o)); return 1
`;
export async function finishOrder(order: BillingOrder, status: "cancelled" | "expired" | "failed") {
  await redis("EVAL", FINISH_ORDER, 2, orderKey(order.id), userKey(order.user_id), order.user_id, status, new Date().toISOString());
}
export const RELEASE_LOCK = `if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0`;
