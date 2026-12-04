import { requireUser } from "@/lib/accounts/session";
import { assertSameOrigin, readJsonBody, jsonResponse, errorResponse, RequestError, clientIp } from "@/lib/accounts/guard";
import { createOrder, latestOrder, publicOrder } from "@/lib/billing/service";
import { rateLimit } from "@/lib/rate-limit";
export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";
export async function GET() {
  try { const user = await requireUser(); const order = await latestOrder(user.id); return jsonResponse({ ok: true, order: order ? await publicOrder(order) : null }); }
  catch (error) { return errorResponse(error); }
}
export async function POST(request: Request) {
  try {
    assertSameOrigin(request); const user = await requireUser(); const body = await readJsonBody(request);
    if (Object.keys(body).some(key => key !== "plan_id")) throw new RequestError(400, "VALIDATION_ERROR", "Kirim plan_id saja. Harga dan aktivasi ditentukan server.");
    const limits = await Promise.all([rateLimit(`billing:create:${user.id}`, 5, 600000), rateLimit(`billing:ip:${clientIp(request)}`, 12, 600000)]);
    if (limits.some(limit => !limit.allowed)) throw new RequestError(429, "RATE_LIMITED", "Terlalu banyak percobaan checkout. Tunggu beberapa menit.");
    return jsonResponse({ ok: true, order: await publicOrder(await createOrder(user.id, body.plan_id)) });
  } catch (error) { return errorResponse(error); }
}
