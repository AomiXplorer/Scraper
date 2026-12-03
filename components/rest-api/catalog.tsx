"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { PublicRestEndpoint } from "@/lib/rest-api/public-catalog";
import type { EndpointCategory } from "@/lib/rest-api/types";

export function RestCatalog({ endpoints, categories, initialCategory }: { endpoints: PublicRestEndpoint[]; categories: EndpointCategory[]; initialCategory?: string }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState(initialCategory || "all");
  useEffect(() => { setCategory(initialCategory || "all"); }, [initialCategory]);
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return endpoints.filter(endpoint => (category === "all" || endpoint.category === category) && (!term || [endpoint.name, endpoint.description, endpoint.path, ...endpoint.tags].join(" ").toLowerCase().includes(term)));
  }, [endpoints, query, category]);
  return <div className="rest-catalog">
    <div className="rest-filters">
      <div><label htmlFor="rest-search">Cari fitur REST API</label><input className="input" id="rest-search" type="search" placeholder="YouTube, AI, gempa…" value={query} onChange={event => setQuery(event.target.value)} /></div>
      <div><label htmlFor="rest-category">Kategori</label><select className="select" id="rest-category" value={category} onChange={event => setCategory(event.target.value)}><option value="all">Semua kategori</option>{categories.map(item => <option key={item.key} value={item.key}>{item.title} ({endpoints.filter(endpoint => endpoint.category === item.key).length})</option>)}</select></div>
    </div>
    <p className="rest-results" role="status">{filtered.length} endpoint ditemukan</p>
    {categories.map(group => {
      const items = filtered.filter(endpoint => endpoint.category === group.key);
      if (!items.length) return null;
      return <section className="rest-category" key={group.key} aria-labelledby={`category-${group.key}`}><div className="rest-category__heading"><h2 id={`category-${group.key}`}>{group.title}</h2><span>{items.length} endpoint</span></div><p>{group.description}</p>
        <div className="rest-endpoints">{items.map(endpoint => <Link className="rest-endpoint-row" href={`/docs/rest/${endpoint.id}`} key={endpoint.id}><div className="rest-endpoint-row__title"><span className="rest-method">GET</span><strong>{endpoint.name}</strong>{!endpoint.configured ? <span className="rest-pending">Belum tersedia</span> : null}</div><code>{endpoint.path}</code><p>{endpoint.description}</p><span className="rest-endpoint-row__action">Dokumentasi & coba API</span></Link>)}</div>
      </section>;
    })}
    {!filtered.length ? <div className="notice"><p>Belum ada yang cocok dengan pencarianmu.</p><button className="key key--ghost key--s" type="button" onClick={() => { setQuery(""); setCategory("all"); }}>Tampilkan semua</button></div> : null}
  </div>;
}
