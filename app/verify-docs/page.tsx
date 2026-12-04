import type { Metadata } from "next";
import { headers } from "next/headers";
import { DocsVerification } from "@/components/docs-verification";
import { DOCS_RETURN_HEADER, docsReturnPath } from "@/lib/docs-access";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Verifikasi API Docs", robots: { index: false, follow: false } };

export default async function VerifyDocsPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const returnTo = docsReturnPath((await headers()).get(DOCS_RETURN_HEADER) ?? (await searchParams).next);
  return <main id="main" className="container"><DocsVerification siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ""} returnTo={returnTo} /></main>;
}
