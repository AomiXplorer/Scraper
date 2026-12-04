import { adminActor, requireAdmin } from "@/lib/auth";
import { apiKeys, recordAudit, users } from "@/lib/accounts/store";
import { errorResponse, jsonResponse, readJsonBody, RequestError, requireString, assertSameOrigin } from "@/lib/accounts/guard";
import { EXPIRY_CHOICES, viewKey, type KeyType } from "@/lib/accounts/types";
import { resolveExpiry } from "@/lib/accounts/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    await requireAdmin();
    const [keys, userRows] = await Promise.all([apiKeys.listAll(), users.list()]);
    const byId = new Map(userRows.map((user) => [user.id, user]));
    return jsonResponse({
      ok: true,
      keys: keys.map((record) => ({
        ...viewKey(record),
        owner_username: record.user_id ? byId.get(record.user_id)?.username ?? null : "owner (legacy)",
        owner_email: record.user_id ? byId.get(record.user_id)?.email ?? null : null,
      })),
      expiry_choices: EXPIRY_CHOICES,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    assertSameOrigin(request);
    await requireAdmin();
    const actor = await adminActor();
    const body = await readJsonBody(request);

    const name = requireString(body.name, "Nama API key", 60);
    const type: KeyType = body.type === "premium" ? "premium" : body.type === "free" ? "free" : "free";
    const rawUser = typeof body.userId === "string" ? body.userId.trim() : "";
    const userId = rawUser && rawUser !== "owner" ? rawUser : null;

    if (userId) {
      const user = await users.findById(userId);
      if (!user) throw new RequestError(404, "NOT_FOUND", "User tujuan tidak ditemukan.");
      if (user.status !== "active") throw new RequestError(400, "ACCOUNT_DISABLED", "User tujuan sedang dinonaktifkan.");
    }

    const expires_at = resolveExpiry(body.expiresIn, body.expiresAt);
    // Admin may hand out a chosen key body too; the same format and uniqueness rules apply.
    const customKey = typeof body.customKey === "string" ? body.customKey.trim() : "";
    const { record, secret } = await apiKeys.create({
      userId,
      name,
      type,
      expires_at,
      rate_limit: Number(body.rateLimit) || undefined,
      created_by: actor,
      customKey: customKey || null,
    });

    await recordAudit(type === "premium" ? "key.create_premium" : "key.create", {
      key_id: record.id,
      user_id: userId,
      name,
      type,
      expires_at,
      custom: Boolean(customKey),
      actor,
    });

    return jsonResponse({ ok: true, key: secret, record: viewKey(record) }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
