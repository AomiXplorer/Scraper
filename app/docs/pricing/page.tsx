import type { Metadata } from "next";
import Link from "next/link";
import "./pricing.css";

export const metadata: Metadata = {
  title: "Harga & paket — Aomi API",
  description:
    "Paket API key Vierra & Aomi: Rp 5.000 untuk 5.000 request 30 hari, Rp 10.000 untuk 10.000 request 30 hari, Rp 15.000 unlimited 30 hari, dan Rp 30.000 unlimited lifetime.",
  alternates: { canonical: "/docs/pricing" },
};

const WHATSAPP = "6281249578370";

interface Plan {
  id: string;
  name: string;
  price: string;
  limit: string;
  period: string;
  unlimited: boolean;
  note: string;
}

const PLANS: Plan[] = [
  {
    id: "starter",
    name: "Starter",
    price: "Rp 5.000",
    limit: "5.000 request",
    period: "30 hari",
    unlimited: false,
    note: "Buat mencoba satu integrasi kecil dan mengukur pemakaian.",
  },
  {
    id: "reguler",
    name: "Reguler",
    price: "Rp 10.000",
    limit: "10.000 request",
    period: "30 hari",
    unlimited: false,
    note: "Dua kali kuota Starter dengan masa aktif yang sama.",
  },
  {
    id: "bulanan",
    name: "Bulanan",
    price: "Rp 15.000",
    limit: "Unlimited",
    period: "30 hari",
    unlimited: true,
    note: "Tanpa batas jumlah request selama 30 hari, lalu berhenti sendiri.",
  },
  {
    id: "lifetime",
    name: "Lifetime",
    price: "Rp 30.000",
    limit: "Unlimited",
    period: "Lifetime",
    unlimited: true,
    note: "Sekali bayar. Tanpa batas request dan tanpa perpanjangan.",
  },
];

function orderLink(plan: Plan): string {
  const text = `Halo Vierra, saya mau beli API key paket ${plan.name} (${plan.price}, ${plan.limit}, ${plan.period}). Mohon info pembayarannya.`;
  return `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`;
}

export default function PricingPage() {
  return (
    <article className="pricing">
      <nav className="aomi-docs__crumbs" aria-label="Breadcrumb">
        <Link href="/docs">Docs</Link>
        <span aria-hidden="true">/</span>
        <span>Harga &amp; paket</span>
      </nav>

      <header className="pricing__head">
        <p className="pricing__eyebrow">API KEY / KATALOG PAKET</p>
        <h1>Beli API key.</h1>
        <p className="aomi-docs__lede">
          Empat paket, satu tombol beli. Pilih paket, kirim pesan WhatsApp, lalu admin menerbitkan key-nya
          dan mengaktifkan role Premium di akunmu. Key tampil di dashboard begitu aktif.
        </p>
        <p className="pricing__contact">
          WhatsApp admin{" "}
          <a href={`https://wa.me/${WHATSAPP}`} target="_blank" rel="noopener noreferrer">
            +62 812-4957-8370
          </a>
        </p>
      </header>

      <section className="pricing__grid" aria-label="Daftar paket API key">
        {PLANS.map((plan) => (
          <article className="plan" key={plan.id} data-unlimited={plan.unlimited || undefined}>
            <div className="plan__top">
              <h2>{plan.name}</h2>
              <span className="plan__tag">{plan.unlimited ? "Unlimited" : "Kuota"}</span>
            </div>
            <p className="plan__price">{plan.price}</p>
            <dl className="plan__specs">
              <div>
                <dt>Limit</dt>
                <dd>{plan.limit}</dd>
              </div>
              <div>
                <dt>Aktif</dt>
                <dd>{plan.period}</dd>
              </div>
            </dl>
            <p className="plan__note">{plan.note}</p>
            <a
              className="plan__buy"
              href={orderLink(plan)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Beli paket ${plan.name} lewat WhatsApp`}
            >
              Beli lewat WhatsApp
            </a>
          </article>
        ))}
      </section>

      <section className="pricing__how">
        <h2>Setelah menekan beli</h2>
        <ol>
          <li>
            <strong>Pesan otomatis terisi.</strong> Paket yang kamu pilih sudah tertulis di chat, jadi admin
            langsung tahu nominal dan masanya.
          </li>
          <li>
            <strong>Admin menerbitkan key.</strong> Key Premium dibuat dari panel admin dan diikat ke akun
            kamu, sesuai paket yang dibayar.
          </li>
          <li>
            <strong>Key dipakai di REST API.</strong> Kirim di header <code>Authorization: Bearer</code>.
            Scraper mandiri tetap terbuka tanpa key, seperti dijelaskan di{" "}
            <Link href="/docs/authentication">Akses &amp; kunci</Link>.
          </li>
        </ol>
      </section>

      <p className="pricing__foot">
        Harga di halaman ini berlaku untuk paket API key. Endpoint Premium hanya menerima key yang masih
        aktif; key kedaluwarsa dijawab <code>410 API_KEY_EXPIRED</code>. Belum punya akun?{" "}
        <Link href="/register">Daftar gratis</Link> dulu, key gratis tetap bisa dibuat sendiri.
      </p>
    </article>
  );
}
