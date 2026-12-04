# Shared components

Button: native link or button, 48px target, 6px radius. Primary pastel mint with charcoal text; quiet pale mint with a visible edge. All text accents use contrast-safe darker green, teal or rose. Colour/border hover at 150ms, 1px pressed translation, instant 2px focus-visible ring, native disabled state with opacity and cursor. Busy requests retain a readable label and aria-busy. Errors use text and colour; success includes the real HTTP status.

Navigation: solid sticky milk-white, original character avatar, wordmark, documentation and scraper links. Native details menu on narrow screens, keyboard accessible. Existing destinations preserved. No blurred floating panel.

Request workbench: h3-labelled real endpoint, read-only request command, explicit send and abort actions, live response status, bounded scrolling JSON with a keyboard focus target. Empty state explains that nothing has run. Slow requests abort at 20s; errors never pretend success. No automatic API request on page load.

Splash: status announcement with resource progress, no focusable controls and no skip. Inert page content only while readiness is pending, restored immediately on readiness/failure. No JavaScript auto-fades the purely presentational overlay without disabling underlying links. Reduced motion bypasses the opening.

Illustration: full-proportion original cutout with descriptive alt, no facial synthesis or rotation. Hero pointer offset capped at a few pixels. Supporting pose lazy-loads below the fold. Avatar is a separate small face detail.

Environment: decorative aria-hidden fixed scene and static fallback. One deferred Three.js canvas transforms folded sheets and fragments from hero to footer in both scroll directions, settles using time-based interpolation, pauses while the tab is hidden, and fully cleans up on route changes. Reduced motion remains static. The growing-letter effect directly renders the two-line headline after splash readiness. It has no separate logo word loop or visible author label. Fixed full-phrase layout, complete accessible HTML text, reduced-motion rendering and 2D-canvas fallback are required. The navigation uses a generated ribbon emblem and the hero uses the completed-arm transparent mascot.

## CSS and Tailwind mapping

Runtime tokens live in `app/community.css` rather than a duplicated token sheet. Existing `@theme inline` in `app/globals.css` maps `--color-paper`, `--color-paper-2`, `--color-ink`, `--color-muted`, `--color-rule`, `--color-accent` and their peers into Tailwind. The anime-theme block maps these to the supplied charcoal palette, so existing docs and application components inherit the system. This preserves the current architecture and avoids two conflicting token sources.

Theme: milk-white #F5F8F5, pale mint surfaces #E7F2ED, charcoal text #25322F, pastel mint/pink fills and artwork, with darker accessible accent inks. The Garden writer repeats its two-line type/hold/erase cycle continuously while visible, with no layout shift and static reduced-motion output.
