# Verification

- Next production build passed after the initial integration.
- Unit checks passed for missing/oversized tokens, exact action and hostname binding, network/JSON failures, production rejection of local hostnames, signed sessions, expiry and tampering.
- Cloudflare accepted the configured secret and rejected a dummy token (`invalid-input-response`, no `invalid-input-secret`). Secrets remain in the hosting secret store.
- Browser integration with isolated Siteverify/widget fixtures passed: deep Docs entry, cookie scope, replay rejection, admin token requirement, successful login, 429 attempt limit, 271 Docs entries and popup navigation. Anonymous Node calls to REST/OpenAPI/registry succeeded without any human-verification cookie.
- Homepage entrance/splash, metadata, public sitemap, 320/390/1440 layouts, compact widget sizing and reduced motion passed; no browser JavaScript errors.
- Existing credential, sandbox/security and all-271-feature REST fixture suites passed.
- These fixture suites do not substitute for a real Turnstile browser check. Production deployment checks run separately, without test keys or verification bypasses.
