# Ceila backend: plan and contract

One Node program serves everything: the store, the admin at `/admin/`, the API at `/api/`. One container, one volume (`/data`).
The owner is not technical. Whatever she saves is on the store at the next page load: no build, no deploy, no "publish".

## Stack
- Node 24, Fastify, `node:sqlite` (WAL), sharp. Plain JS modules, no framework, no TypeScript, few dependencies.
- The store's HTML is written by `site/*.js` on request, from the database, and kept in memory until something is saved,
  by this process or by another one on the same file.
  Vite only builds the scripts and styles (manifest). Look and behaviour of the store stay as they are.
- `DATA_DIR` (default `./.data` in development, `/data` in the container): `ceila.db`, `photos/`, `backups/`.
- First start with an empty database: filled once from `src/data/products.json` and `public/studio/products/`. Never again after
  that, also when the owner has deleted everything.
- `server/` server, database, API. `admin/` the admin's screens. `site/`, `src/` the store.

## Words
| Thing | Meaning |
|---|---|
| Category | exactly one per product ("Bag charms"). `id` is the old `kind`. The ones that belong to a strand (bag-charm, bracelet, necklace, phone-strap) can be renamed and reordered, not deleted: `locked: true`. |
| Tag | any number per product ("Cherry", "Gift", "New"). Free, made by the owner. |
| Customisable | the shopper puts her name on it. Only possible in the four locked categories. The price of such a product is what its starting strand costs, so it follows the bead prices and is read-only on the product. |
| Hidden | not on the store, its address answers 404. |
| Sold out | on the store, marked, cannot be added to the bag. |

## Rules
- Money is stored in hundredths as whole numbers, and travels in the API as a decimal number (`24.5`).
- A product's address (`slug`) comes from its first name and never changes on a rename. Names without Latin letters: `piece-<id>`.
- Deleting a product is soft: 30 days in "Deleted", can be brought back, then it is removed with its photos.
- Deleting a tag takes it off all products. Deleting a category that has products is refused (`category_in_use`, with `count`).
- The operator's ruling, 2026-12-27: "all English only with support to type in arabic or any rtl language if needed." Store and admin are
  English and left to right, no translation, no switch. What the owner types may be Arabic, Hebrew, Persian or mixed: each such text finds
  its own direction (`dir="auto"`, `text-align: start`; helpers in `src/lib/words.js`), prices and the layout around it stay put. Always escaped.
- Arabic letters: Amiri Bold beside DM Serif Display, Vazirmatn beside Hanken Grotesk, loaded only when such letters are on the page; other
  scripts use the system's face. Search ignores tatweel and short vowels and takes the forms of alef, ة/ه and ى/ي as one letter.
  The letter beads stay A to Z.
- Text from the owner is plain text, no HTML.

## API
JSON, UTF-8, under `/api/admin`. Everything except `GET/POST /session` needs the session cookie (else 401 `signed_out`).
Every write needs `Content-Type: application/json` (photos: multipart) and an `Origin` of our own (else 403).
Errors: `{ "error": { "code": "invalid", "message": "Plain sentence for the owner.", "fields": { "name": "Give it a name." } } }`,
400 invalid, 401, 403, 404, 409, 413 too large, 415 wrong type, 429 too many tries (`Retry-After`).

