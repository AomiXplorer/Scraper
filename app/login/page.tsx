import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteNav } from "@/components/site-nav";
import { LoginPanel } from "@/components/auth/login-panel";
import { currentUser } from "@/lib/accounts/session";
import "../admin/admin.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Masuk — Aomi API", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const user = await currentUser().catch(() => null);
  if (user) redirect(user.role === "admin" ? "/admin" : "/dashboard");
  const { next } = await searchParams;

  return (
    <>
      <SiteNav />
      <main id="main" className="admin-entry">
        <div className="container admin-entry__grid">
          <div className="admin-entry__story">
            <h1>Ruang kreatif<br />Aomi.</h1>
            <p>Rapikan scraper, kelola akses, dan biarkan ide barumu tumbuh.</p>
            <figure className="admin-entry__mascot" aria-hidden="true"><div className="admin-entry__frame" /><Image src="/mascot/aomi-complete.webp" alt="" width={1024} height={1536} sizes="(max-width: 640px) 100px, 320px" priority /><figcaption>Aomi di sini. Kita lanjut?</figcaption></figure>
          </div>
          <LoginPanel siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ""} next={next} />
        </div>
      </main>
      <p className="container" style={{ textAlign: "center", paddingBottom: 32, fontSize: 13 }}>
        <Link href="/docs">Lihat API Docs</Link>
      </p>
    </>
  );
}
