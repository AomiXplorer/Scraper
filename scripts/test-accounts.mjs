#!/usr/bin/env node
/**
 * End-to-end checks for accounts, API keys, quota, premium access, whitelist and
 * endpoint rules. Runs against a live deployment and cleans up after itself.
 *
 *   BASE_URL=http://localhost:3000 ADMIN_PASSWORD=... node scripts/test-accounts.mjs
 *
 * The deployment must have Upstash configured; a few checks write the expiry
 * directly so an expired key can be tested without waiting a day.
 */

import crypto from "node:crypto";

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/+$/, "");
const ADMIN_EMAIL = process.env.QA_ADMIN_EMAIL || "qa-admin@example.com";
const ADMIN_NAME = process.env.QA_ADMIN_USERNAME || "qaadmin";
const ADMIN_PASS = process.env.QA_ADMIN_PASSWORD || "Qa-admin-pass-123";
const REDIS_URL = process.env.TEST_REDIS_URL || (process.env.UPSTASH_REDIS_REST_URL?.startsWith("http") ? process.env.UPSTASH_REDIS_REST_URL : "");
const REDIS_TOKEN = process.env.TEST_REDIS_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || "";

let passed = 0;
let failed = 0;
const failures = [];

function check(name, condition, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`  ok   ${name}`);
  } else {
    failed += 1;
    failures.push(`${name}${detail ? ` · ${detail}` : ""}`);
    console.log(`  FAIL ${name}${detail ? ` · ${detail}` : ""}`);
  }
}

function cookiesFrom(response) {
  const raw = response.headers.getSetCookie ? response.headers.getSetCookie() : [];
  const jar = {};
  for (const entry of raw) {
    const [pair] = entry.split(";");
    const index = pair.indexOf("=");
    if (index > 0) jar[pair.slice(0, index)] = pair.slice(index + 1);
  }
  return jar;
}

