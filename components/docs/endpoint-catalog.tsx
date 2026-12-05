"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { docsFilters, docsFilterUrl } from "@/lib/docs-filters";
import type { PublicRestEndpoint } from "@/lib/rest-api/public-catalog";
import { useAccountKey, type PlaygroundKey } from "./use-account-key";
import { AccountKeySelector } from "./account-key-selector";
import { requestExample } from "@/lib/request-example";
import type { EndpointCategory } from "@/lib/rest-api/types";

function AccessBadge({ endpoint }: { endpoint: PublicRestEndpoint }) {
  if (!endpoint.enabled) return <span className="badge badge--disabled">Nonaktif</span>;
  if (endpoint.access === "premium") return <span className="badge badge--premium">Premium</span>;
  if (endpoint.access === "limited") return <span className="badge badge--limited">Limited</span>;
  return <span className="badge badge--free">Free</span>;
}

function CopyUrl({ endpoint, apiKey }: { endpoint: PublicRestEndpoint; apiKey: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="docs-card__copy"
      onClick={async (event) => {
        event.preventDefault();
        event.stopPropagation();
        const values = Object.fromEntries(endpoint.params.map(param => [param.name, param.example]));
        const url = requestExample(endpoint, endpoint.method === "POST" ? "POST" : "GET", values, window.location.origin, apiKey).shareUrl;
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {
          window.prompt("Salin URL endpoint + API key", url);
        }
      }}
    >
      {copied ? "Tersalin" : "Salin path"}
    </button>
  );
}

export function EndpointCatalog({
  endpoints,
  categories,
  userKeys = [],
  signedIn = false,
}: {
  endpoints: PublicRestEndpoint[];
  categories: EndpointCategory[];
  userKeys?: PlaygroundKey[];
  signedIn?: boolean;
}) {
  const account = useAccountKey(userKeys, signedIn);
  const params = useSearchParams();
  const { category, q } = docsFilters(params.toString(), categories);
  const [query, setQuery] = useState(q);
  useEffect(() => setQuery(q), [q]);

  function selectCategory(value: string) {
    window.history.pushState(null, "", docsFilterUrl(window.location.search, { category: value }));
  }

  const categoryTitle = categories.find(item => item.key === category)?.title ?? "Semua endpoint";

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
          <span>{categoryTitle}</span>
        </nav>
        <h1>{categoryTitle}</h1>
        <p className="aomi-docs__lede">
          {endpoints.length} endpoint REST API Aomi dalam satu daftar. Cari berdasarkan nama atau path, salin path request,
          atau buka dokumentasi tiap endpoint. Endpoint Free bisa dicoba langsung; endpoint Premium butuh Premium API Key.
        </p>
      </header>

      {signedIn ? <div className="play-form docs-catalog-key"><AccountKeySelector state={account} prefix="catalog" /><p className="play-hint">Salin path menyertakan URL lengkap dan API key yang dipilih.</p></div> : null}
      <div className="docs-toolbar">
        <label htmlFor="docs-search" className="visually-hidden">
          Cari nama, path, atau deskripsi
        </label>
        <input
          id="docs-search"
          className="input"
          type="search"
          value={query}
          maxLength={120}
          onChange={(event) => {
            setQuery(event.target.value);
            window.history.replaceState(null, "", docsFilterUrl(window.location.search, { q: event.target.value }));
          }}
          placeholder="Cari nama, path, atau deskripsi"
          style={{ flex: "1 1 260px", minHeight: 44 }}
        />
        <p className="docs-toolbar__count">
          <strong>{filtered.length}</strong> endpoint
        </p>
      </div>

      <div className="docs-pills" role="group" aria-label="Filter kategori">
        <button type="button" className="docs-pill" data-active={category === "all"} aria-pressed={category === "all"} onClick={() => selectCategory("all")}>
          Semua <span>{endpoints.length}</span>
        </button>
        {categories.map((item) => (
          <button key={item.key} type="button" className="docs-pill" data-active={category === item.key} aria-pressed={category === item.key} onClick={() => selectCategory(item.key)}>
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
                  <CopyUrl endpoint={endpoint} apiKey={account.activeKey} />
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
          <button type="button" className="play-ghost" onClick={() => { setQuery(""); window.history.pushState(null, "", docsFilterUrl(window.location.search, { category: "all", q: "" })); }}>
            Tampilkan semua
          </button>
        </div>
      ) : null}
    </div>
  );
}
