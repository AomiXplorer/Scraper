# Scraper.Aznime.com

A scraper registry that turns `.mjs` files into versioned REST endpoints, with generated
documentation, an API playground, an admin dashboard and an API key system. Built with
Next.js route handlers on the Node runtime, deployed to Vercel, with Upstash Redis for
keys, logs and uploaded sources.

Live: https://vierraapi.my.id

```
GET https://vierraapi.my.id/anilist/v1/home
GET https://vierraapi.my.id/anilist/v1/search?q=naruto
GET https://vierraapi.my.id/mangadex/v1/latest?limit=6
```

## Accounts, API keys and premium access

The platform has real accounts, not just an admin password:

- Register and sign in at `/register` and `/login` (bcrypt, signed HttpOnly session, Redis-backed so it can be revoked).
- `/dashboard` shows the account, the daily quota, every API key and the IP whitelist.
- Users can mint **Free** keys. **Premium** keys are issued automatically after verified checkout or by an admin from `/admin`, per key,
  with an expiration (1/7/30/90/180/365 days, a custom date, or lifetime).
- Free registration automatically issues an `aomix_` key followed by 16 random base36 characters (~82 bits of entropy). The registration response returns it once and the browser keeps it in the existing session vault for Docs.
- Premium/admin accounts choose the **entire** custom secret: 1–128 visible ASCII characters without spaces. Case and symbols are preserved, no prefix is required, and `Vierraachans` remains `Vierraachans`. Free accounts cannot choose custom secrets. Key-name inputs are not required.
- Creation and custom rotation claim the key hash atomically. Duplicate secrets return `409 KEY_TAKEN` without replacing another account's mapping. `POST /api/account/keys/:id` accepts `customKey` for owned keys, preserving type, expiry and account quota while retiring the old secret.
- Key bodies, hashing and validation live in `lib/accounts/key-format.ts`; the secret is
  only ever returned once and only its SHA-256 hash is stored.
- Premium access comes from a valid Premium key or the account's active Premium/Admin role.
  A purchase applies one shared package quota across every key owned by that account.
- Without an active purchased package, quota defaults to 100 requests per account per day,
  reset at 00:00 UTC and counted atomically in Redis. Admin overrides remain supported.
  Paid package quotas are total allowances over the package lifetime; they do not reset daily.
- Endpoint access (`free`, `premium`, `limited`, `disabled`) is stored in Redis and edited from
  the admin panel, so no code change is needed to move an endpoint behind Premium.
- Every request goes through one authorization path: `lib/accounts/access.ts`.

Error contract for access: `401 INVALID_API_KEY`, `403 PREMIUM_REQUIRED` / `IP_NOT_ALLOWED` /
`ACCOUNT_DISABLED`, `410 API_KEY_EXPIRED`, `429 DAILY_QUOTA_EXCEEDED`, `503 ENDPOINT_DISABLED`.

## Automatic QRIS checkout

`/docs/pricing` uses Felixpedia's documented deposit API. Customers must sign in.
The source key belongs to the merchant account and is stored as a server-only
`FELIXPEDIA_API_KEY` secret; `FELIXPEDIA_BASE_URL` defaults to
`https://felixpedia.orderhostid.my.id`. The gateway credits its merchant account's
deposit balance; payout management stays in the gateway's own dashboard.

| Plan | Price (IDR) | Total requests | Duration after activation |
| --- | ---: | ---: | --- |
| Starter | 5,000 | 5,000 | 30 days |
| Reguler | 10,000 | 10,000 | 30 days |
| Bulanan | 15,000 | Unlimited | 30 days |
| Lifetime | 30,000 | Unlimited | Lifetime |

- `POST /api/billing/orders` accepts only `plan_id`. Prices and limits come from
  the shared server catalogue. Pending checkouts are reused across tabs.
- `GET /api/billing/orders` restores the account's pending invoice or receipt.
- `GET /api/billing/orders/:id` returns only an invoice owned by the signed-in user.
- `POST /api/billing/orders/:id` accepts only `action: "check"` or `"cancel"`.
  Browser-supplied payment status, amount and deposit IDs are rejected.
