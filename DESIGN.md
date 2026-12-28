# Ceila, version 2: the worktable

Version 1 was rejected by the owner: "everything feels out of order", products and product pages "look very bad". What went
wrong: cut-out objects floating on one flat pink, an irregular grid, a fat display face used for everything, big empty
stretches, no light. What stays: the hero concept (a necklace that spells a name) as the guide for the whole site.

## The idea
Every page is the same worktable by the window. Blush satin-paper surface, soft daylight from the UPPER LEFT, long soft rosy
shadows to the LOWER RIGHT, red light glowing through glass. The necklace being made lies on it, with the maker's things
around: a scalloped dish of pearls, a spool of gold thread, satin ribbon, real cherries, stray beads. It must read as a
photograph, in order, unhurried. If something looks like a cut-out on a colour, it is not finished.

## Hero: the necklace frames the words
```
      Shop  Make yours                                          Search  Bag       (no logo here while at the top)
 (spool)       o  o                                      o  o          (ribbon)
            o            Pick the pieces.                    o
           o             We'll string them.                   o
          o                                                    o
 (dish)   o        [ Type your name        | Make it yours ]   o     (cherries)
           o                                                  o
             o  o  o  (c) (e) (i) (l) (a)  o  o  o
                           |          |
                        cherry       bow
```
- Centred. The necklace is a deep loop that enters from the top edge, swells, and closes at the bottom with the name. Headline
  and name field stand INSIDE the loop, so typing happens right above the letters that thread on.
- One window high at every size, the whole name and both charms visible, no text ever touched by a bead, prop or shadow.
- Phone, upright: loop nearly the full width, headline inside it, name and charms, then field and button below in thumb reach.
  Low and wide windows: loop at one half, words beside it. Small windows show fewer props, cropped by the edge, never shrunk to toys.
- With the phone's keyboard open the letters and the field are both in view.
- Tap a charm: it is swapped for the next one. One small tag with a dotted leader tells this at the bow ("Tap to swap"),
  gone after the first use. No row of pieces under the field.

## The logo flies
At the top of the home page the corner is empty: the necklace IS the logo. The five oval beads carry the wordmark's own
letterforms (outlines from images/logo.svg), lower case.
- Scroll down: the five letters leave the necklace one after another on an arc, the gold and enamel dissolve on the way, and
  they land in the corner as the exact wordmark with its exact spacing. The necklace closes the gap with pearls. Follows the
  scroll, softly smoothed, fully reversible, fine after a flick or a jump, right after resize, rotation, reload mid-page and going back.
- She types her own name: the same flight. The ceila beads leave for the corner, her letters thread on. Emptied field at the
  top of the page: they come back.
- Header sticks to the top after the hero. Other pages: the logo simply is in the corner. Reduced motion: a plain cross-fade.

