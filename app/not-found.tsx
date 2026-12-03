import Link from "next/link";
import { SiteNav } from "@/components/site-nav";

export default function NotFound() {
  return (
    <>
      <SiteNav />
      <main id="main">
        <div className="container" style={{ paddingBlock: "var(--section-gap-s)" }}>
          <h1 style={{ fontSize: "var(--text-section)" }}>Halaman ini tersesat.</h1>
          <p className="lede" style={{ margin: "var(--space-md) 0 var(--space-xl)" }}>
            Aomi belum menemukan halaman ini. Coba kembali lewat catatan di API Docs.
          </p>
          <Link href="/docs" className="key key--primary">
            Buka API Docs
          </Link>
        </div>
      </main>
    </>
  );
}
