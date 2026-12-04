"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { BILLING_PLANS as PLANS } from "@/lib/billing/plans";
import type { PublicBillingOrder } from "@/lib/billing/types";
import { PaymentCheckout } from "./payment-checkout";

function Arrow() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>;
}

export function PlanPicker({ signedIn, configured }: { signedIn: boolean; configured: boolean }) {
  const [selected, setSelected] = useState<string>("bulanan");
  const [order, setOrder] = useState<PublicBillingOrder | null>(null);
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const plan = PLANS.find(item => item.id === selected)!;
  const onOrder = useCallback((value: PublicBillingOrder) => setOrder(value), []);
  useEffect(() => {
    if (!signedIn) return;
    let active = true;
    fetch("/api/billing/orders", { cache: "no-store" }).then(response => response.json()).then(body => {
      if (active && body.ok && body.order) { setOrder(body.order); if (["creating", "pending"].includes(body.order.status)) setSelected(body.order.plan_id); }
    }).catch(() => {});
    return () => { active = false; };
  }, [signedIn]);
  async function buy() {
    if (order && order.status === "pending") { setOpen(true); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/billing/orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ plan_id: plan.id }) });
      const body = await response.json();
      if (!response.ok || !body.ok) throw new Error(body.error || "Invoice belum bisa dibuat.");
      setOrder(body.order); setSelected(body.order.plan_id); setOpen(true);
    } catch (problem) { setError(problem instanceof Error ? problem.message : "Tidak bisa menghubungi server."); }
    finally { setBusy(false); }
  }

  return <section className="pricing-picker" aria-labelledby="pricing-picker-heading">
    <div className="pricing-picker__options">
      <div className="pricing-section-label"><span>01 / PILIH PAKET</span><span>Harga dalam rupiah</span></div>
      <h2 id="pricing-picker-heading">Sesuai ritme ngulikmu.</h2>
      <fieldset className="pricing-options">
        <legend className="pricing-sr-only">Pilih paket API key</legend>
        {PLANS.map((item, index) => <label className="pricing-option" key={item.id} data-selected={selected === item.id}>
          <input type="radio" name="api-plan" value={item.id} checked={selected === item.id} onChange={() => setSelected(item.id)} />
          <span className="pricing-option__info"><span className="pricing-option__name">{item.name}<span className="pricing-option__selected">Dipilih</span></span><span className="pricing-option__limits">{item.limit}<span aria-hidden="true"> / </span>{item.period}</span></span>
          <span className="pricing-option__price">{item.price}<span>{index === 3 ? "sekali bayar" : "per paket"}</span></span>
        </label>)}
      </fieldset>
      <p className="pricing-picker__hint">Setiap paket diterbitkan sebagai API key Premium yang terhubung ke akunmu.</p>
      <Link className="pricing-text-link" href="/docs">Lihat endpoint yang bisa dijelajahi <Arrow /></Link>
    </div>

    <aside className="pricing-order" aria-labelledby="pricing-order-heading">
      <div className="pricing-order__header"><span>02 / PILIHANMU</span><span className="pricing-order__key" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="8" cy="9" r="4" /><path d="m11 12 9 9m-4-4 3-3m-6 0 3-3" /></svg></span></div>
      <div key={plan.id} className="pricing-order__selection">
        <p className="pricing-order__tier">PREMIUM API KEY</p>
        <h2 id="pricing-order-heading">{plan.name}</h2>
        <p className="pricing-order__amount">{plan.price}</p>
        <p className="pricing-order__description">{plan.note}</p>
        <dl className="pricing-order__specs"><div><dt>Jumlah request</dt><dd>{plan.limit}</dd></div><div><dt>Masa aktif</dt><dd>{plan.period}</dd></div><div><dt>Aktivasi</dt><dd>Otomatis setelah lunas</dd></div></dl>
      </div>
      {signedIn ? <button type="button" className="pricing-buy" disabled={busy || !configured} onClick={() => void buy()}>{busy ? "Menyiapkan QRIS…" : order && ["creating", "pending"].includes(order.status) ? "Lanjutkan pembayaran" : "Bayar dengan QRIS"} <Arrow /></button> : <Link className="pricing-buy" href="/login?next=/docs/pricing">Masuk untuk membeli <Arrow /></Link>}
      <p className="pricing-order__note">{configured ? "QRIS dari bank atau e-wallet. Paket dan key Premium aktif setelah gateway mengonfirmasi pembayaran." : "Pembayaran sedang tidak tersedia. Silakan coba lagi nanti."}</p>
      {order?.status === "paid" ? <button type="button" className="pricing-text-link" onClick={() => setOpen(true)}>Lihat bukti &amp; API key</button> : null}
      {error ? <p className="payment-error" role="alert">{error}</p> : null}
      <p className="pricing-sr-only" role="status">Paket {plan.name} dipilih. {plan.price}, {plan.limit}, masa aktif {plan.period}.</p>
    </aside>
    {open && order ? <PaymentCheckout order={order} onChange={onOrder} onClose={() => setOpen(false)} /> : null}
  </section>;
}
