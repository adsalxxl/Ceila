# Ceila: design direction

Ceila sells accessories for women: ready-made, handmade, and pieces the customer puts together herself.
The site must be stunning at first sight, fancy and classy. This file is the source of truth for both builders.

## The idea: the strand
The product is things threaded and clipped together, so the site is too. A real 3D strand (pearls, glass, brass-coloured
metal, letter beads) hangs from the top edge of the page. The visitor types her name and the letters thread
themselves onto it. The hero is the product and the first step of the customiser at once. This is the ONE bold thing.
Everything around it is calm, generous and exact.

The brand already points here: the wordmark is a fat Didone whose ball terminals and i-dot look like beads and
cherries, and the shop's own photos show a glass cherry bag charm, crocheted lilies with pearls and a cherry mug.

## Colour
| Name | Hex | Use |
|---|---|---|
| Blush | #FED7DC | the main ground (the icon's own pink). Flood it, no white page with pink accents |
| Petal | #FFF1F2 | lighter surface: drawers, inputs |
| Cherry | #C81D5C | the logo's colour: main buttons, big headlines. On blush only for large text (about 4:1) |
| Wine | #4A0A22 | all reading text; ground of the customiser (velvet tray) |
| Leaf | #4F5B22 | rare: marks what is handmade. Nothing else |
Brass and pearl exist only as materials in the 3D work, never as flat CSS gold or CSS gradients.
Home goes from blush to a wine velvet section once, like opening a jewellery box, and back.

## Type
- Display: a face that can stand beside the wordmark (ball terminals, real thick and thin). Try Chonburi, Rozha One and
  Yeseva One next to the logo in a screenshot, choose one, note why at the end of this file. Large, tight, sentence case.
- Text and interface: Hanken Grotesk. Self-host both (fontsource), subset, `font-display: swap` with metric fallbacks.
- A clear scale; body 17-18 px, lines under 70 characters. Headlines in one colour and one style.

## Layout
Left aligned. The objects vary in size and break the grid; the text never does.

Home, desktop:
```
[ceila            Shop  Make yours            Search  Bag]
 \                                                     /
   o o                                             o o
       o o o                                 o o o
             O  [L] [A] [Y] [L] [A]  O  O            <- letters thread on as she types
                        |
                     (cherry)
Pick the pieces.                      Your name [ Layla     ]
We'll string them.                    (o)(o)(o)(o) loose pieces to clip on
                                      [Make it yours]  Shop ready-made
```
1. Hero, one full window.
2. Ready-made: objects laid out like on a dressing table, different sizes and offsets, name and price beneath. No boxes,
   no card borders, no grey shadows.
3. Handmade: the crocheted lily photo with leaf green, one short text.
4. Make yours: the wine velvet tray; choose what to make (bag charm, bracelet, necklace, phone strap), goes to /make/.
5. Footer: useful links and the wordmark very large, undistorted, cropped by nothing.

Phone: same order; the strand hangs as a deep U in the top 55 %, headline and name field below, all in one window.

Pages: `/`, `/shop/` (filters by kind, handmade, customisable; sort by price; state in the URL), `/product/<slug>/`, `/make/`,
404, and a bag drawer that opens from every page.

## Motion
- One orchestrated moment: on load the strand drops in and settles. After that it moves only because of the visitor:
  pointer, drag, scroll, typing, clipping on a piece.
- No fade-and-slide on every section, no hover effects on everything. Reduced motion: still strand, no swing.

## Words
Plain, warm, short, sentence case. Buttons say what happens ("Add to bag", then "Added to bag").
Headline: "Pick the pieces. We'll string them."
Never invent facts: no company story, reviews, counters, discounts, delivery promises, certificates, or real-metal and
real-gem claims. Say "gold-tone", "pearl beads", "glass".

## Not allowed
Cream page with a terracotta accent; small all-caps labels above headings; middle dots joining facts; arrows after link text;
one coloured or italic word inside a headline; numbered 01/02/03 sections; rows of identical rounded cards;
glassmorphism; gradient washes; emoji as icons; stock photos (none of the old Unsplash pictures); a distorted or redrawn logo.

