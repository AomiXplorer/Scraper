"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { PublicRestEndpoint } from "@/lib/rest-api/public-catalog";
import type { EndpointCategory } from "@/lib/rest-api/types";

function AccessBadge({ endpoint }: { endpoint: PublicRestEndpoint }) {
  if (!endpoint.enabled) return <span className="badge badge--disabled">Nonaktif</span>;
  if (endpoint.access === "premium") return <span className="badge badge--premium">Premium</span>;
  if (endpoint.access === "limited") return <span className="badge badge--limited">Limited</span>;
  return <span className="badge badge--free">Free</span>;
}

function CopyUrl({ path }: { path: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="docs-card__copy"
      onClick={async (event) => {
        event.preventDefault();
        event.stopPropagation();
        const absolute = typeof window === "undefined" ? path : `${window.location.origin}${path}`;
        try {
          await navigator.clipboard.writeText(absolute);
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {
          window.prompt("Salin URL endpoint", absolute);
        }
      }}
    >
      {copied ? "Tersalin" : "Copy URL"}
    </button>
  );
}

export function EndpointCatalog({
  endpoints,
  categories,
  initialQuery = "",
  initialCategory = "all",
}: {
  endpoints: PublicRestEndpoint[];
  categories: EndpointCategory[];
  initialQuery?: string;
  initialCategory?: string;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState(initialCategory);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const endpoint of endpoints) map.set(endpoint.category, (map.get(endpoint.category) ?? 0) + 1);
    return map;
  }, [endpoints]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return endpoints.filter((endpoint) => {
      if (category !== "all" && endpoint.category !== category) return false;
      if (!term) return true;
      const haystack = [endpoint.name, endpoint.path, endpoint.description, endpoint.tags.join(" "), categories.find((item) => item.key === endpoint.category)?.title ?? ""]
        .join(" ")
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [endpoints, query, category, categories]);

  const grouped = categories
    .map((group) => ({ group, items: filtered.filter((endpoint) => endpoint.category === group.key) }))
    .filter((entry) => entry.items.length > 0);

  return (
    <div>
      <header>
        <nav className="aomi-docs__crumbs" aria-label="Breadcrumb">
          <Link href="/docs">Docs</Link>
          <span aria-hidden="true">/</span>
          <span>Semua endpoint</span>
        </nav>
        <h1>Semua endpoint</h1>
        <p className="aomi-docs__lede">
          {endpoints.length} endpoint REST API Aomi dalam satu daftar. Cari berdasarkan nama atau path, salin URL request,
          atau buka dokumentasi tiap endpoint. Endpoint Free bisa dicoba langsung; endpoint Premium butuh Premium API Key.
        </p>
      </header>

      <div className="docs-toolbar">
        <label htmlFor="docs-search" className="visually-hidden">
          Cari nama, path, atau deskripsi
        </label>
        <input
          id="docs-search"
          className="input"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Cari nama, path, atau deskripsi"
          style={{ flex: "1 1 260px", minHeight: 44 }}
        />
        <p className="docs-toolbar__count">
          <strong>{filtered.length}</strong> endpoint
        </p>
      </div>

      <div className="docs-pills" role="group" aria-label="Filter kategori">
        <button type="button" className="docs-pill" data-active={category === "all"} onClick={() => setCategory("all")}>
          Semua <span>{endpoints.length}</span>
        </button>
        {categories.map((item) => (
          <button key={item.key} type="button" className="docs-pill" data-active={category === item.key} onClick={() => setCategory(item.key)}>
            {item.title} <span>{counts.get(item.key) ?? 0}</span>
          </button>
        ))}
      </div>

      {grouped.map(({ group, items }) => (
        <section className="docs-group" key={group.key} aria-labelledby={`group-${group.key}`}>
          <div className="docs-group__head">
            <h2 id={`group-${group.key}`}>{group.title}</h2>
            <span>{items.length} endpoint</span>
          </div>
          <p>{group.description}</p>
          <div className="docs-cards">
            {items.map((endpoint) => (
              <Link key={endpoint.id} href={`/docs/rest/${endpoint.id}`} className="docs-card" prefetch={false}>
                <div className="docs-card__top">
                  <span className="badge badge--method">{endpoint.method}</span>
                  <AccessBadge endpoint={endpoint} />
                  <h3>{endpoint.name}</h3>
                </div>
                <code>{endpoint.path}</code>
                <p>{endpoint.description}</p>
                <div className="docs-card__foot">
                  <CopyUrl path={endpoint.path} />
                  <span className="play-hint">{endpoint.params.length ? `${endpoint.params.length} parameter` : "Tanpa parameter"}</span>
                  <span className="play-hint" style={{ marginLeft: "auto" }}>Buka docs →</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ))}

      {grouped.length === 0 ? (
        <div className="docs-empty">
          <h2>Tidak ada yang cocok</h2>
          <p>Coba kata kunci lain, atau tampilkan semua endpoint.</p>
          <button type="button" className="play-ghost" onClick={() => { setQuery(""); setCategory("all"); }}>
            Tampilkan semua
          </button>
        </div>
      ) : null}
    </div>
  );
}
