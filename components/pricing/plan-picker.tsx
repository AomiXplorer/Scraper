"use client";

import Link from "next/link";
import { useState } from "react";

const WHATSAPP = "6281249578370";
const PLANS = [
  { id: "starter", name: "Starter", price: "Rp 5.000", limit: "5.000 request", period: "30 hari", unlimited: false, note: "Mulai dari satu integrasi kecil, lalu lihat ke mana idemu tumbuh." },
  { id: "reguler", name: "Reguler", price: "Rp 10.000", limit: "10.000 request", period: "30 hari", unlimited: false, note: "Ruang dua kali lebih besar untuk request dan eksperimenmu." },
  { id: "bulanan", name: "Bulanan", price: "Rp 15.000", limit: "Unlimited", period: "30 hari", unlimited: true, note: "Fokus membangun selama sebulan, tanpa menghitung kuota total." },
  { id: "lifetime", name: "Lifetime", price: "Rp 30.000", limit: "Unlimited", period: "Lifetime", unlimited: true, note: "Sekali bayar, tanpa tanggal kedaluwarsa atau perpanjangan." },
] as const;

function Arrow() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>;
}

export function PlanPicker() {
  const [selected, setSelected] = useState<string>("bulanan");
  const plan = PLANS.find(item => item.id === selected)!;
  const message = `Halo Vierra, saya mau beli API key paket ${plan.name} (${plan.price}, ${plan.limit}, ${plan.period}). Mohon info pembayarannya.`;
  const href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(message)}`;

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
        <dl className="pricing-order__specs"><div><dt>Jumlah request</dt><dd>{plan.limit}</dd></div><div><dt>Masa aktif</dt><dd>{plan.period}</dd></div><div><dt>Aktivasi</dt><dd>Oleh admin</dd></div></dl>
      </div>
      <a className="pricing-buy" href={href} target="_blank" rel="noopener noreferrer" aria-label={`Beli paket ${plan.name} lewat WhatsApp`}>Beli lewat WhatsApp <Arrow /></a>
      <p className="pricing-order__note">Pesan akan terisi sesuai paket pilihanmu. Pembayaran dan aktivasi dikonfirmasi bersama admin.</p>
      <p className="pricing-sr-only" role="status">Paket {plan.name} dipilih. {plan.price}, {plan.limit}, masa aktif {plan.period}.</p>
    </aside>
  </section>;
}
