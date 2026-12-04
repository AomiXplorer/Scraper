# Aomi visual system

Aomi is a Scraping & REST API platform. Its identity is light, restrained, anime inspired, and focused on developers. The old cat-hoodie and ring portal visual direction is replaced; Type Garden and full-page scroll-driven 3D remain required features.

## Palette and typography

The shared source of truth is `app/community.css`. Every route, navigation, splash, form, code view and the supporting Three.js environment follows the owner's milk/mint palette: background #F5F8F5, surface #E7F2ED, raised surface #DCEBE3, text #25322F. Pastel mint #A9E2D5 and pink #E8B7C8 echo the mascot's clothing. Use these pale accents as fills and artwork; functional text uses darker green #31675B, teal #306B70 and rose #8E4F65. Muted text #526B63 and field borders #6C8378 meet contrast requirements. The page is light by default. An explicit navigation toggle offers the charcoal palette and saves the preference in localStorage. It does not infer a dark default from the operating system. The Garden canvas and Three.js materials read the same theme tokens and repaint when the choice changes.

Bricolage Grotesque 400–700 carries display headings. Nunito Sans carries interface and body copy. JetBrains Mono is a code-only outlier. Headings use a single colour and clear scale: hero 38–64px, sections 30–42px, body 16–17px, interface labels 12–14px. Marketing content caps at 1160px; the application shell caps at 1248px.

Buttons are 48px with 6px corners. Panels use 8px corners. Inputs use 6px corners and a visible edge. Use colour feedback, instant focus-visible rings, native disabled states and clear loading/error/success text. No repeated rounded feature cards or synthetic browser frames.

## Original character assets

- `public/mascot/aomi-complete.webp`: selected AI outpaint of the supplied mint-jacket pose, 1024×1536. The raised elbow and lowered hand are completed inside the frame. The original mint asset is kept as provenance, not the active hero.
- `public/mascot/aomi-white.webp`: original white-outfit pose, supporting introduction and splash, unchanged proportions 736×1064.
- `public/brand/aomi-mark.webp`: generated mint ribbon A with a pink bow accent, used beside the native Aomi wordmark in navigation and splash. The old avatar is no longer the brand mark.

The original reference cutouts remain available. At the owner’s explicit request, the active mint character was extended using image editing to complete the cropped anatomy and then exported as a transparent optimized WebP. Preserve the supplied black hair, blue eye, wink, smile, mint outfit and pink bow. It remains a 2D illustration, never a rotating 3D character. See `docs/visual-redesign.md` for source file provenance. The earlier mascot and ring portal are removed. The original Type Garden engine is applied directly to the headline, with Playfair Display limited to this supplied canvas artwork.

## Homepage

Editorial hero: the growing-letter canvas effect IS the left-aligned semantic h1: Explore data. then Build something. There is no separate Aomi / Scapper / For public loop and no second plain-text headline. Two reserved canvas lines use full-phrase left-aligned layout so the letters type in place and flowers grow around them. Start after splash readiness, pause offscreen or in a hidden tab, then repeat typing, a short reading hold, reverse erasing and retyping continuously. The complete loop takes about 5.8 seconds of visible active time; it pauses offscreen and in hidden tabs. Reduced motion remains static. Clear stale face caches each cycle and cap redraw/DPR on mobile. Reduced motion renders the whole heading immediately. Missing 2D canvas or JavaScript leaves complete readable HTML text. Visible author credit is removed at the owner's request; source attribution remains in the engine comment.

The completed mascot is on the right on desktop and below the actions on mobile. Preserve both arms and hands within the asset and avoid a bottom mask that hides the lowered hand. The labelled sample request and the manual workbench remain. `/scraper` stays in navigation and the platform directory; `/playground` remains compatible.

The workbench calls the existing GET `/api/v1/games/family100` only when clicked, shows actual HTTP/time/JSON and exposes abort and honest error states. No endpoint, authentication, storage or deployment configuration changes are part of the visual redesign.

## Three.js and loading

`LivingEnvironment` is one fixed viewport scene that remains through the full page and footer. Three softly lit translucent pastel sheets with readable green/rose edges and a few mint/pink facets change position, rotation, depth, scale and folding angle along a scroll path. The original character stays a DOM image. A small star field supplies depth without rings. Scroll progress is smoothed and responds in both directions. Rendering settles once the scene reaches its target, wakes on scrolling/pointer input, and pauses while the tab is hidden. DPR caps at 1/1.5 and rendering at 24/30fps. Reduced motion uses a static CSS environment. WebGL errors/context loss expose the fallback. Dispose geometries, materials, observers, listeners, RAF and renderer on unmount. Do not stop the scene just because the hero leaves the viewport: full-page scroll choreography is an explicitly preserved feature.

The brand splash is a separate centered wordmark, a small supporting original character and a resource-driven indicator. It tracks the hero image and fonts, keeps the opening readable for 1.4s even on a warm cache, and fails open after 2.2s. This short minimum fixes the flash reported by the owner; it is not a long intro. It appears on every homepage mount/refresh, with no session storage or skip button. Reduced motion bypasses it; no JavaScript leaves content available with an automatic short CSS fade. Readiness restores content interactivity before the 360ms cross-fade ends.

One small section reveal uses visible-by-default content. No smooth scrolling or spatial motion under reduced motion.

## API documentation and management

The 271 REST references remain intact. The overview uses horizontally scrollable category filters and endpoint rows. Opening a row reveals a native modal drawer (bottom sheet on mobile) with request, parameter and response tabs. Previous/next controls move within the filtered results. Escape and backdrop dismiss it, focus returns to the row, pending requests abort on unmount, and standalone reference links remain available. Respect reduced motion. Never imply an unconfigured provider is healthy.

Admin deletion applies to database uploads, including broken modules, and requires a named confirmation. The authenticated DELETE removes stored source and metadata and clears module/run caches. Repository modules remain managed in the repository. Tests use isolated local Redis records, never production data.

The shared footer credits “Dibuat oleh Aomi” and links to the owner’s WhatsApp channel.

## Vierra & Aomi production identity

Document title: Vierra & Aomi. Canonical origin: https://vierraapi.my.id. The mascot social banner is public/social/vierra-aomi-share.jpg, 1200×630. Splash readiness now cross-fades into staggered hero/navigation entrances; preserve Garden and scroll-driven Three.js. Reduced motion bypasses entrance movement.

Turnstile appears only on admin login and Docs entry. The landing stays open, including its API request example. The gate uses the same light/dark tokens and adapts the widget to compact widths. No CAPTCHA applies to REST routes. Docs are excluded from indexing because entry requires verification; the sitemap contains public canonical routes.
