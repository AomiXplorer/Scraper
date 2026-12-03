import type { Metadata } from "next";
import { SiteNav } from "@/components/site-nav";
import { AdminLogin } from "@/components/admin-login";
import { AdminDashboard } from "@/components/admin-dashboard";
import { adminConfigured, isAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const [signedIn, configured] = await Promise.all([isAdmin(), Promise.resolve(adminConfigured())]);

  return (
    <>
      <SiteNav />
      <main id="main">
        <div className="container" style={{ paddingBlock: "var(--space-2xl) var(--section-gap-s)" }}>
          <h1 style={{ fontSize: "var(--text-section)" }}>Ruang admin</h1>
          <p className="lede" style={{ margin: "var(--space-md) 0 var(--space-2xl)" }}>
            Tempat Aomi merapikan sumber, kunci akses, dan aktivitas.
          </p>
          {signedIn ? <AdminDashboard /> : <AdminLogin configured={configured} />}
        </div>
      </main>
    </>
  );
}
