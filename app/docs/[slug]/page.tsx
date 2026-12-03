import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CopyButton } from "@/components/copy-button";
import { getActiveScrapers, getScraper } from "@/lib/registry";

export const revalidate = 0;

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const scraper = await getScraper(slug, "v1");
  if (!scraper) return { title: "Scraper not found" };
  return {
    title: `${scraper.meta.name} ${scraper.version}`,
    description: scraper.meta.description,
  };
}

export default async function ScraperPage({ params }: PageProps) {
  const { slug } = await params;
  const scrapers = await getActiveScrapers();
  const registered = scrapers.find((item) => item.slug === slug);
  const version = registered?.version ?? "v1";
  const scraper = await getScraper(slug, version);

  if (!scraper || !scraper.active) notFound();

  const base = `https://scraper.aznime.com/${scraper.slug}/${scraper.version}`;

  return (
    <article className="prose">
      <h1 style={{ fontSize: "var(--text-display-s)" }}>{scraper.meta.name}</h1>
      <p className="lede" style={{ marginTop: "var(--space-md)" }}>
        {scraper.meta.description}
      </p>
      <p className="small" style={{ marginTop: "var(--space-sm)" }}>
        {scraper.origin === "repo" ? "Bundled with the deployment" : "Registered from storage"}
      </p>

      <div className="stat-row" style={{ marginTop: "var(--space-lg)" }}>
        <span>
          base <strong className="mono">/{scraper.slug}/{scraper.version}</strong>
        </span>
        <span>
          <strong>{scraper.endpoints.length}</strong> endpoints
        </span>
        {scraper.meta.source ? (
          <span>
            source <a href={scraper.meta.source}>{scraper.meta.source.replace(/^https?:\/\//, "")}</a>
          </span>
        ) : null}
      </div>

      {scraper.endpoints.map((endpoint) => {
        const url = `${base}${endpoint.path}`;
        const queryExample = (endpoint.params ?? [])
          .filter((param) => param.in === "query" && param.example)
          .map((param) => `${param.name}=${encodeURIComponent(param.example ?? "")}`)
          .join("&");
        const exampleUrl = queryExample ? `${url}?${queryExample}` : url;

        return (
          <section className="endpoint" id={endpoint.id} key={endpoint.id}>
            <div className="endpoint__head">
              <span className="chip chip--accent">{endpoint.method}</span>
              <span className="endpoint__path">{endpoint.path}</span>
              <span className="small">{endpoint.cacheSeconds ?? 60}s cache</span>
            </div>
            <h2 style={{ marginTop: "var(--space-sm)" }}>{endpoint.title}</h2>
            <p>{endpoint.description}</p>

            {endpoint.params && endpoint.params.length > 0 ? (
              <table className="table">
                <thead>
                  <tr>
                    <th>Parameter</th>
                    <th>In</th>
                    <th>Type</th>
                    <th>Description</th>
                  </tr>
                </thead>
                <tbody>
                  {endpoint.params.map((param) => (
                    <tr key={param.name}>
                      <td>
                        <span className="mono">{param.name}</span>
                        {param.required ? <span className="chip chip--accent" style={{ marginLeft: 8 }}>required</span> : null}
                      </td>
                      <td>{param.in}</td>
                      <td>{param.type ?? "string"}</td>
                      <td>
                        {param.description}
                        {param.example ? (
                          <>
                            {" "}
                            Example <code>{param.example}</code>.
                          </>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="small">No parameters.</p>
            )}

            <div className="code-head" style={{ marginTop: "var(--space-lg)" }}>
              <span className="label">shell</span>
              <CopyButton value={`curl "${exampleUrl}"`} />
            </div>
            <pre className="code-block">{`curl "${exampleUrl}"`}</pre>

            <div className="code-head">
              <span className="label">javascript</span>
              <CopyButton value={`const response = await fetch("${exampleUrl}");\nconst payload = await response.json();\nif (!payload.success) throw new Error(payload.error.code);\nconsole.log(payload.data);`} />
            </div>
            <pre className="code-block">{`const response = await fetch("${exampleUrl}");
const payload = await response.json();
if (!payload.success) throw new Error(payload.error.code);
console.log(payload.data);`}</pre>

            {endpoint.sample ? (
              <>
                <p className="label" style={{ marginTop: "var(--space-lg)" }}>
                  Response shape, abbreviated
                </p>
                <pre className="code-block">{JSON.stringify(endpoint.sample, null, 2)}</pre>
                <p className="small">
                  Field names and types as the handler returns them. For live values, run the endpoint in
                  the <Link href={`/playground?scraper=${scraper.slug}&endpoint=${endpoint.id}`}>playground</Link>.
                </p>
              </>
            ) : null}
          </section>
        );
      })}
    </article>
  );
}
