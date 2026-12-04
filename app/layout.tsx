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

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://vierraapi.my.id";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Vierra & Aomi",
    template: "%s | Vierra & Aomi",
  },
  description:
    "Eksplorasi data bersama Vierra & Aomi. Akses ratusan REST API, jalankan scraper, dan bangun integrasi untuk aplikasi serta bot Node.js dalam satu ruang.",
  openGraph: {
    title: "Vierra & Aomi",
    description: "Ratusan REST API dan scraper untuk ide berikutnya. Jelajahi data, coba request, dan bangun integrasi bersama Vierra & Aomi.",
    url: siteUrl,
    siteName: "Vierra & Aomi",
    type: "website",
    locale: "id_ID",
    images: [{ url: "/social/vierra-aomi-share.jpg", width: 1200, height: 630, alt: "Vierra & Aomi — Scraping & REST API, dengan maskot Aomi berpakaian mint" }],
  },
  twitter: { card: "summary_large_image", title: "Vierra & Aomi", description: "Ratusan REST API dan scraper untuk aplikasi, bot, dan ide berikutnya.", images: ["/social/vierra-aomi-share.jpg"] },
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
