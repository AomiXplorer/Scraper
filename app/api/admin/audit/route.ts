import { requireAdmin } from "@/lib/auth";
import { recentAudit } from "@/lib/accounts/store";
import { errorResponse, jsonResponse } from "@/lib/accounts/guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    await requireAdmin();
    const limit = Math.min(Math.max(Number(new URL(request.url).searchParams.get("limit")) || 100, 1), 500);
    const entries = await recentAudit(limit);
    return jsonResponse({ ok: true, entries });
  } catch (error) {
    return errorResponse(error);
  }
}
