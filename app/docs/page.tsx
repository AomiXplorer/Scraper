import Link from "next/link";
import type { Metadata } from "next";
import { CopyButton } from "@/components/copy-button";
import { getActiveScrapers } from "@/lib/registry";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Documentation" };

const CURL = `curl https://scraper.aznime.com/anilist/v1/home`;

export default async function DocsOverview() {
  const scrapers = await getActiveScrapers();
  const endpointCount = scrapers.reduce((total, scraper) => total + scraper.endpoints.length, 0);

  return (
    <article className="prose">
      <h1 style={{ fontSize: "var(--text-display-s)" }}>Documentation</h1>
      <p className="lede" style={{ marginTop: "var(--space-md)" }}>
        Every scraper registered here becomes a versioned REST API. This page is the contract: how to
        call it, what comes back, and how a new scraper gets in.
      </p>

      <div className="stat-row" style={{ marginTop: "var(--space-xl)" }}>
        <span>
          <strong>{scrapers.length}</strong> scrapers
        </span>
        <span>
          <strong>{endpointCount}</strong> endpoints
        </span>
        <span>
          base URL <strong>https://scraper.aznime.com</strong>
        </span>
      </div>

      <h2>First request</h2>
      <div className="code-head">
        <span className="label">shell</span>
        <CopyButton value={CURL} />
      </div>
      <pre className="code-block">{CURL}</pre>
      <p>
        The path is always <code>/&lt;scraper&gt;/&lt;version&gt;/&lt;endpoint&gt;</code>. Nothing else
        goes in the URL except the parameters the endpoint documents.
      </p>

      <h2>The envelope</h2>
      <p>
        A successful call returns <code>success: true</code>, the source and version, the endpoint id,
        the data, and a <code>meta</code> block with the cache state, the time taken and a request id.
        An error returns <code>success: false</code> and an <code>error</code> object with a code you
        can branch on.
      </p>
      <pre className="code-block">{`{
  "success": true,
  "source": "anilist",
  "version": "v1",
  "endpoint": "search",
  "data": { "total": 5000, "results": [] },
  "message": "Success",
  "meta": { "cached": false, "tookMs": 84, "generatedAt": "2026-12-03T09:20:00.000Z", "requestId": "k3f9a1c2" }
}`}</pre>

      <h2>Scrapers</h2>
      <p>Each one has its own reference page, generated from the scraper file itself.</p>
      <div className="scraper-list">
        {scrapers.map((scraper) => (
          <div key={`${scraper.slug}-${scraper.version}`} className="scraper-row">
            <div>
              <Link href={`/docs/${scraper.slug}`} className="scraper-row__name">
                {scraper.meta.name}
              </Link>
              <p className="small">{scraper.meta.description}</p>
            </div>
            <div className="scraper-row__meta">
              <span className="mono">/{scraper.slug}/{scraper.version}</span>
              <span className="small">{scraper.endpoints.length} endpoints</span>
            </div>
          </div>
        ))}
      </div>

      <h2>Next</h2>
      <ul>
        <li>
          <Link href="/docs/authentication">Authentication</Link> for keys and rate limits.
        </li>
        <li>
          <Link href="/docs/errors">Errors</Link> for every code the API returns.
        </li>
        <li>
          <Link href="/docs/integration/whatsapp">WhatsApp bot</Link> for the CommonJS client.
        </li>
        <li>
          <Link href="/docs/authoring">Writing a scraper</Link> for the adapter contract.
        </li>
      </ul>
    </article>
  );
}
