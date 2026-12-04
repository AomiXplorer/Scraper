# Headline and brand asset update

The growing-letter writer now renders the actual semantic h1: **Explore data.** then **Build something.**. The extra Aomi / Scapper / For public block and its visible credit are removed at the owner's request. The source attribution comment remains in `components/garden-engine.js`.

Each line uses the supplied garden renderer with a fixed layout derived from the full phrase. Prefix typing therefore does not recenter the text or change the surrounding layout. Two canvases have reserved height and one accessible complete heading. A static HTML fallback covers absent JavaScript/2D canvas. Reduced motion draws complete text immediately. Animation pauses offscreen and in hidden tabs and repeats typing, holding briefly, erasing in reverse order and retyping while visible. It pauses offscreen/in inactive tabs, and reduced motion remains static. The full-page Three.js scroll scene is retained.

## Generated assets

Built-in image generation/editing was used, as requested by the owner. The selected PNG outputs were converted to optimized transparent WebP project assets:

- `public/mascot/aomi-complete.webp` (1024×1536): extended mint-outfit character with the previously cropped raised elbow completed, plus a complete lowered hand. The supplied black hair, blue eye, wink, smile, pink bow and outfit guided identity preservation. This is an AI-edited illustration, not an assertion of pixel-identical original RGB. The source mint cutout remains in the repository.
- `public/brand/aomi-mark.webp` (256×256): mint ribbon A with a small pink bow accent, used in navigation and the splash wordmark. The old circular face crop is no longer used as the navigation logo.

Both assets have genuine alpha. Compositing them over the site charcoal was inspected to ensure that the background haze visible in raw RGB previews is transparent, not a rendered rectangular backdrop. The full bent elbow and lowered hand fit within the selected character asset. The hero's fade is limited to its bottom 2% to preserve the lowered hand.

## Prompt record

Mascot edit: “Extend the supplied original character to complete the cropped raised elbow and mint sleeve; preserve the peace-sign hand, black hair, blue eye, wink, smile, white shirt, pink bow and grey skirt. Include both complete arms/hands and skirt to mid-thigh. Remove the landscape and output an isolated genuine-alpha cutout without further cropping, extra limbs, text or watermark.”

Cleanup edit: “Preserve the selected completed-arm character and remove every backdrop, aura, glow or shadow outside the silhouette; retain narrow antialiased edges and transparent margins.”

Logo: “Create one original Aomi monogram: an elegant capital A made from mint ribbon strokes with a restrained pink bow accent. Readable at 32px on charcoal; transparent background, generous internal space, no text, badge, circle, watermark or presentation sheet.”

The displayed images are artistic generated outputs; these are the condensed production prompts and intended constraints, not claims of exact pixel correspondence.

## Validation

Production build and TypeScript checks passed. Browser checks confirmed sequential prefix typing on the actual two-line h1, two garden canvases and no separate logo word loop or visible author label. Responsive layouts at 320, 390, 1280 and 1440px had no overflow; the new logo and completed mascot loaded. Full-page Three.js still reaches the footer. Reduced motion immediately draws both complete phrases; missing 2D canvas and disabled JavaScript expose the full HTML heading. API Docs retains 271 references; Scraper and admin render successfully. No browser exceptions or unexpected console errors were observed. Render/static visual checks reported zero FAIL, REFLEX or WARN.
