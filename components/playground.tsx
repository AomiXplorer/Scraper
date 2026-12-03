"use client";

import { useEffect, useMemo, useState } from "react";
import { JsonView } from "@/components/json-view";
import { CopyButton } from "@/components/copy-button";

export interface PlaygroundParam {
  name: string;
  in: "query" | "path";
  required?: boolean;
  type?: string;
  description: string;
  example?: string;
  default?: string;
}

export interface PlaygroundEndpoint {
  id: string;
  title: string;
  description: string;
  method: string;
  path: string;
  cacheSeconds?: number;
  params: PlaygroundParam[];
}

export interface PlaygroundScraper {
  slug: string;
  version: string;
  name: string;
  endpoints: PlaygroundEndpoint[];
}

interface RunState {
  status: number | null;
  statusText: string;
  ms: number;
  bytes: number;
  cache: string;
  remaining: string;
  body: unknown;
  error: string | null;
}

export function Playground({
  scrapers,
  initialScraper,
  initialEndpoint,
}: {
  scrapers: PlaygroundScraper[];
  initialScraper?: string;
  initialEndpoint?: string;
}) {
  const firstScraper = scrapers.find((item) => item.slug === initialScraper) ?? scrapers[0];
  const [scraperSlug, setScraperSlug] = useState(firstScraper?.slug ?? "");
  const scraper = scrapers.find((item) => item.slug === scraperSlug) ?? firstScraper;
  const [endpointId, setEndpointId] = useState(
    scraper?.endpoints.find((item) => item.id === initialEndpoint)?.id ?? scraper?.endpoints[0]?.id ?? ""
  );
  const endpoint = scraper?.endpoints.find((item) => item.id === endpointId) ?? scraper?.endpoints[0];
  const [values, setValues] = useState<Record<string, string>>({});
  const [origin, setOrigin] = useState("");
  const [run, setRun] = useState<RunState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const url = useMemo(() => {
    if (!scraper || !endpoint) return "";
    let path = endpoint.path;
    for (const param of endpoint.params) {
      if (param.in !== "path") continue;
      const value = values[param.name] ?? param.example ?? "";
      path = path.replace(`:${param.name}`, encodeURIComponent(value || `:${param.name}`));
    }
    const query = endpoint.params
      .filter((param) => param.in === "query")
      .map((param) => {
        const value = values[param.name] ?? param.default ?? param.example ?? "";
        return value ? `${param.name}=${encodeURIComponent(value)}` : "";
      })
      .filter(Boolean)
      .join("&");
    return `${origin}/${scraper.slug}/${scraper.version}${path}${query ? `?${query}` : ""}`;
  }, [scraper, endpoint, values, origin]);

  async function execute() {
    if (!url) return;
    setBusy(true);
    const started = performance.now();
    try {
      const response = await fetch(url, { headers: { accept: "application/json" } });
      const text = await response.text();
      const ms = Math.round(performance.now() - started);
      let body: unknown = text;
      try {
        body = JSON.parse(text);
      } catch {
        body = text;
      }
      setRun({
        status: response.status,
        statusText: response.statusText,
        ms,
        bytes: new Blob([text]).size,
        cache: response.headers.get("x-cache") ?? "-",
        remaining: response.headers.get("x-ratelimit-remaining") ?? "-",
        body,
        error: null,
      });
    } catch (error) {
      setRun({
        status: null,
        statusText: "",
        ms: Math.round(performance.now() - started),
        bytes: 0,
        cache: "-",
        remaining: "-",
        body: null,
        error: (error as Error).message,
      });
    } finally {
      setBusy(false);
    }
  }

  if (!scraper || !endpoint) {
    return <p className="notice notice--error">No scraper is active on this deployment yet.</p>;
  }

  return (
    <div className="play">
      <div className="panel stack">
        <div>
          <label className="field-label" htmlFor="scraper">
            Scraper
          </label>
          <select
            id="scraper"
            className="select"
            value={scraper.slug}
            onChange={(event) => {
              const next = scrapers.find((item) => item.slug === event.target.value);
              setScraperSlug(event.target.value);
              setEndpointId(next?.endpoints[0]?.id ?? "");
              setValues({});
              setRun(null);
            }}
          >
            {scrapers.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.name} {item.version}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="field-label" htmlFor="endpoint">
            Endpoint
          </label>
          <select
            id="endpoint"
            className="select"
            value={endpoint.id}
            onChange={(event) => {
              setEndpointId(event.target.value);
              setValues({});
              setRun(null);
            }}
          >
            {scraper.endpoints.map((item) => (
              <option key={item.id} value={item.id}>
                {item.path} · {item.title}
              </option>
            ))}
          </select>
          <p className="small" style={{ marginTop: 6 }}>
            {endpoint.description}
          </p>
        </div>

        {endpoint.params.length > 0 ? (
          <div className="stack">
            {endpoint.params.map((param) => (
              <div key={param.name}>
                <label className="field-label" htmlFor={`param-${param.name}`}>
                  {param.name}
                  {param.required ? " (required)" : ""} · {param.in}
                </label>
                <input
                  id={`param-${param.name}`}
                  className="input"
                  value={values[param.name] ?? ""}
                  placeholder={param.example ?? param.default ?? ""}
                  onChange={(event) => setValues({ ...values, [param.name]: event.target.value })}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void execute();
                  }}
                />
                <p className="small" style={{ marginTop: 4 }}>
                  {param.description}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="small">This endpoint takes no parameters.</p>
        )}

        <div>
          <button type="button" className="key key--primary" onClick={execute} disabled={busy}>
            {busy ? "Running" : "Run request"}
          </button>
        </div>

        <div>
          <div className="code-head">
            <span className="label">request</span>
            <CopyButton value={url} label="Copy endpoint" />
          </div>
          <pre className="code-block" style={{ fontSize: 12 }}>{`GET ${url}`}</pre>
        </div>
      </div>

      <div className="panel" style={{ minWidth: 0 }}>
        <div className="code-head">
          <span className="label">response</span>
          {run?.body ? <CopyButton value={JSON.stringify(run.body, null, 2)} label="Copy JSON" /> : null}
        </div>

        <div className="stat-row">
          <span>
            status <strong>{run ? (run.status ?? "failed") : "not run"}</strong>
          </span>
          <span>
            time <strong>{run ? `${run.ms} ms` : "-"}</strong>
          </span>
          <span>
            size <strong>{run ? `${run.bytes} B` : "-"}</strong>
          </span>
          <span>
            cache <strong>{run?.cache ?? "-"}</strong>
          </span>
          <span>
            left <strong>{run?.remaining ?? "-"}</strong>
          </span>
        </div>

        <div className="play__out">
          {run?.error ? (
            <p className="notice notice--error">{run.error}</p>
          ) : run ? (
            <div className="graphite play__code">
              <JsonView value={run.body} maxHeight={520} />
            </div>
          ) : (
            <p className="small">
              Pick an endpoint, fill what it asks for, run it. The request goes to this deployment, not to
              a stored sample.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
