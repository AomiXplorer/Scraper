import { assertSameOrigin, errorResponse, jsonResponse, readJsonBody, RequestError, requireString } from "@/lib/accounts/guard";
import { apiKeys, recordAudit } from "@/lib/accounts/store";
import { requireUser } from "@/lib/accounts/session";
import { hasPremiumRole, viewKey, type ApiKeyRecord } from "@/lib/accounts/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** Ownership check for every account-key operation: an ID from another user is a 404, not a 403. */
async function ownedKey(userId: string, id: string): Promise<ApiKeyRecord> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new RequestError(404, "NOT_FOUND", "API key tidak ditemukan.");
  const record = await apiKeys.byId(id);
  if (!record || record.user_id !== userId) throw new RequestError(404, "NOT_FOUND", "API key tidak ditemukan.");
  return record;
}

export async function PATCH(request: Request, context: Context): Promise<Response> {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const { id } = await context.params;
    const record = await ownedKey(user.id, id);
    const body = await readJsonBody(request);
    const name = requireString(body.name, "Nama API key", 60);
    const next = await apiKeys.update(record.id, { name });
    await recordAudit("key.rename_self", { user_id: user.id, key_id: record.id, name });
    return jsonResponse({ ok: true, record: next ? viewKey(next) : null });
  } catch (error) {
    return errorResponse(error);
  }
}

/** Rotate the secret. The old secret stops working immediately. */
export async function POST(request: Request, context: Context): Promise<Response> {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const { id } = await context.params;
    const record = await ownedKey(user.id, id);
    if (record.status === "revoked") throw new RequestError(400, "KEY_REVOKED", "Key yang sudah dicabut tidak bisa diregenerasi. Buat key baru.");
    const body = await readJsonBody(request);
    const customKey = typeof body.customKey === "string" ? body.customKey : "";
    if (customKey && !hasPremiumRole(user.role)) throw new RequestError(403, "PREMIUM_REQUIRED", "API key custom hanya untuk Premium dan admin.");
    const rotated = await apiKeys.regenerate(record.id, customKey || undefined);
    if (!rotated) throw new RequestError(404, "NOT_FOUND", "API key tidak ditemukan.");
    await recordAudit("key.regenerate_self", { user_id: user.id, key_id: record.id });
    return jsonResponse({ ok: true, key: rotated.secret, record: viewKey(rotated.record) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, context: Context): Promise<Response> {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const { id } = await context.params;
    const record = await ownedKey(user.id, id);
    const next = await apiKeys.revoke(record.id);
    await recordAudit("key.revoke_self", { user_id: user.id, key_id: record.id });
    return jsonResponse({ ok: true, record: next ? viewKey(next) : null });
  } catch (error) {
    return errorResponse(error);
  }
}