| Call | Body | Answer |
|---|---|---|
| GET /session | | `{ signedIn, user }` (always 200) |
| POST /session | `{ username, password }` | `{ signedIn: true, user }`; 401 `wrong_login`; 429 |
| DELETE /session | | 204 |
| PUT /password | `{ current, next }` | 204; other devices are signed out and forgotten; 429 |
| GET /products | | `{ products: [Product], deleted: [Product] }` in store order |
| GET /products/:id | | `Product` |
| POST /products | `ProductInput` | 201 `Product` (goes to the front) |
| PATCH /products/:id | any part of `ProductInput` | `Product` |
| POST /products/:id/copy | | 201 `Product`, hidden, "Copy of ..." |
| DELETE /products/:id | | 204 (soft) |
| POST /products/:id/restore | | `Product`, hidden |
| PUT /products/order | `{ ids: [..] }` all that are not deleted | 204; 409 `changed` if the list is not the current one |
| POST /photos | multipart, one file `photo` | 201 `Photo`; not tied to a product until a product is saved with it |
| GET /categories | | `{ categories: [{ id, name, locked, count, strandPrice }] }` in order. `strandPrice`: only on locked ones, what a new customisable product of this category costs with today's bead prices |
| POST /categories | `{ name }` | 201 |
| PATCH /categories/:id | `{ name }` | the category |
| DELETE /categories/:id | | 204; 409 `locked` or `category_in_use` |
| PUT /categories/order | `{ ids }` | 204 |
| GET /tags | | `{ tags: [{ id, name, count }] }` by name |
| POST /tags | `{ name }` | 201; an equal name (any case) answers 200 with the existing one |
| PATCH /tags/:id | `{ name }` | the tag; 409 `exists` |
| DELETE /tags/:id | | 204 |
| GET /settings | | `Settings` |
| PATCH /settings | any part of `Settings` | `Settings` |
| GET /beads | | `{ bases: [{ id, name, price }], pieces: [{ id, name, kind, price }] }` (names are fixed) |
| PATCH /beads | `{ bases: { id: price }, pieces: { id: price } }` any part | as GET |

