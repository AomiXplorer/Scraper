import { cookies } from "next/headers";
import { ADMIN_COOKIE, adminConfigured, checkPassword, createSessionValue } from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  if (!adminConfigured()) {
    return Response.json(
      { ok: false, error: "Admin is not configured. Set ADMIN_PASSWORD and ADMIN_SESSION_SECRET." },
      { status: 503 }
    );
  }

  let password = "";
  try {
    const body = (await request.json()) as { password?: string };
    password = body.password ?? "";
  } catch {
    return Response.json({ ok: false, error: "Expected a JSON body" }, { status: 400 });
  }

  if (!checkPassword(password)) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    return Response.json({ ok: false, error: "That password does not match" }, { status: 401 });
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
