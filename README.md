# Ceila

A store for ready-made, handmade and made-to-order accessories, with an admin for its owner. One Node program serves the store,
the admin at `/admin/` and the API, from one SQLite file. The strands are path-traced pictures of beads drawn on a 2D canvas.
The design direction is in `DESIGN.md`, the plan and the API in `docs/backend.md` and `docs/round-2.md` (sales, orders, stock, coupons, news, numbers).

## Run it

```
npm install
ADMIN_USERNAME=owner ADMIN_PASSWORD=... npm run serve     # builds, then http://localhost:8080 and /admin/
npm run dev                                               # the same, builds and restarts when a file changes
npm test                                                  # API and store pages
node scripts/shops.mjs busy 8090                          # a shop with invented orders, sales, stock and visits, to look at; gone when stopped
```

| Environment | Meaning |
|---|---|
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | The owner's account, made at the first start (8 characters or more). Later changes here do nothing. |
| `DATA_DIR` | Database, photos, backups. `./.data`, in the container `/data`. |
| `PORT` | `8080`, in the container 80. |
| `TRUST_CF=1` | Behind Cloudflare: the limit on sign-in tries goes by the visitor's own address. Only when nobody can reach the server past Cloudflare. |
| `SITE_URL` | Where the shop lives, for the links customers get. By default `https://ceila.saltimedia.com`. |
| `NODE_ENV=production` | Set in the container. The session cookie then works over https only. |

An empty database is filled once with the first stock (`src/data/products.json` and its photographs), never again.

Container: `docker build -t ceila . && docker run -p 8080:80 -v ceila:/data -e ADMIN_USERNAME=... -e ADMIN_PASSWORD=... ceila`.
**Everything the owner makes is in `/data`: without a volume there it is gone with the next deploy.** The program starts without one
too, and then writes `WARNING: NO VOLUME AT /data` to its log: look there after the first deploy. It starts as root only to take over the
volume, then runs as `node`.

## Back up, restore, password

- Every night a copy of the database goes to `/data/backups/ceila-<date>.db`, 14 are kept, and one more is made before an update of the
  database. Photos are not in it, and it lies on the same disk: for a full backup copy the whole `/data` folder somewhere else.
- Restore: stop the container, copy the wanted file over `/data/ceila.db`, delete `/data/ceila.db-wal` and `/data/ceila.db-shm`, start it again.
  Then run `npm run set-password` in the container's terminal: the copy brings back the password and the signed-in devices of its day, and
  this ends them all. The photos belonging to the 14 nightly copies are kept; an older copy can miss some.
- Back to the program before an update of the database: it does not open the newer file ("from a newer version of the program"). Stop the container, copy
  `/data/backups/before-update-<n>.db` over `/data/ceila.db`, delete the `-wal` and `-shm` files, start the older program. What was saved since the update is not in it.
  Before update 3 (round 2) it is `before-update-3.db`. Tried with the program of round 1.
- **Back to `main` from here** (email of the customer, link to the order, emails): start the program of `main` on the same volume, nothing else. The database
  only got additions and `main` opens it as it is; no copy has to be put back and no order is lost. `main` does not show email, link or
  emails, sends nothing, and shows the 404 page for links customers already have. Coming back here, all of it is there again, and orders taken
  in between get a link. Tried in `test/back-to-main.test.js`. The copy `/data/backups/before-additions-<time>.db` is only for the case that something is broken; it holds customers’ details and stays until somebody deletes it.
- The mailbox with its password is `/data/mail.json`, for the program alone and in no backup. Lost: type it again under More, Email.
- Names, phones and addresses of customers are in the copies too: "Remove details" reaches a nightly copy only when that copy is replaced, after 14 days.
- Password lost: `npm run set-password` in the container's terminal. It asks for a new one, signs out every device and forgets it.

## Where things are

| What | Where |
|---|---|
| Server, database, API | `server/`: `app.js` puts it together, `shop.js` reads and writes, `check.js` says what may be typed; `orders.js`, `stock.js`, `promo.js` (coupons, news), `numbers.js`; `api.js` for the admin, `public.js` for the store, with its limits |
| Every rule about money (sale, coupon, shipping, total) | `src/lib/prices.js`, for server, store and admin |
| Screens of the admin | `admin/`: plain modules, no build. Words in `texts.js`, frame and sign-in in `main.js`, one file per screen in `screens/`, photos in `photos.js`, the preview of the store's card in `card.js`, its stage in `card.css` |
| Products, prices, contact, shipping | the database, changed in the admin; `src/data/products.json` is only the first stock |
| Pieces and bases of the customiser | `src/lib/pieces.js` (their prices are in the database) |
| Every other word on the site | `src/texts.js` |
| Pages (HTML) and the frame around them | `site/pages.js`, `site/layout.js`, sent by `server/pages.js` |
| The live data in the browser | `/catalogue/<version>.js`, read by `src/lib/catalogue.js` |
| Design system: what each token and component is for | `design-system/ceila/MASTER.md`, seen at `/design-system/` (not linked) |
| Colours, type sizes, spacing | `src/styles/tokens.css` |
| Buttons, fields, chips and the other components; the card (store and admin) | `src/styles/components.css`, `src/styles/card.css` |
| Rules of the customiser (limits, order, links) | `src/lib/design.js` |
| Bag and saved design (localStorage) | `src/lib/store.js` |
| What the bag shows: coupon, sums, order form, thank you | `src/lib/bag.js` |
| Ribbon, sash and price tag; news bar and pop-up (also the admin's previews) | `src/lib/sale.js`, `src/lib/news.js` |
| Charm strand of the home page | `src/lib/charm-strand.js` |
| The strand: curves, order, canvas | `src/necklace/` |
| Pictures | `public/studio`: `sprites` (beads, letters, charms, clip, cord, chain), `props`, `products` (photographs, 4:3), `sale` (satin, paper tag, gold frame); made by `scripts/studio/` (Blender) |
| Checks | `npm test`, `node scripts/check-hero.mjs`, `node scripts/check-pages.mjs`, `node scripts/check-admin.mjs`, `node scripts/check-work.mjs` |

## Placeholder until the shop owner decides

- All products of the first stock, their texts and prices, and the currency (USD).
- The product pictures are rendered from models, except the lily, the mug and the jewellery box.
- Ordering is off until the owner opens it in the admin. There is no payment online: the owner gets in touch.
- `noindex` is on every page. To open the shop to search engines, empty `ROBOTS` at the top of `site/layout.js`.
