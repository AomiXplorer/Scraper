# Aomi visual system

Aomi is a Scraping & REST API platform. Its identity is dark, restrained, anime inspired, and focused on developers. This document replaces the former cat-hoodie, portal and Type Garden direction at the owner's request.

## Palette and typography

The shared source of truth is `app/community.css`. All pages inherit its semantic palette. Background #0B0D12, surface #12151D, raised surface #1B202B, primary text #F2F3F7, secondary text #9299A8. Mint #A9E2D5 is the primary action, cyan #9BDCE8 supports code and navigation, pink #E8B7C8 is a small illustration accent. Black and charcoal dominate; never use gradients as a surface decoration.

Bricolage Grotesque 400–700 carries display headings. Nunito Sans carries interface and body copy. JetBrains Mono is a code-only outlier. Headings use a single colour and clear scale: hero 38–64px, sections 30–42px, body 16–17px, interface labels 12–14px. Marketing content caps at 1160px; the application shell caps at 1248px.

Buttons are 48px with 6px corners. Panels use 8px corners. Inputs use 6px corners and a visible edge. Use colour feedback, instant focus-visible rings, native disabled states and clear loading/error/success text. No repeated rounded feature cards or synthetic browser frames.

## Original character assets

- `public/mascot/aomi-mint.webp`: original mint-jacket pose, primary hero, unchanged proportions 736×1226.
- `public/mascot/aomi-white.webp`: original white-outfit pose, supporting introduction and splash, unchanged proportions 736×1064.
- `public/mascot/aomi-avatar.webp`: face detail for shared navigation, 160×160.

Only alpha was processed. The original RGB image remains intact in the lossless WebP cutouts. Background mattes were extracted with IS-Net anime segmentation and refined to remove grass, wall and photographed bedding. No face synthesis, recolouring, or 3D character model. See `docs/visual-redesign.md` for source file provenance. The earlier mascot and its portal/Type Garden implementation are removed.

## Homepage

Editorial hero: headline left, original illustration right, short description, API Docs action and an anchor to the real request workbench. The mascot is below the text and actions on mobile. A labelled sample path is permitted in this new direction; actual response status/time only appear after a manual request. `/scraper` stays in navigation and the platform directory; `/playground` remains a compatible route.

The workbench calls the existing GET `/api/v1/games/family100` only when clicked, shows actual HTTP/time/JSON and exposes abort and honest error states. No endpoint, authentication, storage or deployment configuration changes are part of the visual redesign.

## Three.js and loading

`LivingEnvironment` supplies two translucent geometric planes, a few small facets and 16/28 points. The original character remains a DOM image. Three.js is dynamically imported after initial content. DPR caps at 1 on small screens and 1.5 on desktop, at 24/30fps. Motion settles after four seconds and wakes on pointer/scroll input. It stops offscreen and while the tab is hidden. Reduced motion uses the static CSS environment without importing Three.js. WebGL errors/context loss expose the fallback. Dispose all geometries, materials, observers, listeners, RAF and renderer on unmount.

The brand splash is a separate centered wordmark, a small supporting original character and a resource-driven indicator. It waits only for the hero image and fonts, has no minimum intro time, and fails open after 2.2s. It appears on every homepage mount/refresh, with no session storage or skip button. Reduced motion bypasses it; no JavaScript leaves content available with an automatic short CSS fade. Readiness restores content interactivity before the 180ms exit ends.

One small section reveal uses visible-by-default content. No smooth scrolling or spatial motion under reduced motion.
