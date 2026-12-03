import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { DocsSidebar } from "@/components/docs-sidebar";
import { getActiveScrapers } from "@/lib/registry";

export default async function DocsLayout({ children }: { children: React.ReactNode }) {
  const scrapers = await getActiveScrapers();

  return (
    <>
      <SiteNav current="docs" />
      <main id="main">
        <div className="container">
          <div className="docs">
            <DocsSidebar scrapers={scrapers} />
            <div>{children}</div>
          </div>
        </div>
      </main>
      <SiteFooter scrapers={scrapers} />
    </>
  );
}
