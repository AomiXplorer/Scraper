"use client";

import Link from "next/link";
import { useRef } from "react";

export function SiteMenu() {
  const details = useRef<HTMLDetailsElement>(null);
  return <details ref={details} className="nav__menu" onKeyDown={event => {
    if (event.key === "Escape" && details.current?.open) {
      details.current.open = false; details.current.querySelector("summary")?.focus();
    }
  }}><summary>Menu</summary><nav aria-label="Navigasi seluler" onClick={event => {
    if ((event.target as Element).closest("a") && details.current) details.current.open = false;
  }}><Link href="/">Beranda</Link><Link href="/docs">API Docs</Link><Link href="/scraper">Scraper</Link><Link href="/#about">Tentang Aomi</Link><Link href="/login">Login</Link></nav></details>;
}
