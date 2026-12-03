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
| `REQUIRE_API_KEY` | `false` for public reads, `true` to require a key |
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

## 4. After the first deploy

```bash
BASE_URL=https://scraper.aznime.com node scripts/test-api.mjs
```

34 checks: envelopes, status codes, validation, unknown source and endpoint, CORS, cache headers,
both bundled scrapers.

Then sign in at `/admin`, confirm the registry, and issue a key for the bot.

## 5. WhatsApp bot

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
