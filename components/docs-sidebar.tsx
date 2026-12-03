import Link from "next/link";
import type { RegisteredScraper } from "@/lib/scraper/types";
import { DocsSearch } from "@/components/docs-search";

const BASE = [
  { href: "/docs", label: "Mulai di sini" },
  { href: "/docs/authentication", label: "Akses & kunci" },
  { href: "/docs/errors", label: "Kendala & status" },
  { href: "/docs/authoring", label: "Menulis scraper" },
];

const INTEGRATION = [
  { href: "/docs/integration/whatsapp", label: "WhatsApp bot (CJS)" },
  { href: "/docs/integration/javascript", label: "Fetch and Axios" },
];

export function DocsSidebar({
  scrapers,
  current,
}: {
  scrapers: RegisteredScraper[];
  current?: string;
}) {
  return (
    <aside className="docs__side" id="docs-nav" aria-label="Documentation">
      <DocsSearch />
      <div className="docs__group" style={{ marginTop: "var(--space-lg)" }}>
        <p className="label">Catatan Aomi</p>
        <ul>
          {BASE.map((item) => (
            <li key={item.href} data-search={`${item.label} ${item.href}`}>
              <Link href={item.href} className={current === item.href ? "docs__link is-current" : "docs__link"}>
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <div className="docs__group">
        <p className="label">Sumber anime & manga</p>
        <ul>
          {scrapers.map((scraper) => (
            <li key={`${scraper.slug}-${scraper.version}`} data-search={`${scraper.meta.name} ${scraper.slug} ${scraper.endpoints.map((endpoint) => endpoint.path).join(" ")}`}>
              <Link
                href={`/docs/${scraper.slug}`}
                className={current === `/docs/${scraper.slug}` ? "docs__link is-current" : "docs__link"}
              >
                {scraper.meta.name}
              </Link>
              <ul style={{ margin: "2px 0 0", paddingLeft: "8px" }}>
                {scraper.endpoints.map((endpoint) => (
                  <li key={endpoint.id} data-search={`${endpoint.title} ${endpoint.path} ${scraper.slug}`}>
                    <Link href={`/docs/${scraper.slug}#${endpoint.id}`} className="docs__link">
                      {endpoint.path}
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>

      <div className="docs__group">
        <p className="label">Integrasi</p>
        <ul>
          {INTEGRATION.map((item) => (
            <li key={item.href} data-search={item.label}>
              <Link href={item.href} className={current === item.href ? "docs__link is-current" : "docs__link"}>
                {item.label}
              </Link>
            </li>
          ))}
          <li data-search="playground">
            <Link href="/playground" className="docs__link">
              Playground
            </Link>
          </li>
        </ul>
      </div>
    </aside>
  );
}
