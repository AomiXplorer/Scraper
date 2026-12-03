import Image from "next/image";
import Link from "next/link";
import { Playfair_Display } from "next/font/google";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { TypeGarden } from "@/components/type-garden";
import { KineticCore } from "@/components/kinetic-core";
import { IntroSplash } from "@/components/intro-splash";
import { getActiveScrapers } from "@/lib/registry";
import "./landing/landing.css";

const gardenFont = Playfair_Display({ subsets: ["latin"], weight: "700", variable: "--font-garden-face", display: "swap" });
export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function HomePage() {
  const scrapers = await getActiveScrapers();
  return (
    <div className={`landing ${gardenFont.variable}`} data-motion="running">
      <IntroSplash />
      <KineticCore />
      <SiteNav current="home" />
      <main id="main">
        <section className="anime-hero" id="home" data-scene="welcome">
          <div className="container anime-hero__grid">
            <div className="anime-hero__copy">
              <h1>Rasa penasaran.<br />Jadi REST API.</h1>
              <p className="anime-hero__intro">Jelajahi scraper, ambil data, dan bangun idemu bersama Aomi.</p>
              <TypeGarden />
              <div className="anime-hero__actions">
                <Link href="/docs" className="key key--primary">Jelajahi API Docs</Link>
                <Link href="/playground" className="key key--ghost">Coba request</Link>
              </div>
            </div>
            <figure className="mascot-stage">
              <Image src="/mascot/aomi.webp" alt="Aomi, maskot berhoodie kucing dengan mata hijau" width={768} height={1213} sizes="(max-width: 640px) 80vw, (max-width: 960px) 55vw, 520px" priority className="mascot-stage__image" />
              <figcaption className="mascot-note">Aomi di sini. Mau ngulik apa hari ini?</figcaption>
            </figure>
          </div>
        </section>

        <section className="anime-section universe-section" id="universe" data-scene="universe">
          <div className="container">
            <div className="section-intro"><h2>Banyak sumber.<br />Bebas bereksperimen.</h2><p>Dari satu request kecil sampai ide besarmu berikutnya.</p></div>
            <div className="explore-paths">
              <Link href="/docs" className="explore-path"><span className="explore-path__index" aria-hidden="true">01</span><span><strong>Temukan sumbernya</strong><span>Jelajahi scraper yang tersedia dan dokumentasi penggunaannya.</span></span><span className="explore-path__icon" aria-hidden="true">＋</span></Link>
              <Link href="/playground" className="explore-path"><span className="explore-path__index" aria-hidden="true">02</span><span><strong>Coba request-mu</strong><span>Uji parameter dan lihat respons langsung di playground.</span></span><span className="explore-path__icon" aria-hidden="true">＋</span></Link>
              <Link href="/docs/integration/javascript" className="explore-path"><span className="explore-path__index" aria-hidden="true">03</span><span><strong>Bawa ke proyekmu</strong><span>Hubungkan data ke aplikasi, bot, atau eksperimen buatanmu.</span></span><span className="explore-path__icon" aria-hidden="true">＋</span></Link>
            </div>
          </div>
        </section>

        <section className="anime-section about-section" id="about" data-scene="together">
          <div className="container about-section__grid">
            <div className="about-section__space" aria-hidden="true"><span>好きなものを、一緒に。</span></div>
            <div className="about-copy"><h2>Sumber baru.<br />Ide baru.</h2><p>Aomi adalah tempat mengumpulkan scraper dan mengaksesnya lewat REST API. Sumbernya bisa beragam; kamu tinggal memilih data yang dibutuhkan.</p><p>Punya sumber baru? Ada panduan menulis scraper supaya koleksi ini bisa terus berkembang.</p><Link href="/docs/authoring" className="key key--primary">Kenali cara kerjanya</Link></div>
          </div>
        </section>

        <section className="anime-section closing-section" data-scene="goodbye">
          <div className="container closing-section__content"><p className="closing-section__kana" aria-hidden="true">またね</p><h2>Masih penasaran?</h2><p>Catatan Aomi sudah menunggu di API Docs.</p><Link href="/docs" className="key key--primary">Buka catatan Aomi</Link></div>
        </section>
      </main>
      <SiteFooter scrapers={scrapers} />
    </div>
  );
}
