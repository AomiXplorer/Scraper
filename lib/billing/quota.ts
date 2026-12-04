import "server-only";
import { redis } from "@/lib/redis";
import type { QuotaSnapshot } from "@/lib/accounts/types";
import type { BillingEntitlement } from "./types";
import { usageKey } from "./store";
export function packageQuota(plan: BillingEntitlement, used: number): QuotaSnapshot {
  return { period: "package", limit: plan.request_limit, used, remaining: plan.request_limit === null ? null : Math.max(0, plan.request_limit - used), reset_at: plan.expires_at };
}
export async function peekPackage(plan: BillingEntitlement): Promise<QuotaSnapshot> {
  return packageQuota(plan, Number(await redis("GET", usageKey(plan.order_id))) || 0);
}
export async function consumePackage(plan: BillingEntitlement): Promise<{ allowed: boolean; quota: QuotaSnapshot }> {
  const result = await redis<[number, number]>("EVAL", `
local used=tonumber(redis.call('GET',KEYS[1]) or '0'); local cap=tonumber(ARGV[1])
if cap>0 and used>=cap then return {0,used} end
return {1,redis.call('INCR',KEYS[1])}
`, 1, usageKey(plan.order_id), String(plan.request_limit ?? 0));
  return { allowed: Number(result[0]) === 1, quota: packageQuota(plan, Number(result[1])) };
}
