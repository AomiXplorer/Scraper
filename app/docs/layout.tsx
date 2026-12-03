import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { DocsSidebar } from "@/components/docs-sidebar";
import { DocsNavPanel } from "@/components/docs-nav-panel";
import { getActiveScrapers } from "@/lib/registry";

export const dynamic = "force-dynamic";

export default async function DocsLayout({ children }: { children: React.ReactNode }) {
  const scrapers = await getActiveScrapers();

  return (
    <>
      <SiteNav current="docs" />
      <main id="main">
        <div className="mx-auto w-full max-w-[var(--container)] px-[var(--gutter)]">
          <div className="docs-shell grid grid-cols-1 gap-[var(--space-2xl)] py-[var(--space-2xl)] lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-[var(--space-3xl)]">
            <DocsNavPanel><DocsSidebar scrapers={scrapers} /></DocsNavPanel>
            <div className="min-w-0">{children}</div>
          </div>
        </div>
      </main>
      <SiteFooter scrapers={scrapers} />
    </>
  );
}
