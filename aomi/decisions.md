# Decisions

- Keep Cloudflare apex DNS-only to Vercel. Application Turnstile protects exactly the requested browser surfaces. A zone-wide challenge would break legitimate Node API clients and is deliberately not enabled. Existing subdomains and mail records are untouched.
- Admin login validates Siteverify before credentials and limits attempts per hashed IP. Siteverify requires strict success, the expected action, and an exact frontend hostname. Each submission resets the widget; timeouts and verification failures fail closed. No testing bypass is shipped.
- Docs verification issues a six-hour HttpOnly, secure production cookie scoped to /docs and signed with a docs-specific HMAC purpose. It is independent of API keys and cannot become an admin session. API, OpenAPI, sitemap, assets and landing routes never read this cookie.
- Protected Docs are noindex and excluded from the sitemap. The sitemap contains public canonical pages only; submitting protected reference pages would ask Google to index a verification screen.
- Keep the short readable splash. Cross-fade it over 360ms into a 320–500ms stagger of navigation, copy and illustration. This longer entrance is explicitly requested; only opacity/transform animate, and reduced motion bypasses spatial animation.
- Generated the share banner from the existing mascot identity; optimized a project asset to 1200×630 JPEG (about 112KB). It is referenced by absolute Open Graph/Twitter metadata. Keep current header identity while the document title is Vierra & Aomi.
