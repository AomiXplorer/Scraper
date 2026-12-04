import type { BillingEntitlement } from "./types";
export function activeEntitlement(value: BillingEntitlement | undefined, now = Date.now()): value is BillingEntitlement {
  return Boolean(value && typeof value.order_id === "string" && Number.isFinite(Date.parse(value.starts_at)) && Date.parse(value.starts_at) <= now && (value.expires_at === null || (Number.isFinite(Date.parse(value.expires_at)) && Date.parse(value.expires_at) > now)));
}
