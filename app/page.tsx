import Image from "next/image";
import type { Metadata } from "next";
import Link from "next/link";
import { Playfair_Display } from "next/font/google";
import { TypeGarden } from "@/components/type-garden";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { IntroSplash } from "@/components/intro-splash";
import { LivingEnvironment } from "@/components/living-environment";
import { LandingRequest } from "@/components/landing-request";
import { SectionReveal } from "@/components/section-reveal";
import { getActiveScrapers } from "@/lib/registry";
import "./landing/landing.css";

const gardenFont = Playfair_Display({ subsets: ["latin"], weight: "700", variable: "--font-garden-face", display: "swap" });

export const metadata: Metadata = { alternates: { canonical: "/" } };
export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function HomePage() {
  const scrapers = await getActiveScrapers();
  return (
    <div className={`landing ${gardenFont.variable}`}>
      <IntroSplash />
      <LivingEnvironment />
      <SiteNav current="home" />
      <main id="main">
        <section className="aomi-hero" id="home" aria-labelledby="hero-title">
          <div className="container aomi-hero__grid">
            <div className="aomi-hero__copy">
              <TypeGarden />
              <p>Jelajahi scraper, akses REST API, dan bangun idemu bersama Aomi.</p>
              <div className="aomi-hero__actions">
                <Link href="/docs" className="key key--primary">Explore API Docs</Link>
                <a href="#request" className="key key--ghost">Try API Request</a>
              </div>
            </div>
            <figure className="aomi-art">
              <Image src="/mascot/aomi-complete.webp" data-mascot-main alt="Maskot Aomi berambut hitam, bermata biru, dengan jaket mint dan pita pink, tersenyum sambil membuat tanda damai" width={1024} height={1536} sizes="(max-width: 639px) 290px, (max-width: 1000px) 340px, 410px" preload className="aomi-art__mascot" />
              <figcaption className="aomi-art__caption"><span>Halo, developer.</span><span>Ayo bikin sesuatu.</span></figcaption>
              <div className="aomi-art__snippet" aria-label="Contoh path API"><span>Contoh request</span><code><span>GET</span> /api/v1/games/family100</code></div>
            </figure>
          </div>
          <div className="container aomi-hero__foot"><span>Data untuk aplikasi, bot, dan eksperimenmu.</span><a href="#request">Mulai dari satu request<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M12 4v16m-6-6 6 6 6-6" /></svg></a></div>
        </section>

        <section className="aomi-request" id="request" aria-labelledby="request-title">
          <div className="container aomi-request__grid" data-reveal>
            <div className="aomi-request__copy"><h2 id="request-title">Dari rasa penasaran<br />ke respons pertama.</h2><p>Coba satu endpoint Games tanpa parameter. Kirim request dan lihat data yang benar-benar kembali dari API.</p><p className="aomi-request__note">Untuk endpoint lain, parameter, dan kebutuhan API key, lanjutkan ke dokumentasi.</p><Link href="/docs" className="aomi-text-link">Jelajahi semua API<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6" /></svg></Link></div>
            <LandingRequest />
          </div>
        </section>

        <section className="aomi-possibilities" id="universe" aria-labelledby="possibilities-title">
          <div className="container" data-reveal>
            <div className="aomi-possibilities__head"><h2 id="possibilities-title">Datanya beragam.<br />Idenya punya kamu.</h2><p>Temukan fitur yang cocok, baca referensinya, lalu hubungkan ke proyekmu.</p></div>
            <div className="aomi-directory">
              <Link href="/docs"><span className="aomi-directory__symbol" aria-hidden="true">{`{ }`}</span><span><strong>REST API</strong><span>Telusuri kategori dan coba endpoint.</span></span><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg></Link>
              <Link href="/scraper"><span className="aomi-directory__symbol" aria-hidden="true">{`</>`}</span><span><strong>Scraper</strong><span>Eksplorasi sumber dan skrip mandiri.</span></span><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg></Link>
              <Link href="/docs/integration/javascript"><span className="aomi-directory__symbol" aria-hidden="true">{`[ ]`}</span><span><strong>Integrasi</strong><span>Gunakan Fetch, Axios, atau bot WhatsApp.</span></span><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg></Link>
            </div>
          </div>
        </section>

        <section className="aomi-about" id="about" aria-labelledby="about-title">
          <div className="container aomi-about__grid" data-reveal>
            <figure className="aomi-about__art"><Image src="/mascot/aomi-white.webp" alt="Aomi dengan pita pink dan pakaian putih, menyapa dengan ekspresi ceria" width={736} height={1064} sizes="(max-width: 640px) 210px, 280px" /><figcaption>Aomi, teman ngulikmu.</figcaption></figure>
            <div><h2 id="about-title">Masih banyak yang<br />bisa kita bangun.</h2><p>Aomi adalah ruang untuk mengeksplorasi data. Kumpulan REST API dan scraper mandiri ini bisa terus berkembang bersama sumber dan ide baru.</p><Link href="/docs/authoring" className="key key--ghost">Tulis scraper pertamamu</Link></div>
          </div>
        </section>
      </main>
      <SiteFooter scrapers={scrapers} />
      <SectionReveal />
    </div>
  );
}
