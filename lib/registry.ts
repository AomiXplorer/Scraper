import manifest from "@/scrapers/manifest.json";
import { repoModules } from "@/scrapers/generated";
import { db, dbEnabled, type ScraperRow } from "@/lib/db";
import { normalizeModuleShape, loadModuleFromSource } from "@/lib/scraper/sandbox";
import type { LoadedScraper, RegisteredScraper, ScraperModule } from "@/lib/scraper/types";

interface ManifestEntry {
  slug: string;
  version: string;
  entry: string;
  active: boolean;
  featured?: boolean;
  registeredAt?: string;
}

const manifestEntries = (manifest.scrapers ?? []) as ManifestEntry[];

const moduleCache = new Map<string, { at: number; module: ScraperModule }>();
const REPO_TTL = Number.POSITIVE_INFINITY;
const DB_TTL = 60_000;

function cacheKey(slug: string, version: string): string {
  return `${slug}/${version}`;
}

async function loadRepoModule(entry: ManifestEntry): Promise<ScraperModule> {
  const loader = repoModules[cacheKey(entry.slug, entry.version)];
  if (!loader) throw new Error(`No bundled module for ${entry.slug}/${entry.version}`);
  const namespace = await loader();
  return normalizeModuleShape(namespace, `${entry.slug}/${entry.version}`);
}

function storagePublicUrl(path: string): string {
  const base = (process.env.SUPABASE_URL ?? "").replace(/\/+$/, "");
  const bucket = process.env.SUPABASE_STORAGE_BUCKET ?? "scrapers";
  return `${base}/storage/v1/object/${bucket}/${path}`;
}

async function loadStoredModule(row: ScraperRow): Promise<ScraperModule> {
  if (!row.source_path) throw new Error(`${row.slug}/${row.version} has no stored source`);
  const response = await fetch(storagePublicUrl(row.source_path), {
    headers: {
      apikey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
      authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY ?? ""}`,
    },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Stored source for ${row.slug}/${row.version} is unreadable`);
  const source = await response.text();
  return loadModuleFromSource({ source, label: `${row.slug}/${row.version}` });
}

async function getModule(slug: string, version: string, row?: ScraperRow): Promise<ScraperModule> {
  const key = cacheKey(slug, version);
  const cached = moduleCache.get(key);
  const ttl = row ? DB_TTL : REPO_TTL;
  if (cached && Date.now() - cached.at < ttl) return cached.module;

  let module: ScraperModule;
  if (row) {
    module = await loadStoredModule(row);
  } else {
    const entry = manifestEntries.find((item) => item.slug === slug && item.version === version);
    if (!entry) throw new Error(`Unknown scraper ${key}`);
    module = await loadRepoModule(entry);
  }

  moduleCache.set(key, { at: Date.now(), module });
  return module;
}

function toRegistered(
  module: ScraperModule,
  active: boolean,
  origin: "repo" | "database",
  updatedAt?: string,
  id?: string
): RegisteredScraper {
  return {
    id,
    slug: module.meta.slug,
    version: module.meta.version,
    meta: module.meta,
    endpoints: module.endpoints,
    active,
    origin,
    updatedAt,
  };
}

export async function listScrapers(): Promise<RegisteredScraper[]> {
  const items: RegisteredScraper[] = [];

  for (const entry of manifestEntries) {
    try {
      const module = await getModule(entry.slug, entry.version);
      items.push(toRegistered(module, entry.active, "repo"));
    } catch (error) {
      console.error("registry: repo scraper failed", entry.slug, error);
    }
  }

  if (dbEnabled) {
    try {
      const rows = await db.scrapers.list();
      for (const row of rows) {
        try {
          const module = await getModule(row.slug, row.version, row);
          items.push(toRegistered(module, row.active, "database", row.updated_at, row.id));
        } catch (error) {
          console.error("registry: stored scraper failed", row.slug, error);
        }
      }
    } catch (error) {
      console.error("registry: database listing failed", error);
    }
  }

  return items.sort((a, b) => a.slug.localeCompare(b.slug) || a.version.localeCompare(b.version));
}

export async function getScraper(slug: string, version: string): Promise<LoadedScraper | null> {
  const entry = manifestEntries.find((item) => item.slug === slug && item.version === version);
  if (entry) {
    const module = await getModule(slug, version);
    return { ...toRegistered(module, entry.active, "repo"), module };
  }

  if (dbEnabled) {
    try {
      const row = await db.scrapers.find(slug, version);
      if (row) {
        const module = await getModule(slug, version, row);
        return { ...toRegistered(module, row.active, "database", row.updated_at, row.id), module };
      }
    } catch (error) {
      console.error("registry: database lookup failed", error);
    }
  }

  return null;
}

export async function getActiveScrapers(): Promise<RegisteredScraper[]> {
  const scrapers = await listScrapers();
  return scrapers.filter((scraper) => scraper.active);
}

export function clearModuleCache(slug?: string, version?: string): void {
  if (!slug) {
    moduleCache.clear();
    return;
  }
  moduleCache.delete(cacheKey(slug, version ?? "v1"));
}

export function manifestScrapers(): ManifestEntry[] {
  return manifestEntries;
}
