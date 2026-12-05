import { assertSameOrigin, clientIp, errorResponse, jsonResponse, readJsonBody, RequestError } from "@/lib/accounts/guard";
import { apiKeys, hashIpAddress, recordAudit, users } from "@/lib/accounts/store";
import { hashPassword, normalizeEmail, normalizeUsername, validatePassword, ValidationError } from "@/lib/accounts/password";
import { isEnvAdminEmail, setUserCookie, userSessionsConfigured } from "@/lib/accounts/session";
import { sessions } from "@/lib/accounts/store";
import { publicUser, viewKey } from "@/lib/accounts/types";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  try {
    assertSameOrigin(request);
    if (!userSessionsConfigured()) {
      return jsonResponse({ ok: false, error: "Sistem akun belum siap: ADMIN_SESSION_SECRET belum diatur." }, 503);
    }
    const ip = clientIp(request);
    const limit = await rateLimit(`register:${hashIpAddress(ip)}`, 8, 60 * 60_000);
    if (!limit.allowed) {
      return jsonResponse({ ok: false, error: "Terlalu banyak percobaan pendaftaran. Coba lagi nanti." }, 429, {
        "retry-after": String(Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000))),
      });
    }

    const body = await readJsonBody(request);
    const username = normalizeUsername(body.username);
    const email = normalizeEmail(body.email);
    const password = validatePassword(body.password);

    if (await users.findByEmail(email)) throw new RequestError(409, "EMAIL_TAKEN", "Email sudah terdaftar. Masuk saja.");
    if (await users.findByUsername(username)) throw new RequestError(409, "USERNAME_TAKEN", "Username sudah dipakai.");

    const password_hash = await hashPassword(password);
    const role = isEnvAdminEmail(email) ? "admin" : "free";
    const user = await users.create({ username, email, password_hash, role });

    let issued: Awaited<ReturnType<typeof apiKeys.create>> | null = null;
    try {
      if (role === "free") issued = await apiKeys.create({ userId: user.id, type: "free", created_by: `register:${user.id}` });
    } catch (error) {
      await users.remove(user.id).catch(() => undefined);
      throw error;
    }

    const { id } = await sessions.create(user.id, {
      ip_hash: hashIpAddress(ip),
      user_agent: request.headers.get("user-agent"),
    });
    await setUserCookie(id);
    await recordAudit("user.register", { user_id: user.id, username: user.username, role });

    return jsonResponse({ ok: true, user: publicUser(user), ...(issued ? { key: issued.secret, record: viewKey(issued.record) } : {}) }, 201);
  } catch (error) {
    if (error instanceof ValidationError) {
      return jsonResponse({ ok: false, error: error.message, field: error.field, code: "VALIDATION_ERROR" }, 400);
    }
    if (error && typeof error === "object" && (error as { code?: string }).code === "CONFLICT") {
      return jsonResponse({ ok: false, error: (error as Error).message, code: "CONFLICT" }, 409);
    }
    return errorResponse(error);
  }
}
