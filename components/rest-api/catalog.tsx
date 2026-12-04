"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { EndpointDialog } from "./endpoint-dialog";
import type { PublicRestEndpoint } from "@/lib/rest-api/public-catalog";
import type { EndpointCategory } from "@/lib/rest-api/types";

export function RestCatalog({ endpoints, categories, initialCategory, initialEndpointId, initialQuery, base }: { endpoints: PublicRestEndpoint[]; categories: EndpointCategory[]; initialCategory?: string; initialEndpointId?: string; initialQuery?: string; base: string }) {
  const [query, setQuery] = useState(initialQuery || ""), [category, setCategory] = useState(initialCategory || "all");
  const [selected, setSelected] = useState<string | null>(initialEndpointId || null);
  const rail = useRef<HTMLDivElement>(null), search = useRef<HTMLInputElement>(null);
  useEffect(() => { setCategory(initialCategory || "all"); }, [initialCategory]);
  const counts = useMemo(() => new Map(categories.map(group => [group.key, endpoints.filter(endpoint => endpoint.category === group.key).length])), [categories, endpoints]);
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return endpoints.filter(endpoint => (category === "all" || endpoint.category === category) && (!term || [endpoint.name, endpoint.description, endpoint.path, ...endpoint.tags, categories.find(group => group.key === endpoint.category)?.title || ""].join(" ").toLowerCase().includes(term)));
  }, [endpoints, query, category, categories]);
  const active = endpoints.find(endpoint => endpoint.id === selected) || null;
  const candidates = active && filtered.some(endpoint => endpoint.id === active.id) ? filtered : endpoints;
  const select = (id: string | null) => {
    setSelected(id);
    const url = new URL(window.location.href); if (id) url.searchParams.set("e", id); else url.searchParams.delete("e");
    window.history.replaceState(window.history.state, "", url);
  };
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === "/" && !active && !(event.target as HTMLElement).closest("input,textarea,select,[contenteditable=true]")) { event.preventDefault(); search.current?.focus(); } };
    const pop = () => setSelected(new URL(window.location.href).searchParams.get("e"));
    window.addEventListener("keydown", key); window.addEventListener("popstate", pop);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("popstate", pop); };
  }, [active]);
  useEffect(() => {
    const item = rail.current?.querySelector<HTMLElement>(`[data-category="${category}"]`);
    if (item && rail.current) rail.current.scrollTo({ left: item.offsetLeft - rail.current.offsetLeft - (rail.current.clientWidth - item.clientWidth) / 2, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [category]);
  const slide = (direction: number) => rail.current?.scrollBy({ left: direction * rail.current.clientWidth * .75, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  return <div className="rest-catalog">
    <div className="rest-filters"><div><label htmlFor="rest-search">Cari fitur REST API <span className="rest-search-shortcut">/</span></label><input ref={search} className="input" id="rest-search" type="search" placeholder="Cari nama, endpoint, atau kategori…" value={query} onChange={event => setQuery(event.target.value)} /></div><div><label htmlFor="rest-category">Kategori</label><select className="select" id="rest-category" value={category} onChange={event => setCategory(event.target.value)}><option value="all">Semua kategori</option>{categories.map(item => <option key={item.key} value={item.key}>{item.title} ({counts.get(item.key)})</option>)}</select></div></div>
    <div className="rest-category-browser"><button type="button" className="rest-icon-button" aria-label="Geser kategori ke kiri" onClick={() => slide(-1)}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m14 5-7 7 7 7" /></svg></button><div className="rest-category-rail" ref={rail} role="group" aria-label="Filter kategori">{[{ key: "all", title: "Semua" }, ...categories].map(group => <button key={group.key} type="button" data-category={group.key} aria-pressed={category === group.key} onClick={() => setCategory(group.key)}>{group.title}<span>{group.key === "all" ? endpoints.length : counts.get(group.key)}</span></button>)}</div><button type="button" className="rest-icon-button" aria-label="Geser kategori ke kanan" onClick={() => slide(1)}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m10 5 7 7-7 7" /></svg></button></div>
    <div className="rest-results"><p role="status">{filtered.length} endpoint ditemukan</p><span>Klik fitur untuk mencoba API</span></div>
    {categories.map(group => { const items = filtered.filter(endpoint => endpoint.category === group.key); if (!items.length) return null; return <section className="rest-category" key={group.key} aria-labelledby={`category-${group.key}`}><div className="rest-category__heading"><h2 id={`category-${group.key}`}>{group.title}</h2><span>{items.length} endpoint</span></div><p>{group.description}</p><div className="rest-endpoints">{items.map(endpoint => <Link prefetch={false} className="rest-endpoint-row" href={`/docs/rest/${endpoint.id}`} key={endpoint.id} onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return; event.preventDefault(); select(endpoint.id); }}><div className="rest-endpoint-row__title"><span className="rest-method">GET / POST</span><strong>{endpoint.name}</strong>{!endpoint.configured ? <span className="rest-pending">Belum tersedia</span> : null}<span className="rest-row-open" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="m9 5 7 7-7 7" /></svg></span></div><code>{endpoint.path}</code><p>{endpoint.description}</p><span className="rest-endpoint-row__action">Buka & coba API <span>{endpoint.params.length ? `${endpoint.params.length} parameter` : "Tanpa parameter"}</span></span></Link>)}</div></section>; })}
    {!filtered.length ? <div className="notice"><p>Belum ada yang cocok dengan pencarianmu.</p><button className="key key--ghost key--s" type="button" onClick={() => { setQuery(""); setCategory("all"); }}>Tampilkan semua</button></div> : null}
    {active ? <EndpointDialog endpoint={active} items={candidates} base={base} onSelect={select} onClose={() => select(null)} /> : null}
  </div>;
}
