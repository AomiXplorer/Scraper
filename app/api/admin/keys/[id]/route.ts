import { adminActor, requireAdmin } from "@/lib/auth";
import { apiKeys, recordAudit, users } from "@/lib/accounts/store";
import { assertSameOrigin, errorResponse, jsonResponse, readJsonBody, RequestError } from "@/lib/accounts/guard";
import { resolveExpiry } from "@/lib/accounts/admin";
import { viewKey, type KeyStatus, type KeyType } from "@/lib/accounts/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

async function loadKey(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new RequestError(404, "NOT_FOUND", "API key tidak ditemukan.");
  const record = await apiKeys.byId(id);
  if (!record) throw new RequestError(404, "NOT_FOUND", "API key tidak ditemukan.");
  return record;
}

export async function PATCH(request: Request, context: Context): Promise<Response> {
  try {
    assertSameOrigin(request);
    await requireAdmin();
    const actor = await adminActor();
    const { id } = await context.params;
    const record = await loadKey(id);
    const body = await readJsonBody(request);

    const patch: { name?: string; type?: KeyType; status?: KeyStatus; expires_at?: string | null; rate_limit?: number } = {};
    const changes: Record<string, unknown> = {};

    if (body.name !== undefined) {
      if (typeof body.name !== "string" || !body.name.trim()) throw new RequestError(400, "VALIDATION_ERROR", "Nama key tidak valid.");
      patch.name = body.name.trim().slice(0, 60);
      changes.name = patch.name;
    }

    if (body.type !== undefined) {
      if (body.type !== "free" && body.type !== "premium") throw new RequestError(400, "VALIDATION_ERROR", "Tipe key harus free atau premium.");
      patch.type = body.type;
      changes.type = { from: record.type, to: body.type };
    }

    if (body.status !== undefined) {
      if (body.status !== "active" && body.status !== "revoked") throw new RequestError(400, "VALIDATION_ERROR", "Status key harus active atau revoked.");
      patch.status = body.status;
      changes.status = { from: record.status, to: body.status };
    }

    if (body.expiresIn !== undefined || body.expiresAt !== undefined) {
      patch.expires_at = resolveExpiry(body.expiresIn, body.expiresAt);
      changes.expires_at = { from: record.expires_at, to: patch.expires_at };
    }

    if (body.rateLimit !== undefined) {
      const value = Number(body.rateLimit);
      if (!Number.isFinite(value) || value < 10 || value > 6000) throw new RequestError(400, "VALIDATION_ERROR", "Limit per menit harus 10 sampai 6000.");
      patch.rate_limit = value;
      changes.rate_limit = value;
    }

    if (Object.keys(patch).length === 0) throw new RequestError(400, "VALIDATION_ERROR", "Tidak ada perubahan yang dikirim.");

    const next = await apiKeys.update(record.id, patch);
    if (!next) throw new RequestError(404, "NOT_FOUND", "API key tidak ditemukan.");

    const owner = next.user_id ? await users.findById(next.user_id) : null;
    await recordAudit("key.admin_update", { key_id: record.id, owner: owner?.username ?? null, changes, actor });

    return jsonResponse({ ok: true, record: viewKey(next) });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Regenerate: rotate the secret, keep id, owner, type and expiry. */
export async function POST(request: Request, context: Context): Promise<Response> {
  try {
    assertSameOrigin(request);
    await requireAdmin();
    const actor = await adminActor();
    const { id } = await context.params;
    const record = await loadKey(id);
    const rotated = await apiKeys.regenerate(record.id);
    if (!rotated) throw new RequestError(404, "NOT_FOUND", "API key tidak ditemukan.");
    await recordAudit("key.admin_regenerate", { key_id: record.id, user_id: record.user_id, actor });
    return jsonResponse({ ok: true, key: rotated.secret, record: viewKey(rotated.record) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, context: Context): Promise<Response> {
  try {
    assertSameOrigin(request);
    await requireAdmin();
    const actor = await adminActor();
    const { id } = await context.params;
    const record = await loadKey(id);
    const next = await apiKeys.revoke(record.id);
    await recordAudit("key.admin_revoke", { key_id: record.id, user_id: record.user_id, actor });
    return jsonResponse({ ok: true, record: next ? viewKey(next) : null });
  } catch (error) {
    return errorResponse(error);
  }
}
