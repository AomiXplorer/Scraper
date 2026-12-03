import Link from "next/link";
import type { RegisteredScraper } from "@/lib/scraper/types";

export function SiteFooter({ scrapers }: { scrapers: RegisteredScraper[] }) {
  return (
    <footer className="footer">
      <div className="container footer__inner">
        <div className="footer__mast">
          <p className="footer__word">Aomi</p>
          <p className="small footer__line">Scraping & REST API. Untuk yang suka ngulik.</p>
          <p className="small footer__line">
            <a href="https://aznime.com">Aznime</a>
          </p>
        </div>
        <nav className="footer__col" aria-label="Scrapers">
          <p className="label">Sumber API</p>
          <ul>
            {scrapers.map((scraper) => (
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
              <Link href="/playground">Playground</Link>
            </li>
            <li>
              <Link href="/admin">Admin</Link>
            </li>
          </ul>
        </nav>
      </div>
    </footer>
  );
}
