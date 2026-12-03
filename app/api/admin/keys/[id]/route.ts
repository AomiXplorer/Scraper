import { requireAdmin } from "@/lib/auth";
import { db, dbEnabled } from "@/lib/db";
import { ApiError } from "@/lib/scraper/errors";

export const runtime = "nodejs";

function fail(error: unknown): Response {
  if (error instanceof ApiError) {
    return Response.json({ ok: false, error: error.message }, { status: error.status });
  }
  return Response.json({ ok: false, error: (error as Error).message }, { status: 400 });
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    await requireAdmin();
    if (!dbEnabled) throw new ApiError("BAD_REQUEST", "The database is not configured");
    const { id } = await context.params;
    await db.keys.revoke(id);
    await db.audit("key.revoke", { id }).catch(() => undefined);
    return Response.json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}
