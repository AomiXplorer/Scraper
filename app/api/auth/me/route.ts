import { errorResponse, jsonResponse } from "@/lib/accounts/guard";
import { apiKeys, usage, whitelist } from "@/lib/accounts/store";
import { currentSession } from "@/lib/accounts/session";
import { publicUser, viewKey } from "@/lib/accounts/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    const active = await currentSession();
    if (!active) return jsonResponse({ ok: true, user: null }, 200);

    const { user } = active;
    const [keys, quota, ips, whitelistOn] = await Promise.all([
      apiKeys.listForUser(user.id),
      usage.peek(user.id, user.quota_limit),
      whitelist.list(user.id),
      whitelist.enabled(user.id),
    ]);

    return jsonResponse({
      ok: true,
      user: publicUser(user),
      quota,
      keys: keys.map((record) => viewKey(record)),
      whitelist: { enabled: whitelistOn, ips },
      isAdmin: user.role === "admin",
    });
  } catch (error) {
    return errorResponse(error);
  }
}
