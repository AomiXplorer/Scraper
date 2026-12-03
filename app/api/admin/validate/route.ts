import { requireAdmin } from "@/lib/auth";
import { createContext, loadModuleFromSource } from "@/lib/scraper/sandbox";
import { ApiError } from "@/lib/scraper/errors";
import { buildInput } from "@/lib/runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  try {
    await requireAdmin();
    const body = (await request.json()) as {
      source?: string;
      endpointId?: string;
      input?: Record<string, string>;
      filename?: string;
    };
    const source = body.source ?? "";
    if (!source.trim()) throw new ApiError("VALIDATION_ERROR", "Send the file contents in source");
    if (Buffer.byteLength(source, "utf8") > 200 * 1024) throw new ApiError("VALIDATION_ERROR", "Source is larger than 200 KB");

    const module = await loadModuleFromSource({ source, label: body.filename || "validate.mjs" });

    const endpoints = module.endpoints.map((endpoint) => ({
      id: endpoint.id,
      path: endpoint.path,
      params: endpoint.params ?? [],
    }));

    if (!body.endpointId) {
      return Response.json({ ok: true, meta: module.meta, endpoints, format: module.format });
    }

    const handler = module.handlers[body.endpointId];
    if (typeof handler !== "function") {
      throw new ApiError("VALIDATION_ERROR", `No handler for endpoint "${body.endpointId}"`);
    }

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const deadline = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new ApiError("SOURCE_TIMEOUT", "The scraper did not finish within 9000ms"));
      }, 9000);
    });
    const started = Date.now();

    try {
      const context = createContext({ signal: controller.signal, label: `validate/${body.endpointId}` });
      const spec = module.endpoints.find(endpoint => endpoint.id === body.endpointId)!;
      const input = buildInput(spec, {}, new URLSearchParams(body.input ?? {}));
      const data = await Promise.race([handler(context, input), deadline]);
      return Response.json({
        ok: true,
        meta: module.meta,
        endpoints,
        run: { endpointId: body.endpointId, tookMs: Date.now() - started, data },
      });
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError("SCRAPER_ERROR", (error as Error).message.slice(0, 240));
    } finally {
      clearTimeout(timer!);
    }
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json({ ok: false, error: error.message }, { status: error.status });
    }
    return Response.json({ ok: false, error: (error as Error).message }, { status: 400 });
  }
}
