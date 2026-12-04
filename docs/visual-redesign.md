# Aomi visual redesign

## Scope and preservation

Homepage composition, the shared palette/control tokens, navigation character detail, homepage opening and the supporting Three.js environment were redesigned in place. The existing Next.js App Router, Three.js dependency, API documentation routes, 271 REST endpoint definitions, server handlers, authentication, custom scraper uploads and deployment configuration are retained. The existing `/scraper` and `/playground` routes remain available.

The old cat-hoodie illustration, spinning ring portal and unused pause-control component were removed. The original Type Garden canvas and full-page scrolling 3D are preserved; their earlier removal was corrected. The new headline and request CTA follow the owner's latest brief. `#home`, `#request`, `#universe` and `#about` provide homepage destinations; documentation, integration and authoring links remain reachable.

## Artwork provenance

The owner supplied two originals:

- `001c6846a3048c29eeb59b8655b4e33c.jpg` — mint outfit, 736×1226, used as the primary character.
- `c3912b69ffea38b7441dbae154754013.jpg` — white outfit, 736×1064, used for supporting artwork and the opening.

IS-Net anime segmentation produced alpha mattes. Small background remnants were removed with local masking. The RGBA outputs are lossless WebP, preserve original dimensions and original RGB pixels, and contain no face generation, reconstruction or recolouring. The 160×160 avatar is a separate face detail. Source images remain the owner's supplied files; runtime has no segmentation dependency or model download.

## Motion and states

- Main illustration is an ordinary optimized Next image; only a few pixels of pointer translation, no character rotation or mesh.
- Dynamic Three.js chunk, three folded translucent sheets, 4/7 facets and 20/36 points. No rings, postprocessing, shadows, image textures, or per-frame React state.
- DPR 1/1.5, frame cap 24/30fps, settling after scroll/pointer activity, paused while the tab is hidden or the splash is pending. The fixed scene continues to respond throughout every section and the footer. Pointer uses passive events. Resources, listeners, observers and RAF are disposed.
- CSS fallback always exists; reduced motion avoids importing the Three.js scene. Context failure/loss exposes the static fallback.
- Splash progress is readiness-based (hero image + fonts), with no forced minimum and a 2.2s fail-open deadline. No skip, session gate, homepage CTA or replicated hero. Refresh and route remount start a fresh resource check. Interactivity returns as soon as readiness resolves; exit is 180ms. Reduced motion bypasses the opening; no JavaScript leaves readable content and working links.
- Request demo sends only when clicked, exposes loading/abort/HTTP/error states, and shows real response content. API health, speed and availability are never invented.

## Design tokens and checks

`replica/design/tokens.json` and `components.md` describe roles and states. `app/community.css` remains the shared CSS source of truth. The contrast report checks 13 actual pairs with zero AA failures. Hero, mobile layout, request interactions, splash replay, keyboard navigation, WebGL fallback, reduced motion and existing documentation routes are checked with a browser; production response checks are separate from controlled fixtures.

No claim about field FPS, p75 Core Web Vitals or universal endpoint availability is made from local browser testing. Existing Sanka configuration limitations remain unchanged.

## Verification result (2026-12-04)

- Production build completed with TypeScript checks.
- REST catalogue/provider tests, admin credential tests, Node scraper-upload compatibility tests and security tests passed.
- Browser layouts at 320, 390, 768, 1280, 1440 and 1920px: images loaded, no horizontal overflow.
- Production-server browser checks: splash visible during held image loading, replay on refresh, no skip/CTA, main interactivity restored; request success, HTTP failure, loading/disabled and abort states; mobile menu routing, Escape and same-page close; API Docs has 271 references and AI filter returns 14; REST/custom reference, authoring, integration, Scraper, Playground and admin routes respond successfully.
- Reduced motion: no splash, WebGL canvas or mascot translation. No WebGL: visible static depth and functional actions. No JavaScript: readable content and working links.
- The earlier hero-only offscreen pause check is superseded by full-page scroll choreography; navigation still removes the canvas. Browser sampling observed one canvas with DPR within cap. This is not a field FPS or Core Web Vitals claim.
- No browser JavaScript exceptions or unexpected console errors on the production build. The forced 503 response test is explicitly expected.
- Visual lint/render: zero FAIL, REFLEX or WARN. Type Garden, its credit and the original two-second word loop are retained; heading changes are recorded. Hero and finish reviews both returned `ship` with no findings.

## Restored motion requirements

The original Type Garden engine is restored above the hero headline, with the Aomi / Scapper / For public loop retained. A separate reserved-space heading types Explore data. then Build something. after splash readiness. All text is present in server-rendered HTML; reduced motion shows complete static text. A fixed Three.js scene now follows scroll in both directions through the footer using folded sheets and facets rather than the old rings. Hidden-tab pause, finite settling, constrained DPR, cleanup and fallback remain required.

Restored-motion browser checks passed on a production build: both headline lines type sequentially, the original canvas cycles all three words, the title fits at 320/390/1280px, and a single fixed scene reaches scroll positions 0/0.32/0.65/1 and back to 0.2. Instrumented WebGL draw calls confirm that footer scrolling redraws after the hero is gone, then stops after settling. Time-based interpolation keeps settling independent of frame rate. Documentation retains 271 references, routing removes the scene, reduced motion shows a complete heading and static garden, WebGL failure leaves Type Garden working, and no JavaScript leaves the original word plus full heading visible. No browser exceptions or console errors were observed.

The restored-motion visual render check also completed with zero FAIL, REFLEX or WARN; the mobile fallback stays within the viewport and the original artwork credit is readable at 12px.

## Current headline and mascot update

The separate Aomi/Scapper/For public block and its visible credit are superseded by the owner's latest instruction. The supplied growing-letter renderer now IS the semantic two-line headline, Explore data. then Build something., with complete HTML fallback and reduced-motion support. Source attribution remains in the engine comment. A dedicated mint-ribbon logo replaces the circular face crop. The active hero/admin mascot is the selected AI outpaint with a completed raised elbow and lowered hand, not a claim of an untouched original cutout. See `docs/headline-and-brand-update.md` for asset provenance, paths and prompts. Full-page 3D scroll choreography is retained.