- The server calls the documented `/api/deposit/status` endpoint using its secret
  and the deposit ID bound during invoice creation. Only an authenticated response
  with `success: true` and `status: "success"` activates anything. Redirects, unknown
  statuses, HTTP errors and mismatched creation amounts fail closed.
- Invoice timestamps accept ISO strings or Unix milliseconds/seconds, and canonical
  numeric strings are normalized before comparing amounts. QR images support HTTPS
  URLs, relative service URLs and PNG/JPEG/WebP base64. Trusted source invoice fields
  are retained privately before normalization. Missing QR/expiry display fields keep
  the existing invoice pending and recoverable; they never silently create a second
  deposit or activate a package without server verification.
- `status` is normalized case-insensitively and accepts the gateway's `canceled`
  spelling as well as `cancelled`. A deposit closed in the gateway dashboard marks the
  invoice cancelled instead of failing with an unknown status, so it can never leave an
  account holding a pending order that blocks the next checkout. Cancelling an invoice
  the gateway already finalized settles the local record from its real status: a paid
  one is activated, never dropped.
- Checkout polls every 35 seconds while visible, respecting the source's 30-second
  cooldown. Checks and failures are cached/locked across tabs. If checkout is closed,
  the next account/session or key-authenticated API access also reconciles the pending
  invoice. There is no undocumented webhook or background cron dependency; an idle
  account with no open checkout is reconciled on its next access.
- One Redis Lua transaction marks the invoice paid, grants Premium, attaches the
  package and creates one Premium key with matching expiry. Repeated/concurrent
  checks cannot duplicate keys or reset the package counter.
- Starter/Reguler count total requests across all account keys. Purchased unlimited
  plans still respect rate limits, endpoint permissions and per-endpoint limits.
- At expiry, the role granted by payment becomes Free and the paid key expires.
  Existing admin/manual Premium grants are preserved. A new package can be purchased
  when the current package expires or its total quota is exhausted; packages are
  not silently replaced while usable credit remains.
- Receipts store the generated key encrypted with AES-256-GCM derived from
  `ADMIN_SESSION_SECRET`. Only the receipt owner can retrieve it; revoked/rotated
  keys are not exposed again. Rotating that encryption/session secret means the
  customer may need to regenerate their key in Dashboard.

`npm run test:billing` uses a local Redis/Lua fixture and a mocked gateway, never a
live financial transaction. Install the test-only Python prerequisite first:
`python3 -m pip install -r scripts/fixtures/requirements-billing.txt`.
`billing-gateway.cjs` is a local-only integration-test preload and explicitly refuses
real gateway configuration. Existing account tests should also use an isolated Redis.

## Kryzen AI models

Four models returned a real non-streaming chat completion during verification on
2026-12-04. They appear under **AI & Chat**, with generated GET/POST documentation:

| REST path | Provider model |
| --- | --- |
| `/api/v1/ai/kryzen/deepseek-ml` | `ml/deepseek-v4.1-flash-1017-fast` |
| `/api/v1/ai/kryzen/deepseek-nu` | `nu/deepseek/deepseek-v4.1-flash:free` |
| `/api/v1/ai/kryzen/ergo-nu` | `nu/amazon/ergo-1.0:free` |
| `/api/v1/ai/kryzen/deepseek-exp` | `exp/deepseek-v4.1-flash:free` |

`lb/lebrel/deepseek-v4.1-flash-uncensored` was not added: the source returned 404
with no active provider credentials. `exp/ergo-1.0:free` was not added: its source
returned 503, reporting that the free promotion had ended. These are observations
at test time; a successful model is not a guarantee of future availability or
unlimited usage.

Set `KRYZEN_API_KEY` as a server-only secret and optionally `KRYZEN_BASE_URL`
(default `https://ai.kryzen.site/v1`). Never give this source key to site users.
Callers use their own Aomi API key and retain the existing permissions and quota.

Example POST, preferred over GET for private prompts:

```http
POST /api/v1/ai/kryzen/deepseek-ml
Authorization: Bearer <YOUR_AOMI_API_KEY>
Content-Type: application/json

{"prompt":"Jelaskan REST API secara singkat.","system":"Jawab dalam bahasa Indonesia.","max_tokens":1024}
```

