import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SiteNav } from "@/components/site-nav";
import { AdminDashboard } from "@/components/admin-dashboard";
import { isAdmin } from "@/lib/auth";
import "./admin.css";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  if (!(await isAdmin())) redirect("/login?next=/admin");
  return (
    <>
      <SiteNav />
      <main id="main"><div className="container admin-dashboard-shell"><h1>Ruang admin</h1><p className="lede">Tempat Aomi merapikan sumber, kunci akses, dan aktivitas.</p><AdminDashboard /></div></main>
    </>
  );
}
