"use client";

import { useState } from "react";

export function DocsSearch() {
  const [query, setQuery] = useState("");

  return (
    <div className="docs__search">
      <label className="field-label" htmlFor="docs-search">
        Search the docs
      </label>
      <input
        id="docs-search"
        className="input"
        type="search"
        placeholder="endpoint, parameter, status code"
        value={query}
        onChange={(event) => {
          const value = event.target.value;
          setQuery(value);
          const root = document.getElementById("docs-nav");
          if (!root) return;
          const needle = value.trim().toLowerCase();
          root.querySelectorAll<HTMLElement>("[data-search]").forEach((item) => {
            const haystack = item.dataset.search?.toLowerCase() ?? "";
            item.hidden = needle.length > 0 && !haystack.includes(needle);
          });
        }}
      />
    </div>
  );
}
