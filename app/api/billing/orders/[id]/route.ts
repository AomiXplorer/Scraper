import { requireUser } from "@/lib/accounts/session";
import { assertSameOrigin, readJsonBody, jsonResponse, errorResponse, RequestError } from "@/lib/accounts/guard";
import { ownedOrder, publicOrder, checkOrder, cancelOrder } from "@/lib/billing/service";
export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, context: Context) {
  try { const user = await requireUser(); const { id } = await context.params; return jsonResponse({ ok: true, order: await publicOrder(await ownedOrder(user.id, id)) }); }
  catch (error) { return errorResponse(error); }
}
export async function POST(request: Request, context: Context) {
  try {
    assertSameOrigin(request); const user = await requireUser(); const { id } = await context.params; const body = await readJsonBody(request);
    if (Object.keys(body).some(key => key !== "action") || !["check", "cancel"].includes(String(body.action))) throw new RequestError(400, "VALIDATION_ERROR", "Action harus check atau cancel. Status pembayaran tidak dapat dikirim dari browser.");
    const order = body.action === "cancel" ? await cancelOrder(user.id, id) : await checkOrder(user.id, id);
    return jsonResponse({ ok: true, order: await publicOrder(order) });
  } catch (error) { return errorResponse(error); }
}
