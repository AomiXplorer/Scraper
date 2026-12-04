import type { Metadata } from "next";

export const metadata: Metadata = { title: "Errors and status codes" };

const CODES: { code: string; status: string; when: string }[] = [
  { code: "BAD_REQUEST", status: "400", when: "The request could not be parsed at all." },
  { code: "VALIDATION_ERROR", status: "422", when: "A required parameter is missing, a number is not a number, or a value is too long." },
  { code: "UNAUTHORIZED", status: "401", when: "A key is required but absent, or the key is not valid." },
  { code: "FORBIDDEN", status: "403", when: "The caller may not do this, for example an admin route without a session." },
  { code: "NOT_FOUND", status: "404", when: "No scraper at that slug and version, or no endpoint at that path." },
  { code: "METHOD_NOT_ALLOWED", status: "405", when: "Only GET and OPTIONS are served." },
  { code: "SCRAPER_DISABLED", status: "403", when: "The scraper is registered but switched off." },
  { code: "RATE_LIMITED", status: "429", when: "The per minute window for this caller is spent." },
  { code: "SOURCE_ERROR", status: "502", when: "The upstream site answered with an error, or refused the request." },
  { code: "SOURCE_TIMEOUT", status: "504", when: "The upstream did not answer inside the request budget." },
  { code: "SCRAPER_ERROR", status: "500", when: "The scraper handler threw, usually a selector that no longer matches." },
  { code: "INTERNAL", status: "500", when: "The platform itself failed before or after the scraper ran." },
  { code: "INVALID_API_KEY", status: "401", when: "The key is unknown, malformed, or does not exist in the store." },
  { code: "API_KEY_REVOKED", status: "401", when: "The key was revoked from the dashboard or the admin panel." },
  { code: "API_KEY_EXPIRED", status: "410", when: "The key passed its expiration date. Ask an admin to extend it or issue a new one." },
  { code: "PREMIUM_REQUIRED", status: "403", when: "The endpoint is Premium and the key is Free, expired, or revoked." },
  { code: "IP_NOT_ALLOWED", status: "403", when: "The account has an IP whitelist enabled and this address is not on it." },
  { code: "ACCOUNT_DISABLED", status: "403", when: "The account that owns the key was disabled by an admin." },
  { code: "DAILY_QUOTA_EXCEEDED", status: "429", when: "The account used its daily quota. The body carries limit, used, remaining and reset time." },
  { code: "ENDPOINT_LIMIT_EXCEEDED", status: "429", when: "A Limited endpoint reached its own daily cap for this account." },
  { code: "ENDPOINT_DISABLED", status: "503", when: "An admin switched the endpoint off." },
];

export default function ErrorsPage() {
  return (
    <article className="prose">
      <h1 style={{ fontSize: "var(--text-display-s)" }}>Errors and status codes</h1>
      <p className="notice">REST API <code>/api/v1</code> memakai <code>400 VALIDATION_ERROR</code> untuk input yang tidak valid, <code>404 ENDPOINT_NOT_FOUND</code> untuk fitur yang tidak ditemukan, dan <code>503 PROVIDER_UNAVAILABLE</code> bila koneksi sumber belum disiapkan. Kegagalan sumber mendapat 502/504. Scraper mandiri tetap memakai kontrak error di bawah.</p>
      <p className="lede" style={{ marginTop: "var(--space-md)" }}>
        One shape for every failure. The HTTP status is the category; the code is the exact reason.
      </p>

      <pre className="code-block">{`{
  "success": false,
  "source": "anilist",
  "version": "v1",
  "endpoint": "anime",
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Path parameter \\"id\\" must be a number",
    "hint": "Numeric ids only, up to 10 digits."
  },
  "meta": { "cached": false, "tookMs": 3, "generatedAt": "...", "requestId": "..." }
}`}</pre>

      <h2>Every code</h2>
      <table className="table">
        <thead>
          <tr>
            <th>Code</th>
            <th>HTTP</th>
            <th>When it happens</th>
          </tr>
        </thead>
        <tbody>
          {CODES.map((row) => (
            <tr key={row.code}>
              <td>
                <span className="mono">{row.code}</span>
              </td>
              <td>{row.status}</td>
              <td>{row.when}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>What to do with them</h2>
      <ul>
        <li>
          <code>VALIDATION_ERROR</code> is yours: fix the parameter. Retrying changes nothing.
        </li>
        <li>
          <code>SOURCE_ERROR</code> and <code>SOURCE_TIMEOUT</code> are upstream. One retry with backoff
          is reasonable, a loop is not.
        </li>
        <li>
          <code>SCRAPER_ERROR</code> means the scraper is broken against its source. It is reported on
          the admin dashboard with the message that was thrown.
        </li>
        <li>
          <code>RATE_LIMITED</code> carries the reset time. Sleep until then instead of hammering.
        </li>
      </ul>
    </article>
  );
}
