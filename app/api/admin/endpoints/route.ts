import { adminActor, requireAdmin } from "@/lib/auth";
import { ENDPOINTS, CATEGORIES } from "@/lib/rest-api/catalog";
import { endpointRules, recordAudit } from "@/lib/accounts/store";
import { assertSameOrigin, errorResponse, jsonResponse, readJsonBody, RequestError } from "@/lib/accounts/guard";
import { DEFAULT_LIMITED_DAILY_CAP, type EndpointAccess, type EndpointConfig } from "@/lib/accounts/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACCESS: EndpointAccess[] = ["free", "premium", "limited", "disabled"];

function publicPath(upstreamPath: string): string {
  return `/api/v1${upstreamPath.replace(/^\/api/, "")}`;
}

function isAccess(value: unknown): value is EndpointAccess {
  return typeof value === "string" && ACCESS.includes(value as EndpointAccess);
}

export async function GET(): Promise<Response> {
  try {
    await requireAdmin();
    const stored = await endpointRules.all();
    const endpoints = ENDPOINTS.map((endpoint) => {
      const config: EndpointConfig = stored[endpoint.id] ?? {
        endpoint_id: endpoint.id,
        access: "free",
        enabled: true,
        daily_limit: DEFAULT_LIMITED_DAILY_CAP,
        updated_at: new Date(0).toISOString(),
        updated_by: null,
      };
      return {
        id: endpoint.id,
        name: endpoint.name,
        path: publicPath(endpoint.upstreamPath),
        category: endpoint.category,
        method: endpoint.method,
        tags: endpoint.tags,
        config,
      };
    });
    return jsonResponse({ ok: true, endpoints, categories: CATEGORIES, access_types: ACCESS });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request): Promise<Response> {
  try {
    assertSameOrigin(request);
    await requireAdmin();
    const actor = await adminActor();
    const body = await readJsonBody(request);

    const access = body.access === undefined ? undefined : body.access;
    if (access !== undefined && !isAccess(access)) throw new RequestError(400, "VALIDATION_ERROR", "Access harus free, premium, limited, atau disabled.");

    let dailyLimit: number | null | undefined;
    if (body.daily_limit !== undefined) {
      if (body.daily_limit === null) dailyLimit = null;
      else {
        const value = Number(body.daily_limit);
        if (!Number.isFinite(value) || value < 1 || value > 1_000_000) throw new RequestError(400, "VALIDATION_ERROR", "Batas harian harus antara 1 dan 1.000.000.");
        dailyLimit = Math.floor(value);
      }
    }

    const enabled = body.enabled === undefined ? undefined : body.enabled === true;

    let description: string | null | undefined;
    if (body.description !== undefined) {
      if (body.description === null || body.description === "") description = null;
      else if (typeof body.description !== "string") throw new RequestError(400, "VALIDATION_ERROR", "Deskripsi harus teks.");
      else if (body.description.length > 600) throw new RequestError(400, "VALIDATION_ERROR", "Deskripsi maksimal 600 karakter.");
      else description = body.description.trim();
    }

    let docCategory: string | null | undefined;
    if (body.doc_category !== undefined) {
      if (body.doc_category === null || body.doc_category === "") docCategory = null;
      else if (typeof body.doc_category !== "string" || !CATEGORIES.some((item) => item.key === body.doc_category)) {
        throw new RequestError(400, "VALIDATION_ERROR", "Kategori dokumentasi tidak dikenal.");
      } else docCategory = body.doc_category;
    }

    const patch = { access: access as EndpointAccess | undefined, enabled, daily_limit: dailyLimit, description, doc_category: docCategory };

    // Bulk update by category keeps the admin panel usable with 500+ endpoints.
    if (typeof body.category === "string" && body.category) {
      if (access === undefined) throw new RequestError(400, "VALIDATION_ERROR", "Pilih access untuk update per kategori.");
      const targets = ENDPOINTS.filter((endpoint) => endpoint.category === body.category);
      if (targets.length === 0) throw new RequestError(404, "NOT_FOUND", "Kategori tidak ditemukan.");
      const updated = await Promise.all(
        targets.map((endpoint) => endpointRules.setAccess(endpoint.id, { access, enabled, daily_limit: dailyLimit }, actor))
      );
      await recordAudit("endpoint.category_access", { category: body.category, access, count: updated.length, actor });
      return jsonResponse({ ok: true, updated: updated.length });
    }

    const endpointId = typeof body.id === "string" ? body.id : "";
    if (!ENDPOINTS.some((endpoint) => endpoint.id === endpointId)) throw new RequestError(404, "NOT_FOUND", "Endpoint tidak ditemukan.");
    if (access === undefined && enabled === undefined && dailyLimit === undefined && description === undefined && docCategory === undefined) {
      throw new RequestError(400, "VALIDATION_ERROR", "Tidak ada perubahan yang dikirim.");
    }

    const before = await endpointRules.effective(endpointId);
    const config = await endpointRules.setAccess(endpointId, patch, actor);
    await recordAudit("endpoint.access_update", {
      endpoint_id: endpointId,
      from: { access: before.access, enabled: before.enabled, daily_limit: before.daily_limit, description: before.description ?? null, doc_category: before.doc_category ?? null },
      to: { access: config.access, enabled: config.enabled, daily_limit: config.daily_limit, description: config.description ?? null, doc_category: config.doc_category ?? null },
      actor,
    });

    return jsonResponse({ ok: true, config });
  } catch (error) {
    return errorResponse(error);
  }
}