The response's `data` contains `model`, the provider's `response_model`, `text`,
`finish_reason` and available token `usage`. Prompt and system are capped at 2000
characters each. `max_tokens` defaults to 1024 (16–4096), including reasoning tokens;
optional `temperature` is 0–2. The source has a 45-second deadline. Source errors,
empty responses and rate limits stay errors; no silent model substitution occurs.
Redirects are rejected so the provider credential is never forwarded to another host.

Run `npm run test:ai` for offline tests. No real provider calls are made by that suite.

## Internal downloader fallback

REST downloader requests keep the original provider first, then Sanka when configured,
then independent Node scrapers if those sources fail. This is separate from the uploaded
`.mjs` registry and `/scraper` page; it does not create duplicate public endpoints.

There are 25 provider adapters across TikTok, Twitter/X, Instagram, SoundCloud, Spotify,
Douyin, Facebook, Rednote, Google Drive, YouTube MP3/MP4, Pinterest and Terabox.
The existing TikTok v2, FastDL, Spotify v2 and SSSInstagram routes share the matching
chain. SaveFrom and SSSTwitter select a chain from the supplied platform URL.
YouTube MP3/MP4, Pinterest and Terabox also have a local extractor when Sanka is absent.

Source timeouts, source authentication/rate-limit failures, HTML error pages and failed
JSON responses can trigger fallback. Input errors (HTTP 400/422) and an explicit
`provider=sanka` do not silently switch to another provider. API-key authentication,
Free/Premium permissions, IP restrictions and quota checks still run before providers.
All candidates failing remains an error, never a fabricated successful download.

For supported URLs, primary candidates share 16 seconds, automatic Sanka uses at most
10 seconds, and local candidates use at most 8 seconds each within the 52-second overall
provider deadline. Axios requests (including SSE), redirects and response sizes use the
same guarded transport and cancellation as other REST requests. Actual extraction
availability still depends on third-party sites and their changing markup.

Run `npm run test:fallback` for offline orchestration and transport tests, with and without
Sanka configured. These fixtures test fallback behavior, not third-party uptime.

Dashboard, Profile and Pricing appear in the documentation sidebar/hamburger only for
signed-in users. Public endpoint navigation and sign-in/register remain available;
Admin Panel continues to depend on admin authorization.

## What it actually does

1. A scraper is one `.mjs` file that exports `meta`, `endpoints` and `handlers`.
2. The registry loads it, validates the shape, and derives a route per endpoint.
3. A request to `/<slug>/<version>/<endpoint>` validates the parameters, runs the handler in a
   restricted context, and answers with one envelope:

```json
{
  "success": true,
  "source": "anilist",
  "version": "v1",
  "endpoint": "home",
  "data": {},
  "message": "Success",
  "meta": { "cached": false, "tookMs": 312, "generatedAt": "…", "requestId": "…" }
}
```

Errors use the same shape with `success: false` and `error.code`. The docs page for each scraper
is generated from the same file, so an endpoint cannot exist in the API and be missing from the
documentation.

## Architecture

```
app/
  [source]/[version]/[[...endpoint]]/route.ts   dynamic public API (GET, OPTIONS)
  api/index/route.ts                            registry index as JSON
  api/admin/*                                   admin session, scrapers, keys, users, endpoints, audit
  api/auth/*, api/account/*                     register, login, session, own keys, whitelist
  docs/, playground/, admin/                    UI
lib/
  registry.ts        merge repo manifest + database rows into one catalogue
  runner.ts          endpoint matching, parameter validation, cache, timeout, envelope
  scraper/sandbox.ts ESM → runnable source, vm context, guarded globals
  net/guard.ts       SSRF-safe fetch (public hosts only, 6 MB cap, 3 redirects)
  auth.ts            admin session cookie, API key lookup, hashing
  accounts/          users, sessions, keys, quota, whitelist, endpoint rules, audit
  db.ts              Redis-backed store: scrapers, keys, logs, counters
  redis.ts           Upstash REST client (serverless safe, no TCP)
  rate-limit.ts      per key or per address, per minute
scrapers/
  manifest.json      the repo registry
  generated.ts       static import map, written by scripts/sync-scrapers.mjs
  <slug>/<version>/index.mjs
```

