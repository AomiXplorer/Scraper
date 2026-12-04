import type { Metadata } from "next";
import Script from "next/script";
import { Nunito_Sans, JetBrains_Mono, Bricolage_Grotesque } from "next/font/google";
import "./globals.css";
import "./community.css";

const title = Bricolage_Grotesque({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-title", display: "swap" });

const community = Nunito_Sans({ subsets: ["latin"], variable: "--font-community", display: "swap" });

const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono-face",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://scraper.aznime.com";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Aomi — Scraping & REST API",
    template: "%s | Aomi",
  },
  description:
    "Kumpulan scraper dan REST API untuk berbagai sumber. Jelajahi dokumentasi, coba request langsung, dan bangun integrasi bersama Aomi.",
  openGraph: {
    title: "Aomi",
    description: "Scraping, REST API, dan ruang untuk bereksperimen bersama Aomi.",
    url: siteUrl,
    siteName: "Aomi",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning data-scroll-behavior="smooth" className={`${title.variable} ${community.variable} ${mono.variable}`}>
      <body className="anime-theme">
        <Script id="aomi-theme-init" strategy="beforeInteractive">{`try{document.documentElement.dataset.theme=localStorage.getItem('aomi-theme')==='dark'?'dark':'light'}catch{document.documentElement.dataset.theme='light'}`}</Script>
        <a className="skip-link" href="#main">
          Lewati ke konten
        </a>
        {children}
      </body>
    </html>
  );
}
