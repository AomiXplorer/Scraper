/** One URL state shared by the Docs sidebar, mobile categories, and catalog. */
export function docsFilters(search: string, categories: readonly { key: string }[]) {
  const params = new URLSearchParams(search);
  const candidate = params.get("category");
  return {
    category: categories.some(item => item.key === candidate) ? candidate! : "all",
    q: (params.get("q") ?? "").slice(0, 120),
  };
}

export function docsFilterUrl(search: string, changes: { category?: string; q?: string }) {
  const params = new URLSearchParams(search);
  if (changes.category !== undefined) {
    if (changes.category === "all") params.delete("category");
    else params.set("category", changes.category);
  }
  if (changes.q !== undefined) {
    if (changes.q) params.set("q", changes.q.slice(0, 120));
    else params.delete("q");
  }
  return `/docs${params.size ? `?${params}` : ""}`;
}
