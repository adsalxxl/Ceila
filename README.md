# Ceila

Storefront for ready-made, handmade and made-to-order accessories. Static pages built with Vite, plain JavaScript,
and a 3D strand in three.js. The design direction is in `DESIGN.md`.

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
| Pieces, bases and their prices in the customiser | `src/strand/pieces.js` |
| Every other word on the site | `src/texts.js` |
| Pages (HTML) and the frame around them | `site/pages.js`, `site/layout.js` |
| Colours, type sizes, spacing | `src/styles/tokens.css` |
| Rules of the customiser (limits, order, links) | `src/lib/design.js` |
| Bag and saved design (localStorage) | `src/lib/store.js` |
| 3D strand | `src/strand/` |
| Pictures | `public/photos` (photographs), `public/products` and `public/pieces` (rendered from the 3D models), originals in `images/` |

A new product is one entry in `products.json`; its page is built from it. A photograph also needs its real size in
`PHOTOS` in `src/lib/catalogue.js`, so that it is never shown larger than it is.

## Placeholder until the shop owner decides

- All products, texts and prices, and the currency (USD).
- The rendered product pictures. They show the 3D models, not photographs of real pieces.
- Checkout: there is none. The button in the bag is disabled and says so.
- `noindex` is on every page. To open the shop to search engines, empty `ROBOTS` at the top of `site/layout.js`.
