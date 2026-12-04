import { adminActor, requireAdmin } from "@/lib/auth";
import { apiKeys, recordAudit, usage, users, whitelist } from "@/lib/accounts/store";
import { assertSameOrigin, errorResponse, jsonResponse, readJsonBody, RequestError } from "@/lib/accounts/guard";
import { publicUser, viewKey } from "@/lib/accounts/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    await requireAdmin();
    const query = (new URL(request.url).searchParams.get("q") ?? "").trim().toLowerCase().slice(0, 80);
    const [rows, keys] = await Promise.all([users.list(), apiKeys.listAll()]);

    const keysByUser = new Map<string, { total: number; premium: number; active: number }>();
    for (const key of keys) {
      if (!key.user_id) continue;
      const entry = keysByUser.get(key.user_id) ?? { total: 0, premium: 0, active: 0 };
      entry.total += 1;
      if (key.type === "premium") entry.premium += 1;
      if (key.status === "active" && (!key.expires_at || Date.parse(key.expires_at) > Date.now())) entry.active += 1;
      keysByUser.set(key.user_id, entry);
    }

    const filtered = query
      ? rows.filter((row) => row.username.toLowerCase().includes(query) || row.email.toLowerCase().includes(query))
      : rows;

    const enriched = await Promise.all(
      filtered.map(async (row) => {
        const quota = await usage.peek(row.id, row.quota_limit).catch(() => null);
        return {
          ...publicUser(row),
          key_summary: keysByUser.get(row.id) ?? { total: 0, premium: 0, active: 0 },
          quota,
        };
      })
    );

    return jsonResponse({ ok: true, users: enriched });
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
    const userId = typeof body.userId === "string" ? body.userId : "";
    const user = await users.findById(userId);
    if (!user) throw new RequestError(404, "NOT_FOUND", "User tidak ditemukan.");

    const keys = await apiKeys.listForUser(user.id);
    const quota = await usage.peek(user.id, user.quota_limit);
    const ips = await whitelist.list(user.id);
    const enabled = await whitelist.enabled(user.id);
    await recordAudit("user.inspect", { user_id: user.id, actor });

    return jsonResponse({
      ok: true,
      user: publicUser(user),
      keys: keys.map((record) => viewKey(record)),
      quota,
      whitelist: { enabled, ips },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
