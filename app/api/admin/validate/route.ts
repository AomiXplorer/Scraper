import { requireAdmin } from "@/lib/auth";
import { createContext, loadModuleFromSource } from "@/lib/scraper/sandbox";
import { ApiError } from "@/lib/scraper/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  try {
    await requireAdmin();
    const body = (await request.json()) as {
      source?: string;
      endpointId?: string;
      input?: Record<string, string>;
    };
    const source = body.source ?? "";
    if (!source.trim()) throw new ApiError("VALIDATION_ERROR", "Send the file contents in source");
    if (source.length > 200 * 1024) throw new ApiError("VALIDATION_ERROR", "Source is larger than 200 KB");

    const module = await loadModuleFromSource({ source, label: "validate.mjs" });

    const endpoints = module.endpoints.map((endpoint) => ({
      id: endpoint.id,
      path: endpoint.path,
      params: endpoint.params ?? [],
    }));

    if (!body.endpointId) {
      return Response.json({ ok: true, meta: module.meta, endpoints });
    }

    const handler = module.handlers[body.endpointId];
    if (typeof handler !== "function") {
      throw new ApiError("VALIDATION_ERROR", `No handler for endpoint "${body.endpointId}"`);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const started = Date.now();

    try {
      const context = createContext({ signal: controller.signal, label: `validate/${body.endpointId}` });
      const data = await handler(context, body.input ?? {});
      return Response.json({
        ok: true,
        meta: module.meta,
        endpoints,
        run: { endpointId: body.endpointId, tookMs: Date.now() - started, data },
      });
    } catch (error) {
      throw new ApiError("SCRAPER_ERROR", (error as Error).message.slice(0, 240));
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json({ ok: false, error: error.message }, { status: error.status });
    }
    return Response.json({ ok: false, error: (error as Error).message }, { status: 400 });
  }
}
