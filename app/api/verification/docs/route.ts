import { cookies } from "next/headers";
import { clientIp, hashIp } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { createDocsSession, DOCS_COOKIE, DOCS_SESSION_SECONDS, VerificationError, verifyTurnstile } from "@/lib/verification";

export const runtime = "nodejs";
export async function POST(request: Request): Promise<Response> {
  const headers = { "cache-control": "no-store" };
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return Response.json({ ok: false, error: "Permintaan harus berasal dari situs ini." }, { status: 403, headers });
  const ip = clientIp(request), limit = await rateLimit(`docs-verify:${hashIp(ip)}`, 20);
  if (!limit.allowed) return Response.json({ ok: false, error: "Terlalu banyak percobaan. Tunggu sebentar." }, { status: 429, headers: { ...headers, "retry-after": String(Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000))) } });
  try {
    const body = await request.json();
    await verifyTurnstile(body?.token, "docs_access", ip);
    (await cookies()).set(DOCS_COOKIE, createDocsSession(), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/docs", maxAge: DOCS_SESSION_SECONDS });
    return Response.json({ ok: true }, { headers });
  } catch (error) {
    return Response.json({ ok: false, error: error instanceof VerificationError ? error.message : "Permintaan verifikasi tidak valid." }, { status: error instanceof VerificationError ? error.status : 400, headers });
  }
}