Two registry sources, on purpose:

- **Repository scrapers** are bundled at build through `scrapers/generated.ts`. No cold-start
  fetch, full ESM, deployed with the code.
- **Uploaded scrapers** live in Redis (metadata and source, both as strings), are loaded at
  runtime, transformed and run in a `node:vm` context with no `process`, no `require`, no
  filesystem. They go live without a redeploy.

Both go through the same adapter contract, so nothing else in the platform changes.

## Local development

```bash
npm install
cp .env.example .env.local     # set ADMIN_PASSWORD and ADMIN_SESSION_SECRET at least
npm run dev                    # http://localhost:3000
```

The public API and docs work with no database. The admin dashboard needs Redis for keys, logs and
uploads; without it the registry is read-only and the dashboard says so.

```bash
BASE_URL=http://localhost:3000 node scripts/test-api.mjs
```

## Environment variables

| Variable | Required | What it does |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | yes in production | Absolute URLs in docs, sitemap, robots |
| `ADMIN_USERNAME` | no | Username typed at `/admin`; defaults to `admin`, case-insensitive |
| `ADMIN_PASSWORD` | yes for admin | Password typed at `/admin` |
| `ADMIN_SESSION_SECRET` | yes for admin | Signs the session cookie and salts IP hashes (32+ chars) |
| `REQUIRE_API_KEY` | no | Kept for the admin status panel; scraper routes stay open and `/api/v1` always needs a key |
| `API_KEYS` | no | Fallback keys without a database, `name:key,name:key` |
| `UPSTASH_REDIS_REST_URL` | optional | Upstash REST endpoint, `https://<name>.upstash.io` |
| `UPSTASH_REDIS_REST_TOKEN` | optional | Upstash REST token, server side only |
| `UPSTASH_REDIS_URL` | optional | A `rediss://` URL instead of the two above; host and password are read from it |
| `UPSTASH_REDIS_REST_*` | optional | The same pair also powers the shared rate limiter |
| `GITHUB_TOKEN`, `GITHUB_REPO`, `GITHUB_BRANCH` | optional | Reserved for the repository registration path |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | optional | Shared rate limit counters |
| `SCRAPER_TIMEOUT_MS` | no | Per request budget, default 9000 |
| `ANON_RATE_LIMIT` | no | Anonymous requests per minute, default 40 |

Nothing secret is committed. `.env.example` holds names only.

## Deploy to Vercel

1. Push this repository, then import it in Vercel as a Next.js project.
2. Add the environment variables above for Production and Preview.
3. Deploy. `prebuild` regenerates the scraper import map.
4. Add the domain: `scraper.aznime.com` as a CNAME to `cname.vercel-dns.com`.
5. Open `/admin`, sign in, and issue a key for the bot.

Function settings that matter: the API route uses the Node runtime and is dynamic. No cron, no
background worker, no persistent process. A request either answers inside the timeout or is
aborted.

## Redis setup

Upstash, REST API, not the TCP endpoint. A serverless function cannot hold a Redis connection
between invocations, and every request would pay a handshake; the REST API is one HTTPS call.

1. Create a database at console.upstash.com.
2. Copy the REST URL (`https://<name>.upstash.io`) and the REST token from the REST API section.
3. Set both in the Vercel environment. `UPSTASH_REDIS_URL` (`rediss://...`) also works: the client
   takes the host and the password from it and derives the REST endpoint.

Keys used: `scr:scraper:<slug>:<version>`, `scr:source:<path>`, `scr:key:<id>`, `scr:key:hash:<sha>`,
`scr:logs:requests`, `scr:logs:errors`, `scr:logs:audit`, `scr:stats:<date>`, plus the rate limit
counters. Lists are capped with `LTRIM` so a busy day cannot grow without bound, and the daily
counters expire after 35 days.

No row level security here: the token is server-only and never sent to a browser.

## Registering a scraper

