# Design: Aomi

Shared visual system for the anime and manga community site. Every page uses this system; change it deliberately when the owner's direction changes.

## System

- Genre: playful anime community, calm and personal.
- Homepage: a mascot welcome, automatic growing typography, public source links, a short introduction and a documentation invitation.
- Documentation, playground, admin and error pages share the same palette, rounded controls, fonts and mascot navigation.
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

## Motion

The homepage portal is a fixed WebGL scene whose transforms follow the entire page scroll, including the footer. It never captures pointer events. It caps rendering at about 30fps, pauses when hidden and has static fallbacks.

Type Garden starts with **Aomi**, then **Scapper**, then **For public**, with a new word every 2,000ms of active visible playback. Preserve the requested spelling. Local and global pause controls, hover/focus pauses, reduced motion and cleanup are required.

## Exports

Global system: `app/community.css`. Homepage composition: `app/landing/landing.css`. The homepage does not override global palette roles.
