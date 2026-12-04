import { cookies } from "next/headers";
import { assertSameOrigin, errorResponse, jsonResponse } from "@/lib/accounts/guard";
import { sessions } from "@/lib/accounts/store";
import { USER_COOKIE, clearUserCookie } from "@/lib/accounts/session";
import { ADMIN_COOKIE } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sessionIdFromCookie(value: string | undefined): string | null {
  if (!value) return null;
  const [id] = value.split(".");
  return id && id.length <= 128 ? id : null;
}

export async function POST(request: Request): Promise<Response> {
  try {
    assertSameOrigin(request);
    const store = await cookies();
    const id = sessionIdFromCookie(store.get(USER_COOKIE)?.value);
    if (id && /^[A-Za-z0-9_-]+$/.test(id)) {
      await sessions.destroy(id).catch(() => undefined);
    }
    await clearUserCookie();
    // Sign out completely: an env admin cookie must not survive a user logout,
    // otherwise the next person on this device inherits admin rights.
    store.delete(ADMIN_COOKIE);
    return jsonResponse({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
