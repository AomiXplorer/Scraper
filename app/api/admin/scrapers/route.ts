import { requireAdmin } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/accounts/guard";
import { db, dbEnabled } from "@/lib/db";
import { storageEnabled, uploadScraperSource } from "@/lib/storage";
import { loadModuleFromSource } from "@/lib/scraper/sandbox";
import { clearModuleCache } from "@/lib/registry";
import { ApiError } from "@/lib/scraper/errors";
import { clearRunCache } from "@/lib/runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_SOURCE_BYTES = 200 * 1024;

function fail(error: unknown): Response {
  if (error instanceof ApiError) {
    return Response.json({ ok: false, error: error.message }, { status: error.status });
  }
  return Response.json({ ok: false, error: (error as Error).message }, { status: 400 });
}

export async function POST(request: Request): Promise<Response> {
  try {
    assertSameOrigin(request);
    await requireAdmin();

    if (!dbEnabled || !storageEnabled) {
      throw new ApiError("BAD_REQUEST", "Registration needs Redis", {
        hint: "Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN, then upload the file again.",
      });
    }

    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      throw new ApiError("VALIDATION_ERROR", "Lampirkan file .mjs, .js, atau .cjs pada kolom file");
    }
    if (!/\.(?:mjs|cjs|js)$/i.test(file.name)) {
      throw new ApiError("VALIDATION_ERROR", "File harus berakhiran .mjs, .js, atau .cjs");
    }
    if (file.size > MAX_SOURCE_BYTES) {
      throw new ApiError("VALIDATION_ERROR", `The file is larger than ${MAX_SOURCE_BYTES} bytes`);
    }

    const source = await file.text();

    let module;
    try {
      module = await loadModuleFromSource({ source, label: file.name, identity: {
        slug: String(form.get("slug") || "").trim() || undefined,
        version: String(form.get("version") || "").trim() || undefined,
        name: String(form.get("name") || "").trim() || undefined,
        description: String(form.get("description") || "").trim() || undefined,
      } });
    } catch (error) {
      throw new ApiError("VALIDATION_ERROR", (error as Error).message, {
        hint: "The module is loaded in the sandbox before anything is saved. Fix the error and upload again.",
      });
    }

    const slug = String(form.get("slug") || module.meta.slug).trim();
    const version = String(form.get("version") || module.meta.version).trim();
    if (!/^[a-z0-9][a-z0-9-]{1,30}$/.test(slug)) {
      throw new ApiError("VALIDATION_ERROR", "Slug must be lowercase letters, numbers and dashes, 2 to 31 characters");
    }
    if (!/^v\d{1,3}$/.test(version)) {
      throw new ApiError("VALIDATION_ERROR", "Version must look like v1 or v2");
    }

    const path = `${slug}/${version}/index.mjs`;
    await uploadScraperSource(path, source);

    const row = await db.scrapers.upsert({
      slug,
      version,
      name: String(form.get("name") || module.meta.name),
      description: String(form.get("description") || module.meta.description || ""),
      source_path: path,
      endpoints: module.endpoints,
      active: true,
    });

    clearModuleCache(slug, version);
    clearRunCache();
    await db.audit("scraper.register", { slug, version, endpoints: module.endpoints.length }).catch(() => undefined);

    return Response.json({ ok: true, scraper: row, endpoints: module.endpoints.length, format: module.format });
  } catch (error) {
    return fail(error);
  }
}
