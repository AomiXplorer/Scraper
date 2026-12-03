"use client";

import { useState, type ReactNode } from "react";

export function DocsNavPanel({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <section className="docs-nav-panel">
    <button type="button" className="docs-nav-toggle" aria-expanded={open} aria-controls="docs-nav-content" onClick={() => setOpen(!open)}>
      Kategori & panduan <span aria-hidden="true">{open ? "−" : "+"}</span>
    </button>
    <div id="docs-nav-content" className="docs-nav-panel__body" data-open={open}>{children}</div>
  </section>;
}
