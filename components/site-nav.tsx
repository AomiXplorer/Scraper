import Image from "next/image";
import Link from "next/link";
import { LandingMotion } from "./landing-motion";

export function SiteNav({ current }: { current?: "docs" | "playground" | "home" }) {
  return (
    <header className="nav">
      <div className="container nav__inner">
        <Link href="/" className="nav__mark" aria-label="Beranda Aomi"><span className="nav__avatar"><Image src="/mascot/aomi.webp" alt="" width={42} height={65} /></span><span className="nav__word">Aomi<span className="nav__tag">anime & manga</span></span></Link>
        <nav className="nav__links" aria-label="Navigasi utama">
          <Link href="/" className={current === "home" ? "nav__link is-current" : "nav__link"}>Beranda</Link>
          <Link href="/docs" className={current === "docs" ? "nav__link is-current" : "nav__link"}>API Docs</Link>
          <Link href="/playground" className={current === "playground" ? "nav__link is-current" : "nav__link"}>Playground</Link>
        </nav>
        <div className="nav__actions">{current === "home" ? <LandingMotion /> : null}<Link href="/docs" className="key key--primary key--s nav__action">Jelajah</Link>
          <details className="nav__menu"><summary>Menu</summary><nav aria-label="Navigasi seluler"><Link href="/">Beranda</Link><Link href="/docs">API Docs</Link><Link href="/playground">Playground</Link><Link href="/#about">Tentang Aomi</Link><Link href="/admin">Admin</Link></nav></details>
        </div>
      </div>
    </header>
  );
}
