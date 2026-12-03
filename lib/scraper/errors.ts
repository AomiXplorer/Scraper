export type ErrorCode =
  | "BAD_REQUEST"
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "METHOD_NOT_ALLOWED"
  | "RATE_LIMITED"
  | "SOURCE_ERROR"
  | "SOURCE_TIMEOUT"
  | "SCRAPER_ERROR"
  | "SCRAPER_DISABLED"
  | "INTERNAL";

const STATUS: Record<ErrorCode, number> = {
  BAD_REQUEST: 400,
  VALIDATION_ERROR: 422,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  RATE_LIMITED: 429,
  SOURCE_ERROR: 502,
  SOURCE_TIMEOUT: 504,
  SCRAPER_ERROR: 500,
  SCRAPER_DISABLED: 403,
  INTERNAL: 500,
};

export class ApiError extends Error {
  code: ErrorCode;
  status: number;
  details?: unknown;
  hint?: string;

  constructor(code: ErrorCode, message: string, options?: { details?: unknown; hint?: string }) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = STATUS[code];
    this.details = options?.details;
    this.hint = options?.hint;
  }
}

export function statusFor(code: ErrorCode): number {
  return STATUS[code];
}

export function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (("name" in error && (error as { name?: string }).name === "AbortError") ||
      ("name" in error && (error as { name?: string }).name === "TimeoutError"))
  );
}
