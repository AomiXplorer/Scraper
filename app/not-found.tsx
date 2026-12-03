import Link from "next/link";
import { SiteNav } from "@/components/site-nav";

export default function NotFound() {
  return (
    <>
      <SiteNav />
      <main id="main">
        <div className="container" style={{ paddingBlock: "var(--section-gap-s)" }}>
          <h1 style={{ fontSize: "var(--text-section)" }}>No page at that address</h1>
          <p className="lede" style={{ margin: "var(--space-md) 0 var(--space-xl)" }}>
            Scraper paths look like /anilist/v1/home. Everything else lives in the docs.
          </p>
          <Link href="/docs" className="key key--primary">
            Open the docs
          </Link>
        </div>
      </main>
    </>
  );
}
