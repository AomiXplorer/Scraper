import Image from "next/image";
import Link from "next/link";
import { Playfair_Display } from "next/font/google";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { TypeGarden } from "@/components/type-garden";
import { KineticCore } from "@/components/kinetic-core";
import { getActiveScrapers } from "@/lib/registry";
import "./landing/landing.css";

const gardenFont = Playfair_Display({ subsets: ["latin"], weight: "700", variable: "--font-garden-face", display: "swap" });
export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function HomePage() {
  const scrapers = await getActiveScrapers();
  return (
    <div className={`landing ${gardenFont.variable}`} data-motion="running">
      <KineticCore />
      <SiteNav current="home" />
      <main id="main">
        <section className="anime-hero" id="home" data-scene="welcome">
          <div className="container anime-hero__grid">
            <div className="anime-hero__copy">
              <h1>Rumah kecil<br />buat anime lovers.</h1>
              <p className="anime-hero__intro">Anime, manga, dan rasa penasaran. Aomi menemanimu ngulik hal-hal seru.</p>
              <TypeGarden />
              <div className="anime-hero__actions">
                <Link href="/docs" className="key key--primary">Jelajahi API Docs</Link>
                <Link href="#universe" className="key key--ghost">Lihat dunianya</Link>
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
            <div className="section-intro"><h2>Pilih duniamu.</h2><p>Mulai dari judul yang bikin penasaran.</p></div>
            <div className="universe-list">
              {scrapers.map((scraper) => (
                <Link href={`/docs/${scraper.slug}`} className="universe-link" key={`${scraper.slug}-${scraper.version}`}>
                  <span className="universe-link__symbol" aria-hidden="true">{scraper.slug === "anilist" ? "ア" : scraper.slug === "mangadex" ? "漫" : "✧"}</span>
                  <span className="universe-link__copy"><span className="universe-link__name">{scraper.meta.name}</span><span>{scraper.slug === "anilist" ? "Jelajahi katalog anime dan musim tayangnya." : scraper.slug === "mangadex" ? "Temukan manga dan bab untuk dibaca." : "Jelajahi sumber dan temukan hal menarik."}</span></span>
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m9 5 7 7-7 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="anime-section about-section" id="about" data-scene="together">
          <div className="container about-section__grid">
            <div className="about-section__space" aria-hidden="true"><span>好きなものを、一緒に。</span></div>
            <div className="about-copy"><h2>Suka anime.<br />Suka berbagi.</h2><p>Proyek kecil untuk kamu yang senang anime, manga, dan eksperimen. Aomi merapikan sumbernya, kamu tinggal mulai dari rasa penasaran.</p><p>Untuk publik, dengan ruang buat belajar dan mencoba.</p><Link href="/playground" className="key key--primary">Main di playground</Link></div>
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
