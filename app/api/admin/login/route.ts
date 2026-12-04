import { cookies } from "next/headers";
import { ADMIN_COOKIE, adminConfigured, checkAdminCredentials, createSessionValue, clientIp, hashIp, provisionEnvAdminSession } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { verifyTurnstile, VerificationError } from "@/lib/verification";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  if (!adminConfigured()) {
    return Response.json(
      { ok: false, error: "Akses admin belum siap. Hubungi pengelola." },
      { status: 503 }
    );
  }

  const ip = clientIp(request);
  const limit = await rateLimit(`admin-login:${hashIp(ip)}`, 8, 15 * 60_000);
  if (!limit.allowed) return Response.json({ ok: false, error: "Terlalu banyak percobaan masuk. Coba lagi setelah 15 menit." }, { status: 429, headers: { "retry-after": String(Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000))), "cache-control": "no-store" } });
  let username = "", password = "", token: unknown;
  try {
    const body = (await request.json()) as { username?: unknown; password?: unknown; token?: unknown } | null;
    if (!body || typeof body !== "object" || (body.username !== undefined && typeof body.username !== "string") || (body.password !== undefined && typeof body.password !== "string")) {
      return Response.json({ ok: false, error: "Isi username dan password dengan teks." }, { status: 400 });
    }
    username = (body.username as string | undefined) ?? "";
    password = (body.password as string | undefined) ?? "";
    token = body.token;
    if (username.length > 128 || password.length > 4096) {
      return Response.json({ ok: false, error: "Username atau password terlalu panjang." }, { status: 400 });
    }
  } catch {
    return Response.json({ ok: false, error: "Permintaan login tidak valid." }, { status: 400 });
  }

  try { await verifyTurnstile(token, "admin_login", ip); }
  catch (error) { return Response.json({ ok: false, error: error instanceof VerificationError ? error.message : "Verifikasi gagal." }, { status: error instanceof VerificationError ? error.status : 403, headers: { "cache-control": "no-store" } }); }
  if (!checkAdminCredentials(username, password)) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    return Response.json({ ok: false, error: "Username atau password salah." }, { status: 401 });
  }

  const store = await cookies();
  store.set(ADMIN_COOKIE, createSessionValue(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 12 * 60 * 60,
  });

  await provisionEnvAdminSession(request);
  return Response.json({ ok: true });
}