**Dashboard.** `/admin` → Scrapers → Add scraper. The file is loaded in the sandbox before
anything is stored: a module that throws, exports the wrong shape, or imports anything other than
`cheerio` or `axios` is rejected with the reason. Source goes to Storage, metadata to Postgres,
the endpoint is live immediately.

**Repository.** Add `scrapers/<slug>/<version>/index.mjs`, add an entry to
`scrapers/manifest.json`, run `npm run scrapers:sync`, commit. Bundled at the next build.

The contract is documented at `/docs/authoring` and shipped as two working scrapers:
`scrapers/anilist/v1/index.mjs` (GraphQL) and `scrapers/mangadex/v1/index.mjs` (REST).

## WhatsApp bot integration

The bot is a separate CommonJS project and never runs scraper code. One client module:

```js
const axios = require("axios");

const api = axios.create({
  baseURL: "https://vierraapi.my.id",
  headers: { "x-api-key": process.env.SCRAPER_API_KEY },
  timeout: 12000,
  validateStatus: () => true,
});

async function call(path, params) {
  const { status, data } = await api.get(path, { params });
  if (status === 200 && data.success) return data.data;
  const code = data?.error?.code ?? "HTTP_" + status;
  throw Object.assign(new Error(code), { code });
}
```

Full examples, including a handler that formats results for a chat, are at
`/docs/integration/whatsapp`.

## Security model, honestly

- **Admin** is a signed httpOnly cookie (12 h), password compared in constant time.
- **API keys** are stored as SHA-256 hashes. The key is shown once.
- **Rate limiting** counts per key (or per address) per minute. With Redis configured the counter
  is shared by every function instance, so the limit is real. Without it the counter lives in the
  instance and a burst across instances can exceed the nominal number.
- **SSRF**: scraper fetches reject non http(s) schemes, credentials in URLs, private, loopback,
  link-local and metadata addresses (checked after DNS resolution), follow at most three
  redirects, and cap bodies at 6 MB.
- **Path traversal**: scraper slugs are validated against `^[a-z0-9][a-z0-9-]{1,30}$`, versions
  against `^v\d{1,3}$`; uploaded sources are written under a path built from those values only.
- **Arbitrary code**: public users can never register or run code. Only an authenticated admin
  can. Uploaded modules run in a `node:vm` context with code generation disabled, no `process`,
  no `require`, no filesystem, no environment. That context is not a hard security boundary
  against a determined author, because host callbacks still exist; treat a registered scraper as
  code you have reviewed. Hard isolation needs a separate executor (container, isolate, or one
  Worker per scraper), which is out of scope for a serverless Next.js deployment.

## Limits that come from Vercel, not from the code

- A function has a wall-clock ceiling. The runner aborts at 9 s (`SCRAPER_TIMEOUT_MS`).
- The filesystem is read-only apart from `/tmp`, so uploaded `.mjs` never touches disk.
- There is no long-lived process, so the endpoint cache is per instance and cold starts refill it.
- API responses are `no-store`. A CDN cache would answer with another caller's rate limit headers
  and would hide the request from the admin log, so caching happens inside the function instead.
- Scrapers that need a real browser (Puppeteer, Cloudflare challenges) do not fit the default
  function size. Options: a bigger function with `@sparticuz/chromium`, or run that one scraper on
  a small VPS and register it as an HTTP proxy endpoint here.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Local dev, regenerates the scraper import map first |
| `npm run build` | Production build |
| `npm run scrapers:sync` | Rewrites `scrapers/generated.ts` from the manifest |
| `npm run test:api` | 34 end to end checks against `BASE_URL` |
| `npm run test:security` | Sandbox isolation and SSRF guard checks |
| `npm run test:billing` | QRIS checkout, settlement and key issuance against a local Redis fixture |
| `npm run test:keys` | Free/custom formats, atomic uniqueness, rotation and query/header auth against local Redis |
| `npm run test:key-policy` | Local production build: registration auto-key, role and ownership checks, custom-key routes, query auth; requires `npm run build` and fixture Python requirements |

## Verification

Run against this commit, Node 20:

