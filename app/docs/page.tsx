import type { Metadata } from "next";
import { EndpointCatalog } from "@/components/docs/endpoint-catalog";
import { CATEGORIES, getPublicEndpoints } from "@/lib/rest-api/public-catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "API Docs — Aomi REST API",
  description: "Daftar lengkap endpoint REST API Aomi: anime, downloader, image creator, tools, dan lainnya. Cari endpoint, cek akses Free atau Premium, lalu coba langsung dari playground.",
  alternates: { canonical: "/docs" },
};

export default async function DocsOverview({ searchParams }: { searchParams: Promise<{ category?: string; q?: string }> }) {
  const { category, q } = await searchParams;
  const endpoints = await getPublicEndpoints();
  const initialCategory = CATEGORIES.some((item) => item.key === category) ? (category as string) : "all";

  return (
    <EndpointCatalog
      endpoints={endpoints}
      categories={CATEGORIES}
      initialQuery={(q ?? "").slice(0, 120)}
      initialCategory={initialCategory}
    />
  );
}
