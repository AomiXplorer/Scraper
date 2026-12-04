import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PlanPicker } from "@/components/pricing/plan-picker";
import "./pricing.css";
import { currentUser } from "@/lib/accounts/session";
import { billingConfigured } from "@/lib/billing/gateway";

export const metadata: Metadata = {
  title: "Harga & paket API key",
  description: "Pilih API key Vierra & Aomi untuk aplikasi dan botmu. Paket mulai Rp 5.000, pilihan kuota hingga unlimited, dengan pembayaran QRIS dan aktivasi Premium otomatis.",
  alternates: { canonical: "/docs/pricing" },
};

export default async function PricingPage() {
  const user = await currentUser();
  return <article className="pricing">
    <nav className="aomi-docs__crumbs" aria-label="Breadcrumb"><Link href="/docs">Docs</Link><span aria-hidden="true">/</span><span>Harga &amp; paket</span></nav>

    <header className="pricing-hero">
      <div className="pricing-hero__copy"><p className="pricing-eyebrow">VIERRA &amp; AOMI / API KEY</p><h1>Ruang lebih<br />untuk idemu.</h1><p>Untuk bot kecil, aplikasi pertamamu, atau eksperimen berikutnya. Pilih akses yang pas, lalu lanjut membangun bersama Aomi.</p><div className="pricing-hero__facts"><span>4 pilihan paket</span><span>Aktivasi QRIS otomatis</span></div></div>
      <div className="pricing-hero__art" aria-hidden="true"><div className="pricing-hero__sheet"><span>ACCESS / PREMIUM</span><svg width="56" height="56" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.3"><path d="m16 13-11 11 11 11m16-22 11 11-11 11M28 7l-8 34" /></svg><span>Build your next idea.</span></div><Image src="/mascot/aomi-white.webp" alt="" width={736} height={1064} sizes="(max-width: 639px) 100px, 155px" className="pricing-hero__mascot" /></div>
    </header>

    <PlanPicker signedIn={Boolean(user)} configured={billingConfigured()} />

    <section className="pricing-steps" aria-labelledby="pricing-steps-heading">
      <div className="pricing-section-label"><span>DARI PILIHAN KE REQUEST PERTAMA</span></div>
      <h2 id="pricing-steps-heading">Kita mulai dari sini.</h2>
      <ol><li><span className="pricing-steps__number" aria-hidden="true">01</span><div><h3>Pilih &amp; bayar QRIS</h3><p>Masuk ke akunmu, pilih paket, lalu scan QRIS dari aplikasi bank atau e-wallet.</p></div></li><li><span className="pricing-steps__number" aria-hidden="true">02</span><div><h3>Verifikasi &amp; aktivasi</h3><p>Server memeriksa status di gateway. Setelah lunas, role Premium, kuota paket, dan API key aktif otomatis.</p></div></li><li><span className="pricing-steps__number" aria-hidden="true">03</span><div><h3>Lanjutkan integrasimu</h3><p>Kelola key dari Dashboard, lalu gunakan header <code>Authorization: Bearer</code> pada request REST API.</p></div></li></ol>
    </section>

    <section className="pricing-faq" aria-labelledby="pricing-faq-heading"><div><p className="pricing-eyebrow">SEBELUM MULAI</p><h2 id="pricing-faq-heading">Biar jelas<br />dari awal.</h2><p>Ada yang ingin ditanyakan?<br /><a href="https://wa.me/6281249578370" target="_blank" rel="noopener noreferrer">Hubungi admin di WhatsApp</a>.</p></div><div className="pricing-faq__items">
      <details><summary>Perlu punya akun dulu?</summary><p>Ya. Key Premium dihubungkan ke akunmu agar bisa dikelola dari Dashboard. <Link href="/register">Daftar gratis</Link> jika belum punya akun; kamu juga bisa membuat key gratis sendiri.</p></details>
      <details><summary>Apa yang dimaksud unlimited?</summary><p>Paket Bulanan dan Lifetime tidak membatasi total request sesuai masa aktifnya. Starter dan Reguler menyediakan kuota total 5.000 dan 10.000 request selama 30 hari, bukan kuota harian. Rate limit dan aturan akses endpoint tetap berlaku.</p></details>
      <details><summary>Apa yang terjadi setelah masa aktif habis?</summary><p>Key paket yang kedaluwarsa tidak dapat dipakai lagi. Role dari pembelian kembali Free, kecuali admin memberimu akses Premium terpisah. Beli paket baru setelah masa aktif atau kuota selesai. Lifetime tidak kedaluwarsa.</p></details>
      <details><summary>Bagaimana dengan scraper mandiri?</summary><p>Scraper mandiri tetap terbuka tanpa API key. Ketentuan lengkap tersedia di <Link href="/docs/authentication">Akses &amp; kunci</Link>, atau langsung <Link href="/scraper">jelajahi scraper</Link>.</p></details>
    </div></section>
  </article>;
}
