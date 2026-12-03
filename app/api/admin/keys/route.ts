import { generateApiKey, requireAdmin } from "@/lib/auth";
import { db, dbEnabled } from "@/lib/db";
import { ApiError } from "@/lib/scraper/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(error: unknown): Response {
  if (error instanceof ApiError) {
    return Response.json({ ok: false, error: error.message }, { status: error.status });
  }
  return Response.json({ ok: false, error: (error as Error).message }, { status: 400 });
}

export async function POST(request: Request): Promise<Response> {
  try {
    await requireAdmin();
    if (!dbEnabled) throw new ApiError("BAD_REQUEST", "The database is not configured");

    const body = (await request.json()) as { name?: string; rateLimit?: number };
    const name = (body.name ?? "").trim().slice(0, 60);
    if (!name) throw new ApiError("VALIDATION_ERROR", "Give the key a name you will recognise");
    const rateLimit = Math.min(Math.max(Number(body.rateLimit) || 240, 10), 6000);

    const generated = generateApiKey();
    const row = await db.keys.create({
      name,
      key_hash: generated.hash,
      prefix: generated.prefix,
      rate_limit: rateLimit,
    });

    await db.audit("key.create", { id: row.id, name, rateLimit }).catch(() => undefined);

    return Response.json({ ok: true, key: generated.key, row });
  } catch (error) {
    return fail(error);
  }
}
