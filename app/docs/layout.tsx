import type { Metadata } from "next";
import { Suspense } from "react";
import { DocsShell } from "@/components/docs/docs-shell";
import { CATEGORIES, getPublicEndpoints } from "@/lib/rest-api/public-catalog";
import { currentUser } from "@/lib/accounts/session";
import { isAdmin } from "@/lib/auth";
import "./docs-shell.css";
import "./rest-api.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "API Docs — Aomi",
  description: "Dokumentasi REST API Aomi: daftar endpoint, parameter, akses Free/Premium, dan playground yang bisa langsung dipakai.",
};

export default async function DocsLayout({ children }: { children: React.ReactNode }) {
  const [endpoints, user, admin] = await Promise.all([
    getPublicEndpoints().catch(() => []),
    currentUser().catch(() => null),
    isAdmin().catch(() => false),
  ]);

  const counts = new Map<string, number>();
  for (const endpoint of endpoints) counts.set(endpoint.category, (counts.get(endpoint.category) ?? 0) + 1);
  const categories = CATEGORIES.map((category) => ({ ...category, count: counts.get(category.key) ?? 0 }));

  return (
    <Suspense fallback={<div className="aomi-docs" />}>
      <DocsShell categories={categories} total={endpoints.length} user={user} isAdmin={admin}>
        {children}
      </DocsShell>
    </Suspense>
  );
}
