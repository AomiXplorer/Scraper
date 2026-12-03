#!/usr/bin/env node
/**
 * End to end checks against a running deployment.
 *   BASE_URL=http://localhost:3000 node scripts/test-api.mjs
 *   BASE_URL=https://scraper.aznime.com node scripts/test-api.mjs
 */

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
const KEY = process.env.SCRAPER_API_KEY || "";

let passed = 0;
let failed = 0;

function check(name, condition, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`  ok   ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL ${name}${detail ? ` · ${detail}` : ""}`);
  }
}

async function get(path, headers = {}) {
  const started = Date.now();
  const response = await fetch(BASE + path, {
    headers: { accept: "application/json", ...(KEY ? { "x-api-key": KEY } : {}), ...headers },
  });
  const text = await response.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { status: response.status, body, ms: Date.now() - started, headers: response.headers };
}

const group = (title) => console.log(`\n${title}`);

const index = await get("/api/index");

group("Index");
if (index.status === 404) {
  console.log("  note /api/index is not deployed; reading the registry through a known scraper instead");
}

group("Envelope and status codes");
const missing = await get("/does-not-exist/v1/home");
check("unknown scraper is 404", missing.status === 404, `got ${missing.status}`);
check("unknown scraper returns success:false", missing.body && missing.body.success === false);
check("unknown scraper carries a code", missing.body?.error?.code === "NOT_FOUND", JSON.stringify(missing.body?.error));

const badPath = await get("/anilist/v1/nope");
check("unknown endpoint is 404", badPath.status === 404, `got ${badPath.status}`);

const badParam = await get("/anilist/v1/anime/not-a-number");
check("bad path parameter is 422", badParam.status === 422, `got ${badParam.status}`);
check("bad parameter names the field", /id/.test(badParam.body?.error?.message ?? ""), badParam.body?.error?.message);

group("Live scrapers");
for (const [path, label] of [
  ["/anilist/v1/home", "anilist home"],
  ["/anilist/v1/search?q=naruto", "anilist search"],
  ["/anilist/v1/anime/16498", "anilist anime"],
  ["/anilist/v1/schedule?limit=5", "anilist schedule"],
  ["/anilist/v1/genres", "anilist genres"],
  ["/mangadex/v1/latest?limit=3", "mangadex latest"],
  ["/mangadex/v1/search?q=one%20piece", "mangadex search"],
  ["/mangadex/v1/tags", "mangadex tags"],
]) {
  const result = await get(path);
  check(`${label} 200 + success`, result.status === 200 && result.body?.success === true, `status ${result.status}`);
  check(`${label} under 9s`, result.ms < 9000, `${result.ms}ms`);
  check(`${label} has meta`, Boolean(result.body?.meta?.requestId));
}

group("Cache headers");
const first = await get("/anilist/v1/genres");
const second = await get("/anilist/v1/genres");
check("cache-control present", Boolean(first.headers.get("cache-control")));
check("x-cache present", ["HIT", "MISS"].includes(second.headers.get("x-cache") ?? ""), second.headers.get("x-cache") ?? "none");

group("CORS");
const preflight = await fetch(BASE + "/anilist/v1/home", { method: "OPTIONS" });
check("OPTIONS is 204", preflight.status === 204, `got ${preflight.status}`);
check("CORS origin is open", preflight.headers.get("access-control-allow-origin") === "*");

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
