import Link from "next/link";
import type { RegisteredScraper } from "@/lib/scraper/types";

export function SiteFooter({ scrapers }: { scrapers: RegisteredScraper[] }) {
  return (
    <footer className="footer">
      <div className="container footer__inner">
        <div className="footer__mast">
          <p className="footer__word">Aomi</p>
          <p className="small footer__line">REST API & scraper. Untuk yang suka ngulik.</p>
          <p className="small footer__line">
            <a href="https://aznime.com">Aznime</a>
          </p>
        </div>
        <nav className="footer__col" aria-label="Scrapers">
          <p className="label">Scraper mandiri</p>
          <ul>
            {scrapers.slice(0, 4).map((scraper) => (
              <li key={`${scraper.slug}-${scraper.version}`}>
                <Link href={`/docs/${scraper.slug}`}>
                  {scraper.meta.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav className="footer__col" aria-label="Documentation">
          <p className="label">Catatan Aomi</p>
          <ul>
            <li>
              <Link href="/docs">API Docs</Link>
            </li>
            <li>
              <Link href="/docs/authentication">Akses & kunci</Link>
            </li>
            <li>
              <Link href="/docs/errors">Saat ada kendala</Link>
            </li>
            <li>
              <Link href="/docs/authoring">Menulis scraper</Link>
            </li>
          </ul>
        </nav>
        <nav className="footer__col" aria-label="Integration">
          <p className="label">Main bersama</p>
          <ul>
            <li>
              <Link href="/docs/integration/whatsapp">WhatsApp bot (CJS)</Link>
            </li>
            <li>
              <Link href="/docs/integration/javascript">Fetch and Axios</Link>
            </li>
            <li>
              <Link href="/scraper">Scraper</Link>
            </li>
            <li>
              <Link href="/admin">Admin</Link>
            </li>
          </ul>
        </nav>
      </div>
      <div className="container footer__credit">
        <p>Dibuat oleh <Link href="/#about">Aomi</Link></p>
        <a href="https://whatsapp.com/channel/0029Vb8AgskLY6dCvnTjxU3c" target="_blank" rel="noopener noreferrer">Saluran WhatsApp <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10" /></svg></a>
      </div>
    </footer>
  );
}