## How the necklace works: pictures, not live 3D
The live WebGL strand is retired. Every bead, letter and charm is a path-traced picture with its shadow as a second picture,
all in the same light, drawn on a 2D canvas along a curve. Photographic on every device, light on batteries, no waiting.
- The curve is designed (a spline in the stage's own proportions), not left to physics: same good shape at every size.
  Pieces sit by arc length, touching, from the middle of the name outwards to beyond the top edge.
- Springs hold each piece to its place on the curve: it gives way to pointer or finger, neighbours follow, it settles calmly.
  Charms swing. New letters come in from the side along the thread and push the others on. Never jitter, overlap or gaps.
- Pieces rotate with the curve by at most what keeps the light believable; shadows never rotate, they always fall to the lower right.

## Colour (taken from the reference and the logo)
| Name | Hex | Use |
|---|---|---|
| Petal | #FCEBE9 | page ground, light side |
| Blush | #F6D3D1 | the table, shade side, picture grounds |
| Berry | #7A1238 | headlines, icons |
| Wine | #4A0A22 | reading text |
| Cherry | #C81D5C | the wordmark, main buttons |
| Pearl | #FFF9F6 | fields, drawers |
Leaf #4F5B22 only for the small handmade mark. Gold only as material in pictures.

## Type
- Display: a refined Didone with ball terminals that belongs to the wordmark but is less heavy than Rozha One. Compare DM Serif
  Display, Abril Fatface, Gloock, Bodoni Moda (optical sizes) beside the logo and choose. Page headlines only, sentence case.
- Letter beads: c, e, i, l, a are always the logo's own outlines, in every name. The other 21 lower-case letters come from the face
  that sits closest beside them, weight and x-height matched. Someone reading "michelle" must not see two alphabets.
- Everything else, product names too: Hanken Grotesk, 400 and 500. Prices tabular.

## Order (every page after the hero)
One centred column of at most 1366 px, side margins included (`--most`, `--side`, `--edge` in tokens.css), one left edge from header to
footer, one vertical rhythm. Only the hero, the charm strand and coloured grounds are as wide as the window. Everything lines up: pictures of one ratio (4:3, landscape), names
on one line, prices on one line. Generous but never empty: at 1440x900 no window without something to look at.
Products are PHOTOGRAPHED on the table, full-frame pictures with light, shadow and one or two props, never cut-outs.
Every product is on a card (the owner's ruling, 2026-12-27): pearl stock, a rose edge, the photograph mounted in it, name, words,
price and a real button; the shadow is rosy and falls to the lower right. Cards that take a name show letter beads: "yours", or her
name once she has typed one. The last card of the shop fills its row and leads to /make/.

## Words
"Pick the pieces. We'll string them." Plain, warm, sentence case. No invented facts: "pearl beads" not "genuine freshwater pearls",
"glass cherries" not "hand-blown", until the owner confirms. No emoji, no all-caps labels, no middle dots, no arrows after links.

## Floor
320 to 2560 wide, 360 to 1440 high, AA contrast, keyboard, 44 px targets, logical properties, reduced motion, 60 frames a second on a
middling phone, home page under 900 KB at first view, noindex stays.

## Contract
```
public/studio/sprites/<id>-<colour>.webp          the piece, transparent, light from upper left
public/studio/sprites/<id>-<colour>.shadow.webp   its shadow alone (rosy, red glow for glass), same scale
public/studio/sprites/letter-<a..z>.webp          oval bead, gold rim, ivory enamel, berry letter; letter.shadow.webp shared
src/necklace/sprites.json
  { "unit": 160,                      px of one pearl diameter in the files
    "pieces": { "pearl-white": { "w":..,"h":.., "cx":..,"cy":..,    pivot in px: centre of a bead, loop of a charm
        "len": 1.0,                   length along the thread in units
        "shadow": { "w":..,"h":..,"dx":..,"dy":.. },               offset of the shadow picture from the pivot
        "glyph": { "x":..,"y":..,"w":..,"h":.. } } } }             letters only: box of the letter in the bead
public/studio/props/<name>.webp                    dish, spool, ribbon-1, ribbon-2, cherries-1, cherries-2, beads-1, beads-2 (own shadow inside)
public/studio/light.webp                           soft window light and shade for the table, to multiply over the ground
public/studio/products/<slug>-1.webp, -2.webp      1600x1200 full-frame photographs on the table, the whole piece in the picture (LAYOUT in products.py)
public/studio/sprites/{clip,cord,chain}-<metal>.webp   what holds a strand; sizes in src/necklace/fittings.json (scripts/studio/fittings.py, .mjs)
/studio/small/<name>.webp                          every photograph 600 wide, for the grids; only kind-*.webp, made by vite.config.js. Product photos live in /photos/ (server/photos.js)
src/necklace/index.js   mountNecklace(el, { design, shape: 'hero'|'arc'|'necklace'|'bracelet'|'bag-charm'|'phone-strap', onPick, reducedMotion })
                        -> { setDesign, select(i), letterBoxes(), release(i, amount), resize, still(), destroy }
```
Pieces and colours as in src/lib/pieces.js; the `design` object is unchanged.

## The pages after the hero
- One grid for everything that is sold (`.goods` in site.css): 1 column on phones, 2 from 560 px, 3 from 700 px, because a landscape
  picture needs width; picture 4:3, then name, price with button, and
  handmade mark, each on a line the whole row shares (subgrid). Home, shop and "Goes well with" all use it. Nothing is offset.
- Product: one large picture and below it a row of thumbnails, the shown one marked by a cherry edge; the buy column stays beside it. The
  picture is as wide as the window's height allows, so that picture, thumbnails and button are in the first window. Click, tap, arrow keys and
  swipe move the strip, never the page. One picture: no row. Without scripts the thumbnails are links to the pictures. Pieces that
  can be changed have the name field and a close-up of the strand (shape 'arc') in the column, and the price follows.
- Customiser: the table fills the window, the piece is always in view and the page never scrolls. Below 900 px one step at a time.
  Closed strands lie lower and wider the longer the name, so its letters stay in a readable row; plain beads make room for it.
- Checks: `node scripts/check-hero.mjs` and `node scripts/check-pages.mjs`.

## Round 3: order, layers, small things

- **Order of the home page** is the owner's (admin, Home page). Every part brings the same air above and below, whatever stands next to it.
- **Layers.** `main` and every part of a page is a stacking context of its own (`isolation: isolate` in site.css). A z-index inside a part
  never competes with the header or the filter line; do not raise the header instead.
- **The lead card** of "Ready to go as they are" is as large as four. Its picture is 4:3 too; the room below goes to a larger name and all its words.
- **Social links** in the footer: those with words are lines like phone and email, words on the same edge; those with a sign alone share one row below.

## Sale, sold out, news and the charm strand

- **They are things on the table, not badges.** Satin, paper, thread and gold come from the studio (`scripts/studio/ribbons.py`, path-traced, 6 to 12 kB each, the frame 57 kB); the words on them are real text.
- **Ribbon.** Satin folded round the top left corner of a card: cherry for a sale ("Sale 15%"), wine for sold out. Sold out wins. On a frame of the strand it is a sash across the lower edge.
- **Price tag.** Cream paper, a gold eyelet, a cherry thread tied to the edge of the card. The new price first, the old one crossed out by a thread. The paper starts on the same left edge as the words. Beside a button, and on small phones, the two prices lie one above the other. It swings once when it comes into view.
- **One left edge.** Name, words and price of a card start at one edge, also in Arabic: the letters turn, the edge does not.
- **Charm strand.** What the owner puts forward hangs from pearls in oval gold frames. Three or more go round and round, two hang side by side over their own words, one hangs alone. No photograph: the first letter of the name. Without scripts it is a row that scrolls.
- **News.** The bar is a band of satin above the header; the pop-up is a gift card with a ribbon round it, once, after she has looked around.
- **Bag.** Goods, sale, coupon, shipping, total, in this order. What has changed since is said at the top in words. The form asks for name, phone, address and a note, and keeps what is typed until the order is sent.
