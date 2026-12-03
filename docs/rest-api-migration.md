# REST API migration

Source: `AomiXplorer/rest-api`, commit `f3f6a31014777bb7e935a76a24628c2cec9d4d4e`.
Target: the existing Aomi site in `AomiXplorer/Scraper`.

## Imported surface

- 271 endpoint definitions and 16 categories, including provider mappings, parameter schemas and native providers.
- Public URLs retain `/api/v1/<path>` and the original response author, JSON envelopes and binary content types.
- GET and POST requests share validation. CORS, API-key policy, shared rate limiting and request logs use the target site's existing infrastructure.
- Every endpoint has a reference page under `/docs/rest/<id>` and a manual request form. `/api/openapi` describes both methods for all 271 paths.
- `/docs` is the REST catalogue. `/scraper` is the custom scraper workspace. `/playground` remains compatible, as do uploaded scripts and their versioned routes.
- The existing mascot, entry splash, scroll animation and automatic typography remain in place.

## Source configuration

The source repository and its configuration history identify these defaults:

- `UPSTREAM_BASE_URL=https://api.siputzx.my.id`
- `SANKA_BASE_URL=https://www.sankavollerei.web.id`

Both URLs were configured on the new Vercel project without replacing existing credentials or Redis settings.

The source project's variables are marked Sensitive/Secret. Vercel's API returns metadata, not their stored values, even when decryption is requested. Its source history contains no recoverable Sanka key. `SANKA_API_KEY` therefore has **not** been copied or replaced with a placeholder. Fifty Sanka-only features remain marked unavailable until a valid key is provisioned and the app redeployed. Other features may also depend on live upstream availability; configured does not mean verified healthy.

The old Cyronime deployment returned HTTP 402 (`DEPLOYMENT_DISABLED`) during inspection. The target does not depend on that deployment as a proxy. The old project, domain and deployment configuration were not transferred or modified.

## Verification

- Snapshot comparison retains every source endpoint ID and path.
- All 271 dispatcher branches run against controlled fixtures. These checks do not send real email, create third-party accounts, or fetch real media.
- All catalogue examples pass parameter validation; false boolean values retain their meaning.
- HTTP tests cover GET/POST, OpenAPI coverage, missing/unknown input, private URLs, upstream errors, image responses, CORS and rate-limit headers.
- Browser checks cover category/search filtering, manual request forms, responsive layouts at 320/390/1440px, and existing scraper/admin routes.
- Existing Node-upload, credential and network-security regression checks pass.
- These tests establish migration and integration behavior, not that all external services are currently available.
