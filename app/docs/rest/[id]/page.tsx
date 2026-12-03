import Link from "next/link";
import { notFound } from "next/navigation";
import { PUBLIC_ENDPOINTS, CATEGORIES } from "@/lib/rest-api/public-catalog";
import { RestEndpoint } from "@/components/rest-api/endpoint";
import "../../rest-api.css";
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) { const { id } = await params; return { title: `${PUBLIC_ENDPOINTS.find(endpoint => endpoint.id === id)?.name ?? "Endpoint"} — REST API` }; }
export default async function RestReference({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, endpoint = PUBLIC_ENDPOINTS.find(item => item.id === id);
  if (!endpoint) notFound();
  const category = CATEGORIES.find(item => item.key === endpoint.category);
  return <article className="rest-docs"><Link className="rest-back" href={`/docs?category=${endpoint.category}`}>Kembali ke {category?.title ?? "API Docs"}</Link><header className="rest-docs__intro"><h1>{endpoint.name}</h1><div className="rest-path"><span className="rest-method">GET / POST</span><code>{endpoint.path}</code></div><p>{endpoint.description}</p></header><RestEndpoint key={endpoint.id} endpoint={endpoint} base={process.env.NEXT_PUBLIC_SITE_URL ?? "https://scraper.aznime.com"} /></article>;
}
