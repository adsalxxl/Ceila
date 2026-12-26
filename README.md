# Ceila

Storefront for ready-made, handmade and made-to-order accessories. Static pages built with Vite and plain JavaScript;
the strands are path-traced pictures of beads drawn on a 2D canvas. The design direction is in `DESIGN.md`.

## Run it

```
npm install
npm run dev       # http://localhost:5173
npm run build     # writes dist/
npm run preview   # serves dist/
```

`docker build -t ceila . && docker run -p 8080:80 ceila` builds the same thing and serves it with nginx.

## Where things are

| What | Where |
|---|---|
| Products, their texts and prices | `src/data/products.json` |
| Pieces, bases and their prices in the customiser | `src/lib/pieces.js` |
| Every other word on the site | `src/texts.js` |
| Pages (HTML) and the frame around them | `site/pages.js`, `site/layout.js` |
| Colours, type sizes, spacing | `src/styles/tokens.css` |
| Rules of the customiser (limits, order, links) | `src/lib/design.js` |
| Bag and saved design (localStorage) | `src/lib/store.js` |
| The strand: curves, order, canvas | `src/necklace/` |
| Pictures | `public/studio`: `sprites` (beads, letters, charms, clip, cord, chain), `props`, `products` (photographs, 4:5); made by `scripts/studio/` (Blender) |
| Checks | `node scripts/check-hero.mjs`, `node scripts/check-pages.mjs` |

A new product is one entry in `products.json`; its page is built from it. Its photographs are `public/studio/products/<slug>-1.webp`
and `-2.webp`, 1200x1500; until they are there a plain piece of the table stands in. `"image": "photo"` marks a small photograph
(800x1000), which is never shown as large as the others.

## Placeholder until the shop owner decides

- All products, texts and prices, and the currency (USD).
- The product pictures are rendered from models, except the lily, the mug and the jewellery box.
- Checkout: there is none. The button in the bag is disabled and says so.
- `noindex` is on every page. To open the shop to search engines, empty `ROBOTS` at the top of `site/layout.js`.
