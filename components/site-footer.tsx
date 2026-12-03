import Link from "next/link";
import type { RegisteredScraper } from "@/lib/scraper/types";

export function SiteFooter({ scrapers }: { scrapers: RegisteredScraper[] }) {
  return (
    <footer className="footer">
      <div className="container footer__inner">
        <div className="footer__mast">
          <p className="footer__word">Scraper</p>
          <p className="small footer__line">Versioned REST endpoints over registered .mjs scrapers.</p>
          <p className="small footer__line">
            <a href="https://aznime.com">Aznime</a>
          </p>
        </div>
        <nav className="footer__col" aria-label="Scrapers">
          <p className="label">Scrapers</p>
          <ul>
            {scrapers.map((scraper) => (
              <li key={`${scraper.slug}-${scraper.version}`}>
                <Link href={`/docs/${scraper.slug}`}>
                  {scraper.meta.name} {scraper.version}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <nav className="footer__col" aria-label="Documentation">
          <p className="label">Reference</p>
          <ul>
            <li>
              <Link href="/docs">Overview</Link>
            </li>
            <li>
              <Link href="/docs/authentication">Authentication</Link>
            </li>
            <li>
              <Link href="/docs/errors">Errors</Link>
            </li>
            <li>
              <Link href="/docs/authoring">Writing a scraper</Link>
            </li>
          </ul>
        </nav>
        <nav className="footer__col" aria-label="Integration">
          <p className="label">Integration</p>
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
