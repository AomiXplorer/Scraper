import { currentSession } from "@/lib/accounts/session";
import { apiKeys } from "@/lib/accounts/store";
import { derivedKeyStatus, hasPremiumRole, viewKey } from "@/lib/accounts/types";
import type { Metadata } from "next";
import { EndpointCatalog } from "@/components/docs/endpoint-catalog";
import { CATEGORIES, getPublicEndpoints } from "@/lib/rest-api/public-catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "API Docs — Aomi REST API",
  description: "Daftar lengkap endpoint REST API Aomi: anime, downloader, image creator, tools, dan lainnya. Cari endpoint, cek akses Free atau Premium, lalu coba langsung dari playground.",
  alternates: { canonical: "/docs" },
};

export default async function DocsOverview() {
  const [endpoints, active] = await Promise.all([getPublicEndpoints(), currentSession().catch(() => null)]);
  const keys = active ? await apiKeys.listForUser(active.user.id).catch(() => []) : [];

  return (
    <EndpointCatalog
      endpoints={endpoints}
      categories={CATEGORIES}
      signedIn={Boolean(active)}
      userKeys={keys.map(record => ({ id: record.id, name: record.name, type: active && hasPremiumRole(active.user.role) ? "premium" : record.type, status: derivedKeyStatus(record), masked: viewKey(record).masked }))}
    />
  );
}
