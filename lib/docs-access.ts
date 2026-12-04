/** Only human-facing reference pages need a browser verification session. */
export const DOCS_RETURN_HEADER = "x-aomi-docs-return";

export function protectedDocsPath(pathname: string): boolean {
  return (pathname === "/docs" || pathname.startsWith("/docs/"))
    && pathname !== "/docs/pricing" && !pathname.startsWith("/docs/pricing/");
}

/** Never use a return URL supplied by a visitor as an external redirect. */
export function docsReturnPath(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u001f]/.test(value)) return "/docs";
  try {
    const url = new URL(value, "https://docs.invalid");
    return url.origin === "https://docs.invalid" && protectedDocsPath(url.pathname)
      ? `${url.pathname}${url.search}` : "/docs";
  } catch { return "/docs"; }
}
