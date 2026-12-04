import { cookies } from "next/headers";
import { assertSameOrigin, clientIp, errorResponse, jsonResponse, readJsonBody, RequestError, requireString } from "@/lib/accounts/guard";
import { ADMIN_COOKIE, checkAdminCredentials, createSessionValue, provisionEnvAdminSession } from "@/lib/auth";
import { verificationConfigured, VerificationError, verifyTurnstile } from "@/lib/verification";
import { hashIpAddress, recordAudit, sessions, users } from "@/lib/accounts/store";
import { burnPasswordCheck, verifyPassword } from "@/lib/accounts/password";
import { isEnvAdminEmail, setUserCookie, userSessionsConfigured } from "@/lib/accounts/session";
import { publicUser } from "@/lib/accounts/types";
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
    const ipLimit = await rateLimit(`login-ip:${hashIpAddress(ip)}`, 20, 15 * 60_000);
    if (!ipLimit.allowed) {
      return jsonResponse({ ok: false, error: "Terlalu banyak percobaan masuk. Tunggu 15 menit." }, 429, {
        "retry-after": String(Math.max(1, Math.ceil((ipLimit.resetAt - Date.now()) / 1000))),
      });
    }

    const body = await readJsonBody(request);
    const identifier = requireString(body.identifier ?? body.email ?? body.username, "Email atau username", 254);
    const password = typeof body.password === "string" ? body.password : "";
    if (!password || password.length > 128) throw new RequestError(400, "VALIDATION_ERROR", "Password wajib diisi.");

    const identifierLimit = await rateLimit(`login-id:${identifier.toLowerCase()}`, 8, 15 * 60_000);
    if (!identifierLimit.allowed) {
      return jsonResponse({ ok: false, error: "Terlalu banyak percobaan untuk akun ini. Tunggu 15 menit." }, 429, {
        "retry-after": String(Math.max(1, Math.ceil((identifierLimit.resetAt - Date.now()) / 1000))),
      });
    }

    if (verificationConfigured()) {
      try {
        await verifyTurnstile(body.token, "admin_login", ip);
      } catch (error) {
        const failure = error instanceof VerificationError ? error : new VerificationError("Verifikasi gagal.", 403);
        if (failure.status !== 503) {
          return jsonResponse({ ok: false, error: failure.message }, failure.status);
        }
      }
    }

    if (checkAdminCredentials(identifier, password)) {
      const store = await cookies();
      store.set(ADMIN_COOKIE, createSessionValue(), {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 12 * 60 * 60,
      });
      await recordAudit("admin.login", { actor: "env", ip_hash: hashIpAddress(ip) });
      // Sign the owner into a real admin account too, so /docs and /dashboard
      // recognise the session instead of asking for the password again.
      const adminUser = await provisionEnvAdminSession(request);
      return jsonResponse({ ok: true, redirect: "/admin", user: adminUser });
    }

    const user = identifier.includes("@")
      ? await users.findByEmail(identifier)
      : await users.findByUsername(identifier);

    if (!user) {
      await burnPasswordCheck(password);
      return jsonResponse({ ok: false, error: "Email/username atau password salah." }, 401);
    }

    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) {
      await recordAudit("user.login_failed", { user_id: user.id, ip_hash: hashIpAddress(ip) });
      return jsonResponse({ ok: false, error: "Email/username atau password salah." }, 401);
    }

    if (user.status !== "active") {
      return jsonResponse({ ok: false, error: "Akun ini sedang dinonaktifkan. Hubungi admin." }, 403);
    }

    let active = user;
    if (user.role !== "admin" && isEnvAdminEmail(user.email)) {
      active = (await users.update(user.id, { role: "admin" })) ?? user;
    }

    const { id } = await sessions.create(active.id, {
      ip_hash: hashIpAddress(ip),
      user_agent: request.headers.get("user-agent"),
    });
    await setUserCookie(id);
    await users.update(active.id, { last_login_at: new Date().toISOString() });
    await recordAudit("user.login", { user_id: active.id, ip_hash: hashIpAddress(ip) });

    return jsonResponse({ ok: true, user: publicUser(active), redirect: active.role === "admin" ? "/admin" : "/dashboard" });
  } catch (error) {
    return errorResponse(error);
  }
}
