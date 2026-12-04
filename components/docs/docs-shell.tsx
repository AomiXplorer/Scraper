"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { EndpointCategory } from "@/lib/rest-api/types";
import type { PublicUser } from "@/lib/accounts/types";
import { docsFilters, docsFilterUrl } from "@/lib/docs-filters";

interface ShellCategory extends EndpointCategory {
  count: number;
}

export interface DocsShellUser {
  user: PublicUser | null;
  isAdmin: boolean;
}

const NAV_ICONS: Record<string, ReactNode> = {
  dashboard: (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  ),
  profile: (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" />
    </svg>
  ),
  price: (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M20.5 12.3 12.3 20.5a2 2 0 0 1-2.8 0l-6-6a2 2 0 0 1-.6-1.6l.5-6.1a2 2 0 0 1 1.8-1.8l6.1-.5a2 2 0 0 1 1.6.6l6 6a2 2 0 0 1 0 2.8Z" />
      <circle cx="8.2" cy="8.2" r="1.4" />
    </svg>
  ),
  admin: (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  ),
  list: (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
    </svg>
  ),
};

export function DocsShell({
  categories,
  total,
  user,
  isAdmin,
  children,
}: {
  categories: ShellCategory[];
  total: number;
  user: PublicUser | null;
  isAdmin: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const params = useSearchParams();
  const [open, setOpen] = useState(false);
  const { category: activeCategory, q } = docsFilters(params.toString(), categories);
  const [term, setTerm] = useState(q);

  useEffect(() => setTerm(q), [q]);

  useEffect(() => {
    setOpen(false);
  }, [pathname, params]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const search = useMemo(
    () => (value: string) => {
      router.push(docsFilterUrl(pathname === "/docs" ? params.toString() : "", { q: value.trim() }));
    },
    [router, pathname, params]
  );

  const sidebar = (
    <nav className="aomi-docs__nav" aria-label="Navigasi dokumentasi">
      <div className="aomi-docs__brand">
        <Link href="/" className="aomi-docs__logo" aria-label="Beranda Aomi">
          <span className="aomi-docs__mark">A</span>
          <span>
            aomi<span className="aomi-docs__dot">.</span>
            <small>API Platform</small>
          </span>
        </Link>
        <button type="button" className="aomi-docs__close" aria-label="Tutup menu" onClick={() => setOpen(false)}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
      </div>

      <form
        className="aomi-docs__search"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          search(term);
        }}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          type="search"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="Cari endpoint, mis. tiktok"
          aria-label="Cari endpoint"
        />
      </form>

      <div className="aomi-docs__group">
        {user ? <>
        <Link href="/dashboard" className="aomi-docs__item" data-current={pathname === "/dashboard" || undefined}>
          {NAV_ICONS.dashboard}
          <span>Dashboard</span>
        </Link>
        <Link href="/dashboard#profil" className="aomi-docs__item">
          {NAV_ICONS.profile}
          <span>Profile</span>
        </Link>
        <Link href="/docs/pricing" className="aomi-docs__item" data-current={pathname === "/docs/pricing" || undefined}>
          {NAV_ICONS.price}
          <span>Harga &amp; paket</span>
          <em className="aomi-docs__tag">key</em>
        </Link>
        </> : null}
        {isAdmin ? (
          <Link href="/admin" className="aomi-docs__item" data-current={pathname?.startsWith("/admin") || undefined}>
            {NAV_ICONS.admin}
            <span>Admin Panel</span>
            <em className="aomi-docs__tag">admin</em>
          </Link>
        ) : null}
      </div>

      <p className="aomi-docs__label">Endpoint</p>
      <div className="aomi-docs__group">
        <Link href={docsFilterUrl(params.toString(), { category: "all" })} className="aomi-docs__item" aria-current={pathname === "/docs" && activeCategory === "all" ? "page" : undefined} data-current={pathname === "/docs" && activeCategory === "all" ? true : undefined}>
          {NAV_ICONS.list}
          <span>Semua endpoint</span>
          <em className="aomi-docs__count">{total}</em>
        </Link>
        {categories.map((category) => (
          <Link
            key={category.key}
            href={docsFilterUrl(params.toString(), { category: category.key })}
            className="aomi-docs__item"
            data-current={pathname === "/docs" && activeCategory === category.key ? true : undefined}
            aria-current={pathname === "/docs" && activeCategory === category.key ? "page" : undefined}
          >
            <span className="aomi-docs__bullet" aria-hidden="true" />
            <span>{category.title}</span>
            <em className="aomi-docs__count">{category.count}</em>
          </Link>
        ))}
      </div>

      <div className="aomi-docs__foot">
        {user ? (
          <div className="aomi-docs__who">
            <span className="aomi-docs__avatar" aria-hidden="true">{user.username.slice(0, 1).toUpperCase()}</span>
            <span>
              <strong>{user.username}</strong>
              <small>{user.role === "admin" ? "Admin" : user.role === "premium" ? "Premium plan" : "Free plan"}</small>
            </span>
          </div>
        ) : (
          <div className="aomi-docs__auth">
            <Link href="/login" className="aomi-docs__cta">Masuk</Link>
            <Link href="/register" className="aomi-docs__cta aomi-docs__cta--ghost">Daftar</Link>
          </div>
        )}
      </div>
    </nav>
  );

  return (
    <div className="aomi-docs">
      <header className="aomi-docs__top">
        <button type="button" className="aomi-docs__burger" aria-label="Buka menu" aria-expanded={open} onClick={() => setOpen(true)}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <Link href="/docs" className="aomi-docs__topbrand">
          aomi<span>.</span>
        </Link>
        <form
          className="aomi-docs__topsearch"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            search(term);
          }}
        >
          <input
            type="search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Cari endpoint"
            aria-label="Cari endpoint"
          />
        </form>
        <div className="aomi-docs__topactions">
          {user ? (
            <Link href="/dashboard" className="aomi-docs__chip">{user.username}</Link>
          ) : (
            <Link href="/login" className="aomi-docs__chip">Masuk</Link>
          )}
        </div>
      </header>

      <div className="aomi-docs__body">
        <aside className="aomi-docs__side" data-open={open}>
          {sidebar}
        </aside>
        {open ? <button type="button" className="aomi-docs__scrim" aria-label="Tutup menu" onClick={() => setOpen(false)} /> : null}
        <main id="main" className="aomi-docs__main">{children}</main>
      </div>
    </div>
  );
}
