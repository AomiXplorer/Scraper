import Link from "next/link";

export function SiteNav({ current }: { current?: "docs" | "playground" | "home" }) {
  return (
    <header className="nav">
      <div className="container nav__inner">
        <Link href="/" className="nav__mark" aria-label="Scraper.Aznime.com home">
          <span className="nav__word">Scraper</span>
          <span className="nav__domain">scraper.aznime.com</span>
        </Link>
        <nav className="nav__links" aria-label="Main">
          <Link href="/docs" className={current === "docs" ? "nav__link is-current" : "nav__link"}>
            Docs
          </Link>
          <Link href="/playground" className={current === "playground" ? "nav__link is-current" : "nav__link"}>
            Playground
          </Link>
          <Link href="/docs/integration/whatsapp" className="nav__link hide-sm">
            WhatsApp bot
          </Link>
        </nav>
        <Link href="/playground" className="key key--primary key--s nav__action">
          <span className="hide-sm">Try an endpoint</span>
          <span className="show-sm">Try it</span>
        </Link>
      </div>
    </header>
  );
}
