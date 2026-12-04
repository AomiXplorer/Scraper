/** Public display data; checkout always looks up these prices again on the server. */
export const BILLING_PLANS = [
  { id: "starter", name: "Starter", amount: 5000, price: "Rp 5.000", request_limit: 5000, days: 30, limit: "5.000 request", period: "30 hari", unlimited: false, note: "Mulai dari satu integrasi kecil, lalu lihat ke mana idemu tumbuh." },
  { id: "reguler", name: "Reguler", amount: 10000, price: "Rp 10.000", request_limit: 10000, days: 30, limit: "10.000 request", period: "30 hari", unlimited: false, note: "Ruang dua kali lebih besar untuk request dan eksperimenmu." },
  { id: "bulanan", name: "Bulanan", amount: 15000, price: "Rp 15.000", request_limit: null, days: 30, limit: "Unlimited", period: "30 hari", unlimited: true, note: "Fokus membangun selama sebulan, tanpa menghitung kuota total." },
  { id: "lifetime", name: "Lifetime", amount: 30000, price: "Rp 30.000", request_limit: null, days: null, limit: "Unlimited", period: "Lifetime", unlimited: true, note: "Sekali bayar, tanpa tanggal kedaluwarsa atau perpanjangan." },
] as const;
export type BillingPlanId = typeof BILLING_PLANS[number]["id"];
export function billingPlan(id: unknown) { return BILLING_PLANS.find(plan => plan.id === id); }
