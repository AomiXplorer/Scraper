# Deploy

Two moving parts: the Vercel project (the platform) and Supabase (keys, logs, uploaded sources).
The platform runs without Supabase, but then the admin dashboard is read-only: no API keys, no
request history, no scraper uploads.

## 1. Supabase (needed for a writable dashboard)

1. Create a project at supabase.com.
2. SQL editor, paste `supabase/schema.sql`, run it. It creates `scrapers`, `scraper_endpoints`,
   `api_keys`, `request_logs`, `error_logs`, `admin_activity`, the indexes, RLS with no policies,
   and the private `scrapers` storage bucket.
3. Project settings, API: copy the Project URL and the `service_role` key.

If the SQL editor refuses the storage insert, create a private bucket named `scrapers` by hand and
run the rest of the file.

## 2. Vercel

1. Push this repository (branch `main`).
2. vercel.com, Add New, Project, import `AomiXplorer/Scraper`. Framework is detected as Next.js.
3. Environment variables for Production and Preview:

| Key | Value |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | `https://scraper.aznime.com` |
| `ADMIN_PASSWORD` | a password you keep, typed at `/admin` |
| `ADMIN_SESSION_SECRET` | 32 or more random characters, `openssl rand -hex 32` |
| `SUPABASE_URL` | from step 1 |
| `SUPABASE_SERVICE_ROLE_KEY` | from step 1 |
| `SUPABASE_STORAGE_BUCKET` | `scrapers` |
| `REQUIRE_API_KEY` | `false` for public reads, `true` to require a key |
| `UPSTASH_REDIS_REST_URL` | optional, shared rate limiting |
| `UPSTASH_REDIS_REST_TOKEN` | optional, with the URL above |

4. Deploy. The build runs `scrapers:sync` first, so the registry import map is always current.

Function limits: the API route declares `maxDuration = 30` and the runner aborts a scraper at
`SCRAPER_TIMEOUT_MS` (default 9000). Nothing here needs a background process.

## 3. Domain

1. Vercel project, Settings, Domains, add `scraper.aznime.com`.
2. Cloudflare, zone `aznime.com`, DNS: `CNAME` `scraper` to `cname.vercel-dns.com`, proxied or
   DNS only, both work. Vercel issues the certificate once the record resolves.
3. Set `NEXT_PUBLIC_SITE_URL` to the final origin so docs and the sitemap use absolute URLs.

## 4. After the first deploy

```bash
BASE_URL=https://scraper.aznime.com node scripts/test-api.mjs
```

That runs 34 checks: envelopes, status codes, validation errors, unknown source and endpoint,
CORS, cache headers, both bundled scrapers.

Then:

1. Open `/api/health` and `/api/index`.
2. Sign in at `/admin`, confirm the registry lists both scrapers.
3. Create an API key for the bot, copy it once, put it in the bot's `.env` as `SCRAPER_API_KEY`.
4. Try the playground against `/anilist/v1/home`.

## 5. WhatsApp bot

Separate project, separate host. It only needs `axios` and the base URL. See
`/docs/integration/whatsapp` and the `call()` helper in the README. The bot never runs scraper
code and never holds the service role key.

## What will not fit on Vercel

- Scrapers that need a real browser (Puppeteer, Cloudflare interstitial). The default function has
  no Chrome. Use `@sparticuz/chromium` with a larger function, or host that one scraper elsewhere
  and register an HTTP proxy endpoint here.
- Work that outlives the request: a crawl, a queue, a websocket. Vercel has no long-lived process,
  so those belong on a VPS or a queue service.
- Uploaded `.mjs` isolation is `node:vm`, not a container. It has no `process`, `require`,
  filesystem or environment, but it is not a hard boundary against a malicious author. Only
  register code you have read.
