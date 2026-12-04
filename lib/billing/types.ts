import type { BillingPlanId } from "./plans";
export interface BillingEntitlement {
  order_id: string; plan_id: BillingPlanId; key_id: string;
  starts_at: string; expires_at: string | null; request_limit: number | null;
  managed_role: boolean;
}
export type OrderStatus = "creating" | "pending" | "paid" | "cancelled" | "expired" | "failed";
export interface BillingOrder {
  id: string; user_id: string; plan_id: BillingPlanId; plan_name: string;
  amount: number; days: number | null; request_limit: number | null;
  status: OrderStatus; created_at: string; updated_at: string;
  deposit_id?: string; fee?: number; total_payment?: number; qr_image?: string; expired_at?: string;
  next_check_at?: number; paid_at?: string; key_id?: string; key_cipher?: string;
  package_expires_at?: string | null;
  gateway_invoice?: Record<string, string | number>;
}
export interface PublicBillingOrder {
  id: string; plan_id: BillingPlanId; plan_name: string; amount: number;
  status: OrderStatus; created_at: string; fee: number; total_payment: number;
  qr_image: string | null; expired_at: string | null; next_check_at: number;
  deposit_reference?: string | null;
  paid_at: string | null; key_id: string | null; key: string | null;
  package_expires_at: string | null; request_limit: number | null;
}