async function request(path, { method = "GET", body, jar, key, headers = {} } = {}) {
  const init = { method, headers: { accept: "application/json", "x-forwarded-for": TEST_IP, ...headers }, cache: "no-store" };
  if (body !== undefined) {
    init.headers["content-type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  if (jar && Object.keys(jar).length) init.headers.cookie = Object.entries(jar).map(([name, value]) => `${name}=${value}`).join("; ");
  if (key) init.headers.authorization = `Bearer ${key}`;
  const response = await fetch(`${BASE}${path}`, init);
  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: response.status, json, text, headers: response.headers, jar: cookiesFrom(response) };
}

async function redis(command) {
  if (!REDIS_URL || !REDIS_TOKEN) return null;
  const response = await fetch(REDIS_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${REDIS_TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify(command),
  });
  const body = await response.json();
  return body.result;
}

const suffix = `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
/**
 * Docs are behind Cloudflare verification in production. Locally the suite can mint
 * the same signed cookie when the deployment shares QA_DOCS_SECRET with TURNSTILE_SECRET.
 */
function docsSessionCookie() {
  const secret = process.env.QA_DOCS_SECRET;
  if (!secret) return null;
  const expires = String(Math.floor(Date.now() / 1000) + 6 * 60 * 60);
  const signature = crypto.createHmac("sha256", secret).update(`docs-access:${expires}`).digest("hex");
  return `${expires}.${signature}`;
}
// A distinct simulated client address keeps the per-IP login/register limiter from
// tripping between repeated local runs. The whitelist checks override it explicitly.
const TEST_IP = `198.18.${Math.floor(Math.random() * 200)}.${Math.floor(Math.random() * 200) + 2}`;
const user = { username: `qa${suffix}`.slice(0, 24), email: `qa-${suffix}@example.com`, password: `Qa-${suffix}-pass` };
const ENDPOINT_ID = "primbon-artinama";
const ENDPOINT_PATH = "/api/v1/primbon/artinama";

const created = { userId: null, adminUserId: null, keyIds: [], endpointTouched: false };

async function cleanup(adminJar) {
  try {
    if (created.endpointTouched) {
      await request("/api/admin/endpoints", { method: "PATCH", jar: adminJar, body: { id: ENDPOINT_ID, access: "free", enabled: true } });
    }
    if (created.userId) {
      await request(`/api/admin/users/${created.userId}`, { method: "DELETE", jar: adminJar });
    }
    if (created.adminUserId) {
      await request(`/api/admin/users/${created.adminUserId}`, { method: "DELETE", jar: adminJar });
    }
  } catch (error) {
    console.log(`  warn cleanup: ${error.message}`);
  }
}

async function main() {
  console.log(`accounts & access checks against ${BASE}`);

  // ---------------------------------------------------------------- register
  const register = await request("/api/auth/register", { method: "POST", body: user });
  check("register returns 201", register.status === 201, `status ${register.status} ${register.text.slice(0, 120)}`);
  const userJar = register.jar;
  created.userId = register.json?.user?.id ?? null;
  check("register sets a session cookie", Boolean(userJar.aomi_session));
  check("registered role is free", register.json?.user?.role === "free");

  const duplicate = await request("/api/auth/register", { method: "POST", body: { ...user, username: `${user.username}x`.slice(0, 24) } });
  check("duplicate email is rejected", duplicate.status === 409, `status ${duplicate.status}`);

  const badLogin = await request("/api/auth/login", { method: "POST", body: { identifier: user.email, password: "wrong-password" } });
  check("wrong password returns 401", badLogin.status === 401, `status ${badLogin.status}`);

  const login = await request("/api/auth/login", { method: "POST", body: { identifier: user.username, password: user.password } });
  check("login by username works", login.status === 200, `status ${login.status}`);

  const me = await request("/api/auth/me", { jar: userJar });
  check("me returns the session user", me.json?.user?.username === user.username);
  check("default quota is 100/day", me.json?.quota?.limit === 100, `limit ${me.json?.quota?.limit}`);

  // --------------------------------------------------------------- free keys
  const freeKeyResponse = await request("/api/account/keys", { method: "POST", jar: userJar, body: { name: "qa-free" } });
  const freeKey = freeKeyResponse.json?.key;
  check("user creates a free key", freeKeyResponse.status === 201 && typeof freeKey === "string" && freeKey.startsWith("aomix_"), `status ${freeKeyResponse.status}`);
  check("generated key is short and prefixed", typeof freeKey === "string" && freeKey.length === 22 && /^aomix_[a-z0-9]{16}$/.test(freeKey), `key ${String(freeKey).slice(0, 12)}…`);

  // Custom bodies are a Premium/admin privilege: a free account must be refused, not silently downgraded.
  const freeCustom = await request("/api/account/keys", { method: "POST", jar: userJar, body: { name: "qa-free-custom", customKey: "aomix_qafree" } });
  check("free account cannot choose a custom key", freeCustom.status === 403 && freeCustom.json?.code === "PREMIUM_REQUIRED", `status ${freeCustom.status} ${freeCustom.json?.code}`);
  check("free key record is typed free", freeKeyResponse.json?.record?.type === "free");
  if (freeKeyResponse.json?.record?.id) created.keyIds.push(freeKeyResponse.json.record.id);

  const escalate = await request("/api/account/keys", { method: "POST", jar: userJar, body: { name: "qa-escalate", type: "premium", expiresIn: "lifetime" } });
  check("user cannot mint a premium key", escalate.json?.record?.type === "free", `type ${escalate.json?.record?.type}`);
  if (escalate.json?.record?.id) created.keyIds.push(escalate.json.record.id);

  // Premium accounts may choose their own key body. Promote the account directly
  // instead of buying a package: activation itself is covered by the billing suite.
  const rawAccount = await redis(["GET", `scr:user:${created.userId}`]);
  const account = rawAccount ? JSON.parse(rawAccount) : null;
  if (account) await redis(["SET", `scr:user:${created.userId}`, JSON.stringify({ ...account, role: "premium" })]);
  const customBody = `qa${suffix}`;
  const premiumCustom = await request("/api/account/keys", { method: "POST", jar: userJar, body: { name: "qa-premium-custom", customKey: `aomix_${customBody}` } });
  check("premium account can choose a custom key", premiumCustom.status === 201 && premiumCustom.json?.key === `aomix_${customBody}`, `status ${premiumCustom.status} ${premiumCustom.text.slice(0, 120)}`);
  check("custom key keeps the free type", premiumCustom.json?.record?.type === "free", `type ${premiumCustom.json?.record?.type}`);
  if (premiumCustom.json?.record?.id) created.keyIds.push(premiumCustom.json.record.id);
  const customAuth = await request(ENDPOINT_PATH, { key: `aomix_${customBody}` });
  check("custom key authorizes", customAuth.status !== 401 && customAuth.status !== 403, `status ${customAuth.status}`);
  const duplicateCustom = await request("/api/account/keys", { method: "POST", jar: userJar, body: { name: "qa-dup", customKey: `aomix_${customBody}` } });
  check("duplicate custom key is rejected", duplicateCustom.status === 409 && duplicateCustom.json?.code === "KEY_TAKEN", `status ${duplicateCustom.status} ${duplicateCustom.json?.code}`);
  const malformedCustom = await request("/api/account/keys", { method: "POST", jar: userJar, body: { name: "qa-bad", customKey: "aomix bad key" } });
  check("malformed custom key is rejected", malformedCustom.status === 400 && malformedCustom.json?.code === "KEY_FORMAT", `status ${malformedCustom.status} ${malformedCustom.json?.code}`);
  const overlongCustom = await request("/api/account/keys", { method: "POST", jar: userJar, body: { name: "qa-long", customKey: "a".repeat(129) } });
  check("overlong custom key is rejected", overlongCustom.status === 400 && overlongCustom.json?.code === "KEY_FORMAT", `status ${overlongCustom.status} ${overlongCustom.json?.code}`);
  if (account) await redis(["SET", `scr:user:${created.userId}`, JSON.stringify(account)]);

  const anonymousList = await request("/api/auth/me");
  check("me without a session is empty", anonymousList.json?.user === null);

  // ------------------------------------------------------------ key rejection
  const bogus = await request(ENDPOINT_PATH, { key: "aomix_notarealkey00" });
  check("invalid key returns 401", bogus.status === 401 && bogus.json?.error?.code === "INVALID_API_KEY", `status ${bogus.status}`);

  const freeCall = await request(ENDPOINT_PATH, { key: freeKey });
  check("free key passes auth on a free endpoint", freeCall.status !== 401 && freeCall.status !== 403, `status ${freeCall.status}`);

  // ------------------------------------------------------------------- admin
  // The env-password login is behind Turnstile, which a local run cannot solve.
  // A user whose email is in ADMIN_EMAILS gets the admin role, which exercises the
  // same requireAdmin() gate as the dashboard.
  let adminLogin = await request("/api/auth/login", { method: "POST", body: { identifier: ADMIN_EMAIL, password: ADMIN_PASS } });
  if (adminLogin.status === 401) {
    adminLogin = await request("/api/auth/register", { method: "POST", body: { username: ADMIN_NAME, email: ADMIN_EMAIL, password: ADMIN_PASS } });
  }
  const adminJar = adminLogin.jar;
  created.adminUserId = adminLogin.json?.user?.id ?? null;
  check("admin account has the admin role", adminLogin.json?.user?.role === "admin", `role ${adminLogin.json?.user?.role}`);

  const unauthenticatedAdmin = await request("/api/admin/users");
  check("admin API rejects anonymous calls", unauthenticatedAdmin.status === 401, `status ${unauthenticatedAdmin.status}`);

  const premiumResponse = await request("/api/admin/keys", {
    method: "POST",
    jar: adminJar,
    body: { userId: created.userId, name: "qa-premium", type: "premium", expiresIn: "30" },
  });
  const premiumKey = premiumResponse.json?.key;
  check("admin issues a premium key", premiumResponse.status === 201 && premiumResponse.json?.record?.type === "premium", `status ${premiumResponse.status}`);
  if (premiumResponse.json?.record?.id) created.keyIds.push(premiumResponse.json.record.id);

  const adminCustom = await request("/api/admin/keys", { method: "POST", jar: adminJar, body: { userId: created.userId, name: "qa-admin-custom", type: "free", customKey: `aomix_adm${suffix}` } });
  check("admin can issue a custom key", adminCustom.status === 201 && adminCustom.json?.key === `aomix_adm${suffix}`, `status ${adminCustom.status} ${adminCustom.text.slice(0, 120)}`);
  if (adminCustom.json?.record?.id) created.keyIds.push(adminCustom.json.record.id);

  const userCannotAdmin = await request("/api/admin/keys", { method: "POST", jar: userJar, body: { name: "nope", type: "premium" } });
  check("user session cannot call admin key API", userCannotAdmin.status === 401 || userCannotAdmin.status === 403, `status ${userCannotAdmin.status}`);

  // -------------------------------------------------------- endpoint access
  const makePremium = await request("/api/admin/endpoints", { method: "PATCH", jar: adminJar, body: { id: ENDPOINT_ID, access: "premium" } });
  created.endpointTouched = true;
  check("admin marks an endpoint premium", makePremium.status === 200 && makePremium.json?.config?.access === "premium", `status ${makePremium.status}`);

  const freeOnPremium = await request(ENDPOINT_PATH, { key: freeKey });
  check("free key is rejected on premium endpoint", freeOnPremium.status === 403 && freeOnPremium.json?.error?.code === "PREMIUM_REQUIRED", `status ${freeOnPremium.status} code ${freeOnPremium.json?.error?.code}`);

  const anonOnPremium = await request(ENDPOINT_PATH);
  check("anonymous is rejected on premium endpoint", anonOnPremium.status === 401 && anonOnPremium.json?.error?.code === "API_KEY_REQUIRED", `status ${anonOnPremium.status}`);

  const anonOnFree = await request("/api/v1/primbon/artinama?nama=putu");
  check("anonymous is rejected on free endpoint too", anonOnFree.status === 401 && anonOnFree.json?.error?.code === "API_KEY_REQUIRED", `status ${anonOnFree.status}`);

  const premiumOnPremium = await request(ENDPOINT_PATH, { key: premiumKey });
  check("premium key passes the premium gate", premiumOnPremium.status !== 403, `status ${premiumOnPremium.status}`);

  const premiumOnFree = await request("/api/v1/primbon/cek_potensi_penyakit", { key: premiumKey });
  check("premium key also works on free endpoints", premiumOnFree.status !== 401 && premiumOnFree.status !== 403, `status ${premiumOnFree.status}`);

  // ---------------------------------------------------------------- expiry
  const expiredResponse = await request("/api/admin/keys", {
    method: "POST",
    jar: adminJar,
    body: { userId: created.userId, name: "qa-expired", type: "premium", expiresIn: "1" },
  });
  const expiredKey = expiredResponse.json?.key;
  const expiredId = expiredResponse.json?.record?.id;
  if (expiredId) {
    created.keyIds.push(expiredId);
    const record = await redis(["GET", `scr:key:${expiredId}`]);
    if (record) {
      const parsed = JSON.parse(record);
      parsed.expires_at = new Date(Date.now() - 86_400_000).toISOString();
      await redis(["SET", `scr:key:${expiredId}`, JSON.stringify(parsed)]);
    }
  }
  const expiredCall = await request(ENDPOINT_PATH, { key: expiredKey });
  check("expired key returns 410", expiredCall.status === 410 && expiredCall.json?.error?.code === "API_KEY_EXPIRED", `status ${expiredCall.status} code ${expiredCall.json?.error?.code}`);

  // ----------------------------------------------------------------- quota
  await request("/api/admin/endpoints", { method: "PATCH", jar: adminJar, body: { id: ENDPOINT_ID, access: "free" } });
  await request(`/api/admin/users/${created.userId}`, { method: "PATCH", jar: adminJar, body: { quota: 2 } });
  const today = new Date().toISOString().slice(0, 10);
  await redis(["DEL", `scr:usage:${created.userId}:${today}`]);

  const first = await request(ENDPOINT_PATH, { key: freeKey });
  const second = await request(ENDPOINT_PATH, { key: freeKey });
  const third = await request(ENDPOINT_PATH, { key: freeKey });
  check("first two requests under a 2/day quota pass", first.status !== 429 && second.status !== 429, `${first.status}, ${second.status}`);
  check("third request hits the daily quota", third.status === 429 && third.json?.error?.code === "DAILY_QUOTA_EXCEEDED", `status ${third.status} code ${third.json?.error?.code}`);
  check("quota error carries limit and reset", third.json?.error?.details?.limit === "2" && Boolean(third.json?.error?.details?.reset_at), JSON.stringify(third.json?.error?.details ?? {}));
  check("quota headers are present", third.headers.get("x-quota-limit") === "2", `x-quota-limit ${third.headers.get("x-quota-limit")}`);

  await request(`/api/admin/users/${created.userId}`, { method: "PATCH", jar: adminJar, body: { quota: "unlimited" } });
  const unlimited = await request(ENDPOINT_PATH, { key: freeKey });
  check("unlimited quota stops returning 429", unlimited.status !== 429, `status ${unlimited.status}`);

  // ------------------------------------------------------------- whitelist
  await request("/api/account/whitelist", { method: "POST", jar: userJar, body: { ip: "203.0.113.9" } });
  const whitelistOn = await request("/api/account/whitelist", { method: "POST", jar: userJar, body: { enabled: true } });
  check("whitelist can be enabled with an IP", whitelistOn.status === 200 && whitelistOn.json?.whitelist?.enabled === true, `status ${whitelistOn.status}`);

  const blockedIp = await request(ENDPOINT_PATH, { key: freeKey, headers: { "x-forwarded-for": "198.51.100.7" } });
  check("unlisted IP is rejected", blockedIp.status === 403 && blockedIp.json?.error?.code === "IP_NOT_ALLOWED", `status ${blockedIp.status} code ${blockedIp.json?.error?.code}`);

  const allowedIp = await request(ENDPOINT_PATH, { key: freeKey, headers: { "x-forwarded-for": "203.0.113.9" } });
  check("whitelisted IP passes", allowedIp.status !== 403, `status ${allowedIp.status}`);

  await request("/api/account/whitelist", { method: "POST", jar: userJar, body: { enabled: false } });

  // ---------------------------------------------------------------- revoke
  const revoke = await request(`/api/account/keys/${created.keyIds[0]}`, { method: "DELETE", jar: userJar });
  check("user can revoke their own key", revoke.status === 200, `status ${revoke.status}`);
  const revokedCall = await request(ENDPOINT_PATH, { key: freeKey });
  check("revoked key is rejected", revokedCall.status === 401, `status ${revokedCall.status}`);

  const otherUserKey = await request(`/api/account/keys/${created.keyIds[1]}`, { method: "DELETE", jar: {} });
  check("anonymous cannot revoke a key", otherUserKey.status === 401 || otherUserKey.status === 403, `status ${otherUserKey.status}`);

  // -------------------------------------------------------- disabled endpoint
  await request("/api/admin/endpoints", { method: "PATCH", jar: adminJar, body: { id: ENDPOINT_ID, enabled: false } });
  const disabled = await request(ENDPOINT_PATH, { key: premiumKey });
  check("disabled endpoint returns 503", disabled.status === 503 && disabled.json?.error?.code === "ENDPOINT_DISABLED", `status ${disabled.status} code ${disabled.json?.error?.code}`);
  await request("/api/admin/endpoints", { method: "PATCH", jar: adminJar, body: { id: ENDPOINT_ID, enabled: true, access: "free" } });
  created.endpointTouched = false;

  // ------------------------------------------------------------------ pages
  const docsCookie = docsSessionCookie();
  const docsHeaders = docsCookie ? { cookie: `aomi_docs_verified=${docsCookie}` } : {};
  const docs = await request("/docs", { headers: docsHeaders });
  const docsGated = docs.text.includes("Verifikasi API Docs");
  const docsOk = docs.status === 200 && (docs.text.includes("Semua endpoint") || (!docsCookie && docsGated));
  check("docs page renders", docsOk, `status ${docs.status}`);
  const detail = await request(`/docs/rest/${ENDPOINT_ID}`, { headers: docsHeaders });
  const detailGated = detail.text.includes("Verifikasi API Docs");
  const detailOk = detail.status === 200 && (detail.text.includes("API Playground") || (!docsCookie && detailGated));
  check("endpoint detail renders", detailOk, `status ${detail.status}`);
  const index = await request("/api/v1");
  check("endpoint index still works", index.status === 200 && index.json?.success === true, `status ${index.status}`);

  // --------------------------------------------------------------- cleanup
  await cleanup(adminJar);

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) {
    console.log(failures.map((item) => ` - ${item}`).join("\n"));
    process.exitCode = 1;
  }
}

main().catch(async (error) => {
  console.error(error);
  await cleanup({});
  process.exitCode = 1;
});
