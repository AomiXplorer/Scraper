import type { Metadata } from "next";
import Image from "next/image";
import { SiteNav } from "@/components/site-nav";
import { AdminLogin } from "@/components/admin-login";
import { AdminDashboard } from "@/components/admin-dashboard";
import { adminConfigured, isAdmin } from "@/lib/auth";
import "./admin.css";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const signedIn = await isAdmin();
  return (
    <>
      <SiteNav />
      {signedIn ? <main id="main"><div className="container admin-dashboard-shell"><h1>Ruang admin</h1><p className="lede">Tempat Aomi merapikan sumber, kunci akses, dan aktivitas.</p><AdminDashboard /></div></main> : <main id="main" className="admin-entry">
        <div className="container admin-entry__grid">
          <div className="admin-entry__story">
            <h1>Ruang kreatif<br />Aomi.</h1>
            <p>Rapikan scraper, kelola akses, dan biarkan ide barumu tumbuh.</p>
            <figure className="admin-entry__mascot" aria-hidden="true"><div className="admin-entry__frame" /><Image src="/mascot/aomi-complete.webp" alt="" width={1024} height={1536} sizes="(max-width: 640px) 100px, 320px" priority /><figcaption>Aomi di sini. Kita lanjut?</figcaption></figure>
          </div>
          <AdminLogin configured={adminConfigured()} siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ""} />
        </div>
      </main>}
    </>
  );
}
