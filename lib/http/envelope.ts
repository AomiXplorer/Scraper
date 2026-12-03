import { ApiError, statusFor, type ErrorCode } from "@/lib/scraper/errors";

export interface ResponseMeta {
  cached: boolean;
  tookMs: number;
  generatedAt: string;
  requestId: string;
}

export interface SuccessBody<T = unknown> {
  success: true;
  source: string;
  version: string;
  endpoint: string;
  data: T;
  message: string;
  meta: ResponseMeta;
}

export interface ErrorBody {
  success: false;
  source: string | null;
  version: string | null;
  endpoint: string | null;
  error: { code: ErrorCode; message: string; hint?: string; details?: unknown };
  meta: ResponseMeta;
}

export function requestId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function success<T>(
  source: string,
  version: string,
  endpoint: string,
  data: T,
  meta: { cached: boolean; tookMs: number; requestId?: string }
): SuccessBody<T> {
  return {
    success: true,
    source,
    version,
    endpoint,
    data,
    message: "Success",
    meta: {
      cached: meta.cached,
      tookMs: meta.tookMs,
      generatedAt: new Date().toISOString(),
      requestId: meta.requestId ?? requestId(),
    },
  };
}

export function failure(
  error: ApiError,
  context: { source?: string | null; version?: string | null; endpoint?: string | null; tookMs?: number }
): { status: number; body: ErrorBody } {
  return {
    status: statusFor(error.code),
    body: {
      success: false,
      source: context.source ?? null,
      version: context.version ?? null,
      endpoint: context.endpoint ?? null,
      error: {
        code: error.code,
        message: error.message,
        ...(error.hint ? { hint: error.hint } : {}),
        ...(error.details !== undefined ? { details: error.details } : {}),
      },
      meta: {
        cached: false,
        tookMs: context.tookMs ?? 0,
        generatedAt: new Date().toISOString(),
        requestId: requestId(),
      },
    },
  };
}
