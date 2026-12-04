import { assertSameOrigin, errorResponse, jsonResponse, readJsonBody, RequestError, requireString } from "@/lib/accounts/guard";
import { apiKeys, recordAudit, usage } from "@/lib/accounts/store";
import { requireUser } from "@/lib/accounts/session";
import { hasPremiumRole, viewKey } from "@/lib/accounts/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_KEYS_PER_USER = 10;

export async function GET(): Promise<Response> {
  try {
    const user = await requireUser();
    const [keys, quota] = await Promise.all([apiKeys.listForUser(user.id), usage.peek(user.id, user.quota_limit)]);
    return jsonResponse({ ok: true, keys: keys.map((record) => viewKey(record)), quota });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const body = await readJsonBody(request);
    const name = requireString(body.name, "Nama API key", 60);
    const customKey = typeof body.customKey === "string" ? body.customKey.trim() : "";

    // Choosing the key body is a Premium/admin privilege. Free accounts always get a
    // generated secret, so nobody can squat on a readable or guessable key for free.
    if (customKey && !hasPremiumRole(user.role)) {
      throw new RequestError(403, "PREMIUM_REQUIRED", "API key custom hanya untuk akun Premium dan admin. Akun gratis memakai key acak.");
    }

    const existing = await apiKeys.listForUser(user.id);
    if (existing.length >= MAX_KEYS_PER_USER) {
      throw new RequestError(400, "KEY_LIMIT", `Maksimal ${MAX_KEYS_PER_USER} API key per akun. Cabut yang tidak dipakai dulu.`);
    }

    // A user can only ever mint a free key. Premium is issued by an admin.
    const { record, secret } = await apiKeys.create({
      userId: user.id,
      name,
      type: "free",
      expires_at: null,
      created_by: `user:${user.id}`,
      customKey: customKey || null,
    });

    await recordAudit("key.create_self", { user_id: user.id, key_id: record.id, name, type: "free", custom: Boolean(customKey) });

    return jsonResponse({ ok: true, key: secret, record: viewKey(record) }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
