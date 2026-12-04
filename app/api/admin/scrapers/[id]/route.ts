import { requireAdmin } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/accounts/guard";
import { db, dbEnabled } from "@/lib/db";
import { clearRunCache } from "@/lib/runner";
import { clearModuleCache } from "@/lib/registry";
import { ApiError } from "@/lib/scraper/errors";

export const runtime = "nodejs";

function fail(error: unknown): Response {
  if (error instanceof ApiError) {
    return Response.json({ ok: false, error: error.message }, { status: error.status });
  }
  return Response.json({ ok: false, error: (error as Error).message }, { status: 400 });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    assertSameOrigin(request);
    await requireAdmin();
    if (!dbEnabled) throw new ApiError("BAD_REQUEST", "The database is not configured");

    const { id } = await context.params;
    const body = (await request.json()) as { active?: boolean; name?: string; description?: string };

    const patch: Record<string, unknown> = {};
    if (typeof body.active === "boolean") patch.active = body.active;
    if (typeof body.name === "string" && body.name.trim()) patch.name = body.name.trim().slice(0, 80);
    if (typeof body.description === "string") patch.description = body.description.trim().slice(0, 400);
    if (Object.keys(patch).length === 0) throw new ApiError("VALIDATION_ERROR", "Nothing to change");

    const row = await db.scrapers.update(id, patch);
    if (row) clearModuleCache(row.slug, row.version);
    await db.audit("scraper.update", { id, patch }).catch(() => undefined);

    return Response.json({ ok: true, scraper: row });
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    assertSameOrigin(request);
    await requireAdmin();
    if (!dbEnabled) throw new ApiError("BAD_REQUEST", "The database is not configured");

    const { id } = await context.params;
    const rows = await db.scrapers.list();
    const row = rows.find((item) => item.id === id);

    if (!row) throw new ApiError("NOT_FOUND", "Scraper unggahan tidak ditemukan.");
    await db.scrapers.remove(id);
    clearModuleCache(row.slug, row.version);
    clearRunCache();
    await db.audit("scraper.delete", { id, slug: row?.slug }).catch(() => undefined);

    return Response.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