- `npm run build` succeeds, 25 routes, no type errors.
- `npm run test:api` 34 of 34 pass, against both bundled scrapers: envelopes, status codes,
  parameter validation, unknown source, unknown endpoint, unknown version, CORS, cache headers.
- `npm run test:security` passes: a registered module sees no `process`, no `require`, no
  environment and cannot import `node:fs`; the fetch guard refuses loopback, private ranges, the
  metadata address, `file:` URLs and credentials in URLs.
- `/api/admin/validate` accepts the AniList scraper (5 endpoints) and rejects, with a reason, a
  module that imports `node:fs`, one missing exports and one with a syntax error.
- Pages lint clean in a real browser at 320 to 1920 px, including the docs sidebar on a phone.

## Licence

MIT

## REST API catalogue

The catalogue from `AomiXplorer/rest-api` is available at `/docs`, with public routes under `/api/v1` and an OpenAPI document at `/api/openapi`. GET and POST share validation and response envelopes. Source configuration stays server-side (`UPSTREAM_BASE_URL`, `SANKA_BASE_URL`, `SANKA_API_KEY`). Sources returning images or other binary data retain their content type.

Custom scraper uploads and their existing versioned URLs remain supported. The workspace is now named **Scraper** at `/scraper`; `/playground` remains compatible. Sanka-only entries are marked unavailable until their server-side API key is configured. No historical endpoint status is presented as a fresh verification.

## Human verification and indexing

Production title and canonical origin: **Vierra & Aomi** at `https://vierraapi.my.id`. The generated share image is `/social/vierra-aomi-share.jpg`; sitemap: `/sitemap.xml`. Only public pages are submitted; `/docs` requires human verification and is not indexed.

Set `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, server-only `TURNSTILE_SECRET`, and exact frontend `TURNSTILE_HOSTNAMES`. Turnstile protects admin login (`admin_login`) and Docs entry (`docs_access`). Admin attempts are rate limited. Docs verification creates a six-hour HttpOnly cookie scoped to `/docs`. Missing configuration fails closed; frontend-only verification is not trusted.

`proxy.ts` gates `/docs` and reference subpages before HTML or App Router RSC/prefetch
rendering. It reuses the existing widget, Siteverify handler and signed six-hour
Docs cookie. Original Docs paths and search parameters are restored after success;
return targets are restricted to Docs. `/docs/pricing` stays outside this gate so
checkout/payment behavior is unaffected. The landing page is also not gated.

REST endpoints, uploaded scraper URLs, JSON indexes and OpenAPI require no
CAPTCHA/Docs cookie. Existing API-key, quota, Premium and rate-limit policies still
apply. Cloudflare custom rules scoped to `vierraapi.my.id` and `scraper.aznime.com`
exclude `/api`, `/api/*` and versioned `/*/v*` API URLs from Browser Integrity Check
and Security Level browser challenges. The rule reference is
`aomi_api_no_browser_challenge`. Managed WAF, DDoS protection and origin access
checks remain in place; the rules do not disable protection on other hosts.

Run `npm run test:verification` for strict server verification and signed-session checks,
and `npm run test:docs` for page scope, HTML/RSC/prefetch gating and return-URL checks. Local integration tests must use isolated test keys/mocks and must never send a test secret to production.

### Copyable endpoint requests

Each REST reference shows a **Salin path** action and a complete **Salin cURL** example directly below it. The example uses the current site's origin and stays in sync with Playground method, parameters, and selected API key. GET parameters are URL encoded; POST sends JSON. Shell arguments are quoted safely, including prompts containing apostrophes.

For signed-in users, active keys belonging to their account are detected automatically. If the secret was created or regenerated in this browser session, it is inserted into the Authorization header. Older secrets cannot be recovered from server hashes: paste the secret in Playground once to populate the example. Guests and unavailable secrets use the explicit `YOUR_API_KEY` placeholder. Salin path copies the absolute endpoint URL with an URL-encoded `apikey` parameter and GET examples. cURL keeps credentials in its Authorization header. Query keys use the same authorization policy and are removed before provider validation or forwarding.

Validate the generated commands without calling a provider: `npm run test:request-example`.
