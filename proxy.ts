import { NextResponse, type NextRequest } from "next/server";
import { DOCS_COOKIE, validDocsSession } from "@/lib/verification";
import { DOCS_RETURN_HEADER, protectedDocsPath } from "@/lib/docs-access";

/** Server-side gate also runs on App Router navigation/prefetch requests. */
export function proxy(request: NextRequest) {
  if (!protectedDocsPath(request.nextUrl.pathname)) return NextResponse.next();
  if (validDocsSession(request.cookies.get(DOCS_COOKIE)?.value)) {
    const response = NextResponse.next();
    response.headers.set("cache-control", "private, no-store");
    return response;
  }
  const verification = request.nextUrl.clone();
  verification.pathname = "/verify-docs";
  verification.search = "";
  const forwarded = new Headers(request.headers);
  forwarded.set(DOCS_RETURN_HEADER, request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.rewrite(verification, {
    request: { headers: forwarded }, headers: { "cache-control": "private, no-store" },
  });
}

// API routes, uploaded scraper routes, assets and the homepage never enter this proxy.
export const config = { matcher: ["/docs/:path*"] };
