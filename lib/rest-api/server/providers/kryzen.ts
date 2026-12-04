import "server-only";
import { KRYZEN_MODELS } from "@/lib/rest-api/kryzen-models";
import { restFetch } from "@/lib/rest-api/network";
import type { ProviderOutcome } from "@/lib/rest-api/server/services/provider-resolver";

export function isKryzenConfigured(): boolean { return Boolean(process.env.KRYZEN_API_KEY?.trim()); }

/** Fixed model allowlist and server-owned credentials; never proxy caller URLs or source errors. */
export async function runKryzen(model: string, values: Record<string, string>, options: { timeoutMs: number; pathLabel: string; startedAt: number }): Promise<ProviderOutcome> {
  const { pathLabel, startedAt } = options;
  const elapsed = () => Date.now() - startedAt;
  const failure = (status: number, code: string, message: string): ProviderOutcome => ({
    kind: "error", provider: "kryzen", status, code, message, timeMs: elapsed(),
    meta: { path: pathLabel, time_ms: elapsed() },
  });
  if (!isKryzenConfigured()) return failure(503, "PROVIDER_UNAVAILABLE", "Sumber AI belum dikonfigurasi.");
  if (!KRYZEN_MODELS.some(entry => entry.model === model)) return failure(503, "PROVIDER_MODEL_UNAVAILABLE", "Model AI tidak tersedia.");
  const prompt = values.prompt?.trim();
  const maxTokens = values.max_tokens === undefined ? 1024 : Number(values.max_tokens);
  const temperature = values.temperature === undefined ? undefined : Number(values.temperature);
  if (!prompt || prompt.length > 2000 || (values.system?.length ?? 0) > 2000 || !Number.isInteger(maxTokens) || maxTokens < 16 || maxTokens > 4096 || (temperature !== undefined && (!Number.isFinite(temperature) || temperature < 0 || temperature > 2))) {
    return failure(400, "VALIDATION_ERROR", "Periksa prompt, system, max_tokens (16–4096), dan temperature (0–2).");
  }
  const messages = [
    ...(values.system?.trim() ? [{ role: "system", content: values.system.trim() }] : []),
    { role: "user", content: prompt },
  ];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs);
  try {
    const base = new URL(process.env.KRYZEN_BASE_URL || "https://ai.kryzen.site/v1");
    if (base.protocol !== "https:" || base.username || base.password || base.search || base.hash) return failure(503, "PROVIDER_UNAVAILABLE", "Konfigurasi sumber AI tidak valid.");
    const response = await restFetch(`${base.href.replace(/\/$/, "")}/chat/completions`, {
      method: "POST", redirect: "manual", cache: "no-store", signal: controller.signal,
      headers: { authorization: `Bearer ${process.env.KRYZEN_API_KEY!.trim()}`, "content-type": "application/json", accept: "application/json", "user-agent": "Aomi-REST-API/1.0" },
      body: JSON.stringify({ model, messages, max_tokens: maxTokens, stream: false, ...(temperature !== undefined ? { temperature } : {}) }),
    });
    if (!response.ok) {
      if (response.status === 429) return failure(429, "PROVIDER_RATE_LIMITED", "Sumber AI sedang membatasi request. Coba lagi nanti.");
      if (response.status === 404) return failure(503, "PROVIDER_MODEL_UNAVAILABLE", "Model ini sedang tidak tersedia di sumber AI.");
      return failure(502, "PROVIDER_ERROR", "Sumber AI gagal memproses request. Coba lagi nanti.");
    }
    const body = await response.json();
    const choice = body?.choices?.[0];
    const text = choice?.message?.content;
    if (body?.error || typeof text !== "string" || !text.trim()) return failure(502, "PROVIDER_INVALID_RESPONSE", "Sumber AI tidak mengembalikan jawaban teks yang valid.");
    const usage: Record<string, number> = {};
    for (const field of ["prompt_tokens", "completion_tokens", "total_tokens"]) {
      const value = body.usage?.[field];
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) usage[field] = value;
    }
    return {
      kind: "success", provider: "kryzen", timeMs: elapsed(),
      data: { model, response_model: typeof body.model === "string" ? body.model : model, text, finish_reason: typeof choice.finish_reason === "string" ? choice.finish_reason : null, ...(Object.keys(usage).length ? { usage } : {}) },
      meta: { path: pathLabel, time_ms: elapsed() },
    };
  } catch {
    return controller.signal.aborted
      ? failure(504, "PROVIDER_TIMEOUT", "Sumber AI melewati batas waktu. Coba prompt yang lebih singkat.")
      : failure(502, "PROVIDER_ERROR", "Sumber AI tidak dapat dihubungi atau mengembalikan respons tidak valid.");
  } finally { clearTimeout(timer); }
}
