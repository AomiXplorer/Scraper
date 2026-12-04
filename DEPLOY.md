# Deploy

Two moving parts: the Vercel project (the platform) and Upstash Redis (keys, logs, uploaded sources,
counters). The platform runs without Redis, but then the admin dashboard is read-only.

## 1. Upstash Redis

1. Create a database at console.upstash.com, any region close to your users.
2. Open the REST API section and copy the URL (`https://<name>.upstash.io`) and the token.
3. That is all. No schema, no migration, keys are created on first write.

The `rediss://` URL also works as `UPSTASH_REDIS_URL`: the client reads the host and the password
from it and calls the REST endpoint. The TCP endpoint itself is never used, because a serverless
function cannot hold a connection between invocations.

## 2. Vercel

1. Push this repository (branch `main`).
2. Import the repository as a Next.js project.
3. Environment variables for Production and Preview:

| Key | Value |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | `https://scraper.aznime.com` |
| `ADMIN_PASSWORD` | the password you type at `/admin` |
| `ADMIN_SESSION_SECRET` | 32+ random characters, `openssl rand -hex 32` |
| `UPSTASH_REDIS_REST_URL` | from step 1 |
| `UPSTASH_REDIS_REST_TOKEN` | from step 1 |
| `REQUIRE_API_KEY` | Status-panel flag only: scrapers are open, `/api/v1` always needs a key |
| `SCRAPER_TIMEOUT_MS` | `9000` |
| `ANON_RATE_LIMIT` | `40` |

4. Deploy. The build runs `scrapers:sync` first, so the bundled registry import map is current.

Function limits: the API route declares `maxDuration = 30` and the runner aborts a scraper at
`SCRAPER_TIMEOUT_MS`. Nothing here needs a background process.

## 3. Domain

1. Vercel project, Settings, Domains, add `scraper.aznime.com`.
2. Cloudflare, zone `aznime.com`, DNS: `CNAME` `scraper` to `cname.vercel-dns.com`, DNS only
   (grey cloud). Proxying is possible, but a bot calling the API then depends on Cloudflare's bot
   rules, and a managed challenge answers `403` to `axios` with no cookie jar.
3. Vercel issues the certificate once the record resolves.

## 4. Accounts, API keys and premium access

Everything lives in the same Upstash database under the `scr:` prefix, so an existing deployment
needs no migration:

| Key | Contents |
| --- | --- |
| `scr:user:{id}` | account record (bcrypt hash, role, status, `quota_limit`) |
| `scr:user:email:{email}`, `scr:user:name:{username}` | unique indexes to the user id |
| `scr:session:{id}` | signed session record, 7 day TTL |
| `scr:key:{id}`, `scr:key:hash:{sha256}` | API key metadata; only the hash is stored |
| `scr:keys:user:{id}` | keys owned by one account |
| `scr:usage:{userId}:{date}` | daily quota counter, expires after the UTC day |
| `scr:usage:ep:{userId}:{endpointId}:{date}` | per-user daily counter for Limited endpoints |
| `scr:whitelist:{id}`, `scr:whitelist:on:{id}` | allowed IPs and the on/off flag |
| `scr:endpoint:configs` | hash of endpoint access overrides (default is Free) |
| `scr:stats:endpoints:{date}` | endpoint popularity for the admin dashboard |

Rules the backend enforces:

- A user can only create Free keys. Premium is issued from `/admin` (tab Keys or Premium).
- Premium is a property of the key: a Free key is treated as Free even when the same account
  also owns a Premium key.
- The default daily quota is 100 per account, reset at 00:00 UTC. Admins can set 100/500/1000/5000,
  a custom number, or unlimited. Extra keys never add quota.
- Expired keys answer `410 API_KEY_EXPIRED`, revoked keys `401`, a Free key on a Premium endpoint
  `403 PREMIUM_REQUIRED`, and an exhausted quota `429 DAILY_QUOTA_EXCEEDED`.
- Every admin change is appended to `scr:logs:audit`.

Bootstrap an admin: either sign in at `/admin` with `ADMIN_PASSWORD`, or add an email to
`ADMIN_EMAILS` and register it. Both paths pass the same `requireAdmin()` gate.

## 5. After the first deploy

```bash
BASE_URL=https://scraper.aznime.com node scripts/test-api.mjs
```

34 checks: envelopes, status codes, validation, unknown source and endpoint, CORS, cache headers,
both bundled scrapers.

Then sign in at `/admin`, confirm the registry, and issue a key for the bot.

## 6. WhatsApp bot

Separate project, separate host. It needs `axios` and the base URL, nothing else. See
`/docs/integration/whatsapp`. The bot never runs scraper code and never holds the Redis token.

## What will not fit on Vercel

- Scrapers that need a real browser (Puppeteer, Cloudflare interstitial). The default function has
  no Chrome. Use `@sparticuz/chromium` with a larger function, or host that scraper elsewhere and
  register an HTTP proxy endpoint here.
- Work that outlives the request: a crawl, a queue, a websocket.
- Uploaded `.mjs` isolation is `node:vm`, not a container. It has no `process`, `require`,
  filesystem or environment, but it is not a hard boundary against a malicious author. Only
  register code you have read.
