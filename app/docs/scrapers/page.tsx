import Link from "next/link";
import { getActiveScrapers } from "@/lib/registry";
export const dynamic = "force-dynamic";
export const metadata = { title: "Scraper mandiri" };
export default async function ScraperDocs() {
  const scrapers = await getActiveScrapers();
  return <article className="prose"><h1>Scraper mandiri</h1><p className="lede">Sumber dari skrip yang terdaftar di Aomi. Bagian ini tetap dapat ditambah lewat upload di ruang admin.</p><div className="scraper-list">{scrapers.map(scraper => <div key={`${scraper.slug}-${scraper.version}`} className="scraper-row"><div><Link className="scraper-row__name" href={`/docs/${scraper.slug}`}>{scraper.meta.name}</Link><p className="small">{scraper.meta.description}</p></div><div className="scraper-row__meta"><code>/{scraper.slug}/{scraper.version}</code><span className="small">{scraper.endpoints.length} endpoint</span></div></div>)}</div><h2>Coba atau tambahkan sumber</h2><p><Link href="/scraper">Buka ruang Scraper</Link> untuk mencoba parameter dan melihat respons. <Link href="/docs/authoring">Panduan menulis scraper</Link> menjelaskan format client Node.js dan kontrak Aomi.</p><p>REST API utama memakai awalan <code>/api/v1</code> dan tersedia di <Link href="/docs">API Docs</Link>.</p></article>;
}
