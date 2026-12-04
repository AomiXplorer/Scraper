import { isIP } from "node:net";
import { assertSameOrigin, errorResponse, jsonResponse, readJsonBody, RequestError, requireString } from "@/lib/accounts/guard";
import { recordAudit, whitelist } from "@/lib/accounts/store";
import { requireUser } from "@/lib/accounts/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_IPS = 20;

export async function GET(): Promise<Response> {
  try {
    const user = await requireUser();
    const [ips, enabled] = await Promise.all([whitelist.list(user.id), whitelist.enabled(user.id)]);
    return jsonResponse({ ok: true, whitelist: { enabled, ips } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const body = await readJsonBody(request);

    if (body.enabled !== undefined) {
      const enabled = body.enabled === true;
      if (enabled) {
        const ips = await whitelist.list(user.id);
        if (ips.length === 0) throw new RequestError(400, "WHITELIST_EMPTY", "Tambahkan minimal satu IP sebelum mengaktifkan whitelist.");
      }
      await whitelist.setEnabled(user.id, enabled);
      await recordAudit("whitelist.toggle", { user_id: user.id, enabled });
      return jsonResponse({ ok: true, whitelist: { enabled, ips: await whitelist.list(user.id) } });
    }

    const ip = requireString(body.ip, "Alamat IP", 45).trim();
    if (isIP(ip) === 0) throw new RequestError(400, "VALIDATION_ERROR", "Alamat IP tidak valid (IPv4 atau IPv6).");
    const ips = await whitelist.list(user.id);
    if (!ips.includes(ip) && ips.length >= MAX_IPS) throw new RequestError(400, "WHITELIST_LIMIT", `Maksimal ${MAX_IPS} IP.`);
    await whitelist.add(user.id, ip);
    await recordAudit("whitelist.add", { user_id: user.id, ip });
    return jsonResponse({ ok: true, whitelist: { enabled: await whitelist.enabled(user.id), ips: await whitelist.list(user.id) } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request): Promise<Response> {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const ip = (new URL(request.url).searchParams.get("ip") ?? "").trim();
    if (isIP(ip) === 0) throw new RequestError(400, "VALIDATION_ERROR", "Alamat IP tidak valid.");
    await whitelist.remove(user.id, ip);
    await recordAudit("whitelist.remove", { user_id: user.id, ip });
    return jsonResponse({ ok: true, whitelist: { enabled: await whitelist.enabled(user.id), ips: await whitelist.list(user.id) } });
  } catch (error) {
    return errorResponse(error);
  }
}
