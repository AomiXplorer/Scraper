import Image from "next/image";
import Link from "next/link";

export function SiteNav({ current }: { current?: "docs" | "playground" | "scraper" | "home" }) {
  return (
    <header className="nav">
      <div className="container nav__inner">
        <Link href="/" className="nav__mark" aria-label="Beranda Aomi"><span className="nav__avatar"><Image src="/mascot/aomi.webp" alt="" width={42} height={65} /></span><span className="nav__word">Aomi<span className="nav__tag">REST API & Scraper</span></span></Link>
        <nav className="nav__links" aria-label="Navigasi utama">
          <Link href="/" className={current === "home" ? "nav__link is-current" : "nav__link"}>Beranda</Link>
          <Link href="/docs" className={current === "docs" ? "nav__link is-current" : "nav__link"}>API Docs</Link>
          <Link href="/scraper" className={current === "playground" || current === "scraper" ? "nav__link is-current" : "nav__link"}>Scraper</Link>
        </nav>
        <div className="nav__actions"><Link href="/docs" className="key key--primary key--s nav__action">Jelajah</Link>
          <details className="nav__menu"><summary>Menu</summary><nav aria-label="Navigasi seluler"><Link href="/">Beranda</Link><Link href="/docs">API Docs</Link><Link href="/scraper">Scraper</Link><Link href="/#about">Tentang Aomi</Link><Link href="/admin">Admin</Link></nav></details>
        </div>
      </div>
    </header>
  );
}
