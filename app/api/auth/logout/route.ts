import { cookies } from "next/headers";
import { assertSameOrigin, errorResponse, jsonResponse } from "@/lib/accounts/guard";
import { sessions } from "@/lib/accounts/store";
import { USER_COOKIE, clearUserCookie } from "@/lib/accounts/session";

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
    return jsonResponse({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
