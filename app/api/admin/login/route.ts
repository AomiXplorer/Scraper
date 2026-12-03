import { cookies } from "next/headers";
import { ADMIN_COOKIE, adminConfigured, checkAdminCredentials, createSessionValue } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  if (!adminConfigured()) {
    return Response.json(
      { ok: false, error: "Akses admin belum siap. Hubungi pengelola." },
      { status: 503 }
    );
  }

  let username = "", password = "";
  try {
    const body = (await request.json()) as { username?: unknown; password?: unknown } | null;
    if (!body || typeof body !== "object" || (body.username !== undefined && typeof body.username !== "string") || (body.password !== undefined && typeof body.password !== "string")) {
      return Response.json({ ok: false, error: "Isi username dan password dengan teks." }, { status: 400 });
    }
    username = (body.username as string | undefined) ?? "";
    password = (body.password as string | undefined) ?? "";
    if (username.length > 128 || password.length > 4096) {
      return Response.json({ ok: false, error: "Username atau password terlalu panjang." }, { status: 400 });
    }
  } catch {
    return Response.json({ ok: false, error: "Permintaan login tidak valid." }, { status: 400 });
  }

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

  return Response.json({ ok: true });
}