```
Product       { id, slug, url, name, categoryId, price, brief, text, made, fits, handmade, customisable, soldOut, hidden,
                onHome, tagIds: [], photos: [Photo], createdAt, updatedAt, deletedAt }
ProductInput  { name*, categoryId*, price* (not when customisable), brief, text, made, fits, handmade, customisable, soldOut,
                hidden, onHome, tagIds, photos: [{ id, x, y }] }          * needed on POST
Photo         { id, url, small, width, height, x, y }    x, y: 0 to 100, the point kept in view when cropped to 4:3; default 50, 50
Settings      { contact: { email, phone, whatsapp, address, hours },
                social: { instagram, facebook, tiktok, snapchat, pinterest, youtube, x, telegram }, each { url, icon, says, text },
                shipping: { price, note }, currency }
```
- `fields` names what is wrong by its path in the body: `name`, `photos`, `social.instagram`, `shipping.price`, `bases.necklace`, `pieces.pearl`.
- `user` in the session is the user name as text. `count` of tags and categories: products that are not deleted.
- Restoring gives a product its old place in the order. (The admin's Undo sends `hidden` back as it was with a PATCH.)
- `x`, `y` of a photo are used as they are for `object-position: x% y%`.
- Limits: name 80, brief 90, text 1200, made and fits 160, tag and category name 40, 8 photos per product, 15 MB per photo.
- `photos[0]` is the main one, `photos[1]` appears on hover. JPEG, PNG, WebP, AVIF, GIF (first frame); HEIC answers 415 with a sentence that helps.
- `social.*` accepts a full address, `@name` or `name`, and is stored as a full https address of that network. Empty: not shown. Icon and text of a link: `docs/round-2.md`, round 3.
  Names become `www.instagram.com/<name>`, `www.facebook.com/<name>`, `www.tiktok.com/@<name>`, `www.snapchat.com/add/<name>`,
  `www.pinterest.com/<name>`, `www.youtube.com/@<name>`, `x.com/<name>`, `t.me/<name>`. An address of another site is refused.
  Pinterest's country addresses (`pinterest.de`, `pinterest.co.uk`, ...) are listed one by one in `server/check.js`.
- `phone`, `whatsapp`: international form, spaces allowed; the store makes `tel:` and `https://wa.me/` links.
- `shipping.price` 0 means free shipping. `null` means not decided: the bag says that shipping is added later.
- `currency`: ISO code. Changing it changes the sign, not the numbers.
- `onHome`: shown under "Ready to go as they are" on the home page, in store order, at most 6; the first is the large card.

## Files of the admin
`/admin` leads to `/admin/`. `/admin/*` serves the folder `admin/` as it is, and what it shares with the store:
| Address | File |
|---|---|
| `/admin/shared/tokens.css` | `src/styles/tokens.css` |
| `/admin/shared/wordmark.js`, `words.js` | `src/lib/wordmark.js`, `src/lib/words.js` |
| `/admin/shared/hanken.woff2`, `hanken-ext.woff2` | `@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2`, `...-latin-ext-wght-normal.woff2` |
| `/admin/shared/serif.woff2` | `@fontsource/dm-serif-display/files/dm-serif-display-latin-400-normal.woff2` |
| `/admin/shared/arabic.woff2` | Vazirmatn, all weights. `tokens.css` names it `'Vazirmatn Variable'` in `--text` |
| `/admin/shared/arabic-serif.woff2` | Amiri Bold, declared as weight 400. `tokens.css` names it `'Amiri'` in `--display` |

Give both `@font-face` rules `unicode-range: U+0600-06FF, U+0750-077F, U+0870-08FF, U+200C-200F, U+FB50-FDFF, U+FE70-FEFC`.

CSP: `default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob:; connect-src 'self'; manifest-src 'self';
form-action 'self'; base-uri 'none'; frame-ancestors 'none'`. (`blob:` for photos shown while they are being uploaded.)
Screens are addressed behind a `#` (`/admin/#/products/12`), the server never sees them.

### Details settled while building
- Run it: `ADMIN_USERNAME=owner ADMIN_PASSWORD=<8 or more> PORT=8080 DATA_DIR=./.data npm run serve` (builds, then serves store, API and `admin/`).
- Ids: products and tags are whole numbers, categories and photos are strings. Unknown fields in a body are ignored, so a whole
  `Product` can be sent back.
- Every write needs the `Content-Type` header, also one without a body (copy, restore, DELETE).
- Categories: an equal name (any case) answers 409 `exists`. Products under "Deleted" count for `category_in_use`, because they can come back.
- `price` is ignored while a product is customisable. When that is switched off without a new price, the last one stays.
- A wrong current password in `PUT /password` is 400 `invalid` with `fields.current`; it counts as a try. A new password has 8 characters or more.
- The address of a copy (`copy-of-...`) is made anew when the hidden copy gets its own name for the first time.
- More than 6 products may be marked `onHome`; the first 6 in store order are shown.
- "Made by hand" on the home page shows the newest visible handmade product with a photo as the card, and the next newest as the large picture.
- HEIC answers 415 `heic`, other files 415 `not_a_picture`, too many bytes or pixels 413 `too_large`.

## Store side
- Shop: filter by tag beside the categories, only tags in use, `?tag=<id>`; tags on the product page link there. Search finds tags.
- Footer on every page, and on phones: contact details and social links, only what is filled in.
- Bag: goods, shipping (the fixed price, once per order), total. Checkout stays closed: "Checkout opens soon".
- A new category appears in the shop filter and the footer by itself. Empty categories are not shown.
- `/catalogue/<version>.js` is public: it names only categories and tags that a visible product has.
- Zero products, one product, 200 products, no photo, a very long name: the store stays in order.

## Security
- One owner account. First start: created from `ADMIN_USERNAME` and `ADMIN_PASSWORD` in the environment; later changes there do nothing
  (`npm run set-password` in the container resets it). scrypt, random session token stored hashed, cookie `HttpOnly; SameSite=Strict;
  Secure` and named `__Host-...` in production, 30 days. `TRUST_CF=1`: address from `cf-connecting-ip`.
- Tries at the password, per 15 minutes: 8 per address and 1000 from everywhere together. A sign-in also leaves a second cookie of
  the same kind (365 days, a new one each time, stored hashed): "this device has signed in before". Such a device, and one that is signed
  in, has 8 tries of its own and none of the other limits, so strangers cannot lock the owner out. The cookie opens nothing by itself.
  Changing the password forgets those of the other devices, `npm run set-password` all of them.
- Why 1000: it takes 125 addresses at once to keep a new device out, and leaves at most 35 million guesses a year against a password
  of 10 characters or more.
- Uploaded files are decoded and written again by sharp, under names of our own; the original name is never used. Pixel limit.
- Admin pages: CSP without inline scripts, `frame-ancestors 'none'`, `no-store`, noindex.
- This repository is public: no passwords, no tokens, no data of the owner in it.
- Backup of the database every night into `/data/backups`, 14 kept, also right before any migration. Photos that belong to nothing are
  cleared after 15 days, so that each of the 14 finds its photos.