## Floor
320 to 1920 px wide without sideways scroll; AA contrast; everything by keyboard with visible focus; touch targets 44 px;
logical CSS properties throughout so Arabic can be added; texts in one file; first view useful before the 3D has loaded;
3D code loaded separately from the page code; a still picture where WebGL is missing or lost.

## Who owns what
Strand builder: `src/strand/**`, `public/products/**`, `public/pieces/**`, `scripts/render*`, `strand-lab.html`.
Site builder: everything else.

### Contract between the two
```js
// src/strand/index.js  (loaded with dynamic import)
mountStrand(el, { design, view: 'hero' | 'tray', interactive: true, onReady, onFail, onSelect(index) })
  -> { setDesign(design), setInsets({top,right,bottom,left}), destroy(), still() /* Promise<Blob>, webp */ }
// setDesign animates the difference: new pieces thread on, removed ones slip off.

// src/strand/pieces.js  (plain data, no three.js import)
export const PIECES  // [{ id, name, kind: 'bead'|'letter'|'charm', price, colours: [{id,name,hex}] }]
export const BASES   // [{ id:'bag-charm'|'bracelet'|'necklace'|'phone-strap', name, price, min, max }]

// design, also what is stored in the bag
{ base:'necklace', metal:'gold'|'silver', pieces:[ { id:'pearl', colour:'white' }, { id:'letter', letter:'L', colour:'white' }, { id:'cherry', colour:'cherry' } ] }
```
Stills: `public/products/<slug>-1.webp`, `-2.webp` (1200x1500, transparent, soft contact shadow in the alpha) for each product
in `src/data/products.json` with `"image": "render"`. Loose pieces: `public/pieces/<id>-<colour>.webp` (320x320, transparent).
`public/products/hero-still.webp` and `hero-still-phone.webp`: the hero strand without letters, for the first paint and as fallback.

Added by the site builder: the hero strand is `src/data/hero-design.json`; render the hero stills from that file, so the
live strand takes over the same pieces. The page shows the still with `object-fit: cover; object-position: top` over the whole
hero (a window of 1440x900, on phones 390x844). `mountStrand` may return `select(index)` as well: the page calls it with the
picked piece, or -1, so the strand can mark it.

Added by the strand builder (all optional, nothing above changes):
- `mountStrand` also takes `insets`, `intro: false` (start settled, no drop) and `ground: 'blush' | 'wine'` (light and shadow;
  by default blush for `hero`, wine for `tray`). The handle also has `select(index)`.
- Hero: letters set the size and sit in the middle, charms hang below them, other beads run up both sides and are continued
  to the top edge. Negative left and right insets let the ends leave at the sides; the name itself always stays on the screen.
  With a top inset the beads leave at the sides below it. `insets.clear` (px from the top) is where words begin: shadows and
  falling pieces end above it.
- `src/data/hero-design.json` starts with C E I L A. After a change to it, to the page's insets or to the materials:
  `npm run dev -- --port 5199`, then `node scripts/render/hero.mjs` (it holds the insets of the two still sizes, and also takes `public/social.jpg`).
- Product pictures: `node scripts/render/scenes.mjs`, then
  `blender -b --factory-startup --python scripts/render/render.py -- --only heart-necklace-1 --samples 40`, then
  `node scripts/render/webp.mjs heart-necklace-1`. Same models as the live strand, photographed by Blender's path tracer
  (4.5 LTS, no graphics card needed, some minutes each). Loose pieces carry no shadow; the letter bead is blank.
- `strand-lab.html` in dev: every piece, base, name, ground and size by hand; `?sheet=blush` shows all pieces side by side.

## Decisions
- Display face: **Rozha One**. Set next to the wordmark it is the closest relative: the same ball terminals on c, a and r,
  the same strong thick and thin, and narrower than Chonburi and Yeseva One, so headlines can be set larger.
  Letter beads should use it too, so that the strand, the headlines and the logo speak with one voice.
- `package.json` and `vite.config.js` belong to the site builder; scripts and dev dependencies may be added to them.
  Pages are written by `site/pages.js` and served as virtual files; `strand-lab.html` keeps working as a plain file in dev.
