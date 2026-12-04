import Link from "next/link";
import type { RegisteredScraper } from "@/lib/scraper/types";
import { CATEGORIES, PUBLIC_ENDPOINTS } from "@/lib/rest-api/public-catalog";
export function DocsSidebar({ scrapers }: { scrapers: RegisteredScraper[]; current?: string }) {
  return <aside className="docs__side" id="docs-nav" aria-label="Dokumentasi">
    <div className="docs__group"><p className="label">Catatan Aomi</p><ul><li><Link className="docs__link" href="/docs">Semua REST API</Link></li><li><Link className="docs__link" href="/docs/authentication">Akses & kunci</Link></li><li><Link className="docs__link" href="/docs/pricing">Harga & paket</Link></li><li><Link className="docs__link" href="/docs/errors">Kendala & status</Link></li></ul></div>
    <div className="docs__group"><p className="label">Kategori REST API</p><ul>{CATEGORIES.map(category => <li key={category.key}><Link className="docs__link" href={`/docs?category=${category.key}`}>{category.title} <span className="small">({PUBLIC_ENDPOINTS.filter(endpoint => endpoint.category === category.key).length})</span></Link></li>)}</ul></div>
    <div className="docs__group"><p className="label">Scraper mandiri</p><ul><li><Link className="docs__link" href="/scraper">Coba scraper</Link></li><li><Link className="docs__link" href="/docs/scrapers">Dokumentasi scraper</Link></li><li><Link className="docs__link" href="/docs/authoring">Menulis & upload scraper</Link></li>{scrapers.map(scraper => <li key={`${scraper.slug}-${scraper.version}`}><Link className="docs__link" href={`/docs/${scraper.slug}`}>{scraper.meta.name}</Link></li>)}</ul></div>
    <div className="docs__group"><p className="label">Integrasi</p><ul><li><Link className="docs__link" href="/docs/integration/javascript">Fetch dan Axios</Link></li><li><Link className="docs__link" href="/docs/integration/whatsapp">WhatsApp bot (CJS)</Link></li><li><Link className="docs__link" href="/api/openapi">OpenAPI JSON</Link></li></ul></div>
  </aside>;
}
