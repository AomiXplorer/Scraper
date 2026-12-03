# Design: Aomi

Shared visual system for Aomi, a REST API platform with a separate custom scraper workspace with an anime mascot. Every page uses this system; change it deliberately when the owner's direction changes.

## System

- Genre: playful developer platform, calm and personal, with an anime visual identity.
- Homepage: a Three.js mascot entrance, automatic growing typography, an expandable source-agnostic API workflow, a short introduction and a documentation invitation. Never describe Aomi as an anime catalogue or manga reader.
- Documentation, scraper workspace, admin and error pages share the same palette, rounded controls, fonts and mascot navigation.
- Never put endpoint inventories, raw requests, JSON responses or operational metrics on the homepage. Keep these in API Docs and the playground.

## Tokens

`app/community.css` is the palette and component source of truth. `body.anime-theme` applies the semantic roles throughout the application.

| Role | Token | Value |
| --- | --- | --- |
| Background | `--anime-night` | `#11141f` |
| Raised surface | `--anime-paper` | `#1b2030` |
| Inner surface | `--anime-raised` | `#272e42` |
| Text | `--anime-ink` | `#f2eff7` |
| Secondary text | `--anime-secondary` | `#d6d5e3` |
| Muted text | `--anime-muted` | `#b1b5cc` |
| Primary accent | `--anime-mint` | `#b7ded0` |
| Secondary accent | `--anime-lilac` | `#cbbbe3` |
| Flower accent | `--anime-rose` | `#e7bdce` |

Nunito Sans is the display and body face. JetBrains Mono is reserved for machine values and code. Playfair Display is used only by the supplied Type Garden effect.

## Assets and controls

- Mascot: `public/mascot/aomi.webp`, a transparent WebP cutout of the owner's supplied character. Preserve its proportions and alpha.
- Primary controls: mint fill with dark text, pill shape, 48px height; compact navigation controls have a 44px target.
- Panels use 18–24px corners. Inputs use 12px corners. Focus rings appear instantly.
- Mobile navigation and the documentation sidebar have explicit collapsible controls.
- Admin sign-in pairs a mascot welcome with a compact username/password form. Verify both credentials, provide a password reveal control and inline errors, and keep the fields accessible on mobile. The dashboard retains the shared application theme.

## Motion

The homepage portal is a fixed WebGL scene whose transforms follow the entire page scroll, including the footer. It never captures pointer events. It caps rendering at about 30fps, pauses when hidden and has static fallbacks.

Type Garden starts with **Aomi**, then **Scapper**, then **For public**, with a new word every 2,000ms of active visible playback. Preserve the requested spelling. There are no visible motion or text pause buttons, per the owner. Retain hover/focus pauses, reduced motion and cleanup.

The entrance splash replays on every homepage mount and every browser refresh. No session-storage gate and no skip button or skip shortcut. Its four-second Three.js sequence assembles bevelled solid AOMI letters, reveals the supplied transparent mascot between faceted fragments and sweeping helix ribbons, then dollies the camera through the scene. The mascot remains a textured illustration in 3D space. It opens automatically when the animation finishes. Reduced motion bypasses it. Rendering or loading failure opens the page; no JavaScript leaves normal page content available. Cap pixel ratio, release GPU resources, restore focus and scroll state on completion.

## Exports

Global system: `app/community.css`. Homepage composition: `app/landing/landing.css`. The homepage does not override global palette roles.

## REST API catalogue

The primary API Docs route lists the complete imported REST catalogue, grouped by category and searchable, with individual reference pages and live GET/POST request forms. Public API paths use `/api/v1`. The secondary homepage action is Scraper at `/scraper`; `/playground` remains compatible. Custom scraper paths and uploads remain available. Do not mark imported endpoints as verified based only on historical source metadata.
