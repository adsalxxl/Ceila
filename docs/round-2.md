# Round 2: sales, orders, stock, coupons, news, numbers

Email and phone of the customer, the link to an order and emails: docs/orders-mail.md, which counts where the two differ.

The owner's twelve points of 2026-12-27, and how we build them. `docs/backend.md` stays the contract for what exists; this file adds to it.
The live shop already holds the owner's own products: every change of the database is a migration that keeps them, tried on a copy with data.
Still not in this round: online payment, customer accounts.

## What the owner asked, and what it becomes
| # | Asked | Becomes |
|---|---|---|
| 1 | "yours" looks weird on some products | No letter beads on cards any more: customisable products show their words like all others. One left edge for everything on a card, Arabic names too (they still read right to left). Hunt for the like of it on every page. |
| 2 | announcements, popups | "News": a bar at the top of the store or a popup, with dates and a preview |
| 3 | "Sold out" as a ribbon, top left | satin ribbon on the top left corner of the card |
| 4 | simple inventory and storage | "Stock": how many are left, where it is kept, what came in and went out; also beads and charms |
| 5 | track sales, also customised pieces, see requests | "Orders": shoppers send an order from the bag, the owner sees it with a picture and a parts list of every customised piece; sales made elsewhere can be written down |
| 6 | featured products on the home page, unique | the charm strand, see below; chosen and ordered in the admin |
| 7, 8 | sale on a product, shown in a cool way, ribbon | jeweller's price tag on a thread, and a satin ribbon |
| 9 | automatic tag "On sale" | a tag that looks after itself |
| 10 | coupons, easily | "Coupons" |
| 11 | WhatsApp: icon and number, no word | footer and everywhere else; `aria-label` keeps the word for screen readers |
| 12 | statistics, easy to read | "Numbers" |

## Words
| Thing | Meaning |
|---|---|
| Order | sent by a shopper from the bag, or written down by the owner (`source`: `store`, `owner`). No payment online: the owner gets in touch. Keeps names, prices and pictures as they were at that moment. |
| Order state | `new`, `making`, `sent`, `done`, `cancelled`. Besides it `paid` yes or no. |
| Sale | of a product: a percentage off or a lower price, with an optional last day. Customisable products only take a percentage (their price follows the beads). |
| Stock | a whole number per product, or `null`: not counted. 0 shows as sold out by itself. The switch "Sold out" still exists and wins. |
| Featured | on the charm strand of the home page. Its own order. Not the same as `onHome`. |

## Rules
- The server alone decides prices, sales, coupons, shipping and stock. What the browser sends is only: which piece, which design, how many, which code.
- An order and its stock go through one transaction: two shoppers cannot both get the last piece. If something changed since the bag was
  filled (price, stock, coupon), the answer is 409 with the new state, the bag shows what changed, and nothing is ordered.
- Stock goes down when an order arrives, comes back when it is cancelled, goes down again when it is taken up again. Every change is one line in the history.
- Beads and charms are counted per colour, letters per letter and colour. A shortage never stops a shopper; it is shown to the owner on the order and in Stock.
- Sale ends at the end of its last day, in the shop's time zone (`settings.timeZone`, default `Asia/Damascus`). Coupons, news and Numbers use the same days.
- "On sale" is a tag with the id `on-sale`: first in the shop's tag filter, on the product page, in search, in the admin's filter. It exists only
  while a visible product is on sale, cannot be renamed, deleted or given by hand. The name is reserved.
- A line made from a customisable product remembers that product (`{ slug, design }`), so that its sale applies and the order says what it was. The design's
  base has to be the product's category. A strand made on /make/ from nothing has no slug.
- One coupon per order. It takes its share of the goods after sales, never of the shipping (except `free-shipping`), never below 0. Money is rounded once, per order, half up to a hundredth.
- Customers' names, phones and addresses: only in the database and the admin, never in the log, in public files or in the address bar. "Remove details" on an
  order wipes them and keeps the sale. Orders older than two years lose them by themselves.
- Numbers are counted without cookies and without storing who came: per day and page only. Known robots and the signed-in owner are not counted.
- `orders.open: false`: the bag works as today ("Checkout opens soon"). That is how the migration leaves it: the owner opens it.

## Settled while building (server)
- **Money.** A sale price is a price: rounded per piece, half up, so that price times number is the sum. The coupon is rounded once, per order. All of it is in
  `src/lib/prices.js`, for server, store and admin (`/admin/shared/prices.js`).
- **Quote lines**: a piece that is no longer there comes back with `gone: true` and no name. `qty` is lowered to what is left, and `left` is then given too, also above 3.
  A strand whose product no longer fits it (or is gone) becomes a strand of its own, without the sale. Equal lines are added up.
- **Orders from the store**: 409 `changed` carries `error.quote`; 409 `closed` while ordering is off; `website` is the hidden field for robots, it must be sent empty or not at all.
- **Limits**: 30 lines, 20 of each. Per address and in all: 600 / 20000 checks and 30 / 1000 tries to order in 15 minutes, 30 / 500 orders a day, 300 / 30000 `seen` in
  10 minutes. 20 different wrong codes an hour (1000 in all), then no code is looked at any more; every code that does not work gets the same sentence.
- **Held stock**: the first 5 open store orders of an address and day take their pieces off the shelf. Later ones arrive too, with `held: false` and a line in the
  history, and take them when the owner moves them on from `new`. A phone network puts many people behind one address, so nobody is sent away at the sixth order.
- **Beads can be promised**: `stock` of a part may be below 0, that many are missing. A product's never is; an owner's step that would need more answers 409 `no_stock`.
- **Order** gains `held`, `day`; **OrderLine** gains `base`, `metal`, and has no `picture`: the admin draws `design` itself. `parts`, `short` and the parts of /stock are
  `{ id, name, colour, colourName, letter, kind, picture, count }`, `id` as in `part` of POST /stock (`pearl:white`, `letter:white:A`), `picture` the address of the bead's picture.
  In `short`, `count` is how many are missing.
- **OrderShort** `{ number, source, state, paid, at, day, name, pieces, total, custom, short, lines: [{ name, qty, photo, design }] }`, the first three lines. `before` is the number of the last order in the list.
- POST /orders of the admin also takes `ownNote` and `key` (a second tap answers 200 with the first order). `state` is `done` and `paid` true unless said otherwise.
- **Removing details** also empties both notes. It happens by itself two years after the order. Nightly copies of the database keep them up to 14 days longer.
- **Stock**: POST /stock also takes `low` and `keptIn`, alone or with `change` / `count`, for products and parts; `why` may be left out. Entries of the history also say `id`, `productId`, `part`, `name`, `colourName`, `letter`; `before` is an `id`.
- **"On sale"**: `tagIds` has `on-sale` first while a visible product is on sale (ignored when sent back); GET /tags has it first with `auto: true`; changing it, or another tag of that name: 409 `reserved`.
  A tag of the owner that already had this name becomes "On sale (by hand)" with the migration.
- **Home**: `ready` is `onHome` with an order of its own; until it is set, the order of the shop. PUT /home takes either part.
- **News**: `look` is `cherry` or `blush`. `button` null or `{ text, link }`, the link a page of the shop (`/shop/`) or an https address. `photoId` from POST /photos; answers also carry `photo`. A popup needs a title, a bar a title or a text.
  `coupon` is the code; the store only names it while it works.
- **Coupons**: codes of 3 to 24 letters, digits, `-`, `_`, compared in capitals. `least`, `times`, `from`, `until` may be null.
- **POST /seen** also takes `first: true` when the shopper came from outside (`document.referrer` is not ours): that is what `visits` counts, everything else is counted per page.
- **Numbers**: `custom.names` is how many pieces carried a name. `sales` are totals with shipping. `stock.low` counts products and parts. Also `days`, `from`, `until`.
- **What the store gets**, in the templates and the catalogue: per product `price` (before the sale), `now`, `onSale`, `sale` (null unless it runs), `out` (and `soldOut`, the same),
  `left` (1 to 3, else null); from `src/lib/catalogue.js` also `featured`, `ready` (slugs in order), `news` `{ bar, popup }`, `orders` `{ open, says }`, `today`.
  Pages are written anew at midnight in the shop's time zone.
- A shop with everything in it, to look at: `node scripts/shops.mjs busy 8090`.

## API, public (`/api/shop`, JSON, own `Origin`, limited per address)
| Call | Body | Answer |
|---|---|---|
| POST /check | `{ lines: [{ slug?, design?, qty }], coupon? }` | `Quote` |
| POST /orders | the same and `{ name, phone, address, note, total, key }` | 201 `{ number, whatsapp }`; 409 `changed` with `quote`; 400 with `fields`. `total` is what the shopper saw, `key` a random id so that a second tap makes no second order. `whatsapp`: a link with the order number in a ready message, when the shop has a number |
| POST /seen | `{ page: "/product/x/" }` | 204, always |
```
Quote { lines: [{ slug, design, name, qty, was, price, sum, soldOut, left }], goods, coupon: { code, says, off } | null, couponError, shipping, total }
```
`was` is the price before the sale, `price` the one that counts. `left`: only when 3 or fewer are left. `shipping` null: not decided.

## API, admin (as before, under `/api/admin`)
`Product` gains: `sale: { kind: "percent" | "price", value, until } | null`, `onSale` (true while it runs), `now` (price today), `stock` (number or null),
`keptIn` (text, 60), `low` (warn at this number, default 2), `featured`. `ProductInput` takes `sale`, `keptIn`, `low`, `featured`; `stock` only on POST, later through /stock.
`soldOut` stays the switch, `out` is the truth (switch, or 0 left). `until` is a day, `2027-01-31`, or null.
| Call | Body | Answer |
|---|---|---|
| GET /orders?state=&find=&before= | | `{ orders: [OrderShort], counts: { new, making, sent }, more }`, newest first, 50 at a time; `find` in number, name, phone, piece |
| GET /orders/:number | | `Order` |
| POST /orders | `{ lines: [{ productId?, design?, text?, qty, price? }], name, phone, address, note, day, state, paid }` | 201 `Order`: a sale made elsewhere; `text` for something that is not in the shop |
| PATCH /orders/:number | `{ state, paid, note, ownNote }` any part | `Order` |
| DELETE /orders/:number/details | | 204, customer's details wiped |
| GET /stock | | `{ products: [{ id, name, photo, stock, low, keptIn, out }], parts: [{ id, name, colour, colourName, letter, kind, stock, low, keptIn }] }` |
| POST /stock | `{ productId \| part, change \| count, why }` | the row. `change` +5 or -1, `count` the number on the shelf, null: no longer counted. `why`: `came`, `sold`, `broken`, `counted`, or text |
| GET /stock/history?productId=&part=&before= | | `{ entries: [{ at, change, after, why, order }], more }` |
| GET /coupons, POST, PATCH /:id, DELETE /:id | `{ code, kind: "percent" \| "amount" \| "free-shipping", value, from, until, least, times, on, note }` | with `used`, `state` (`runs`, `waits`, `over`, `used-up`, `off`) |
| GET /news, POST, PATCH /:id, DELETE /:id | `{ kind: "bar" \| "popup", title, text, button: { text, link }, coupon, photoId, from, until, on, look }` | with `state` as above. Of each kind the newest running one is shown |
| GET /home, PUT /home | `{ featured: [ids], ready: [ids], parts: [{ id, on }] }` | what the home page shows and in which order; 12 and 6 at most |
| GET /numbers?days=7\|30\|90\|365 | | see below |
```
Order { number, source, state, paid, at, name, phone, address, note, ownNote, lines: [OrderLine], goods, coupon, off, shipping, total, short: [part], history: [{ at, what }] }
OrderLine { productId, name, qty, was, price, sum, photo, design, picture, parts: [{ name, colourName, letter, count }] , letters }
Numbers { sales: { now, before, byDay: [{ day, orders, sum }] }, orders: { now, before }, visits: { now, before, byDay }, average, best: [{ productId, name, photo, qty, sum }],
          custom: { orders, sum, names, pieces: [{ name, colourName, count }] }, looked: [{ productId, name, photo, views, sold }], coupons: [{ code, used, off }], stock: { out, low }, waiting }
```
`settings` gains `orders: { open, says }` (`says`: what the shopper reads about paying and delivery) and `timeZone`.
Cancelled orders count nowhere. "before" is the same number of days before that.

## Look (binding for the store; the rest of DESIGN.md stays)
Everything new is made of things from the worktable: satin ribbon, thread, jeweller's tags, pearls, gold. No red starbursts, no flat stickers.
```
 card, on sale                    home, the charm strand
 //SALE//--------+        ~~o~o~o~~.                      .~~o~o~o~~      pearls on a thread, from edge to edge
 /  photo        |                  `~o~o~( pendant )~o~o~`
 |               |            |            |        |           |         each featured product hangs from it in an
 |         leaf  |          (oval)      (  OVAL  )      (oval)            oval gold frame, like a big letter bead;
 | Name          |            |         ( photo  )        |               the middle one is the largest
 | words         |                       `------`
 | (tag: $18)~~  |                 Name, words, price, button             swipe, drag, arrow keys: the strand moves on
 +---------------+
```
- **Ribbon**: a band of satin across the top left corner, folded round the edges of the card, light from the upper left. Cherry for "Sale" with
  the percentage when there is one, wine for "Sold out". Sold out wins over sale. The words are real text. The handmade leaf moves to the lower left of the photo.
- **Sale price**: a small paper tag on a thread, the kind a jeweller ties to a ring: new price large, the old one crossed out by a thread. On the product page
  a larger one, with the last day in words ("Until Sunday"). It swings once when it comes into view, then hangs still.
- **The charm strand** is the one bold thing of this round. 1 to 12 pieces, good with every number; without any the section is gone. It must not compete with the hero:
  no letters, no name on it. Below it "Ready to go as they are" stays as it is.
- **Bar**: one line of satin at the very top, closes and stays closed until its text changes. **Popup**: a card like a gift card on the table, once per visitor, after
  a few seconds, never over the bag, the order form or /make/, never on top of another; closes with Esc, the cross and beside it.

## The admin's part, as built

- Files: `admin/screens/{orders,order,sold,stock,coupons,news,home,numbers}.js`; `admin/{sale,pick,strand,when}.js`; all new styles, also for paper, in `admin/work.css`.
- Previews take the store's own code: `vite.config.js` (SHARED) hands ribbons, price tags, news and the drawing of strands to `/admin/shared/`. Nothing of it is copied.
- The preview of news stands in a frame of the same address without scripts, so the admin's Content-Security-Policy has `frame-src 'self'`. Browsers write "Blocked script execution"
  into the console there; that is meant to be, and the checks leave it out.
- Numbers: "Looked at, but not bought" leaves out what is in "Sold most often".
- `scripts/check-work.mjs` does the owner's work on every new screen, then looks at all screens at 320, 390, 820, 940 and 1440 in a busy, an Arabic and an empty shop. It runs beside `check-admin.mjs --no-build`.

# Round 3 (2026-12-28)

What the owner asked: one column of 1366 px, pictures 4:3, one large picture with thumbnails, the order of the home page, the header on top of everything,
icon and text of social links. The look is in `DESIGN.md`.

- **Home**: GET and PUT /home also have `parts: [{ id, on }]`, ids `featured`, `ready`, `handmade`, `make`, in the order of the page. PUT takes all four or
  none of them (400 `parts` otherwise). A shop that never set it: this order, all on. The hero is always first and is not in the list. A part that is on but has nothing in it is left out.
- **Social links**: `settings.social.<network>` is `{ url, icon, says, text }`: address, icon shown, text shown, the text (40 signs). PATCH takes any part of
  it, or a plain text, which is the address only. A new address starts with the icon alone; an empty one puts all four back to the start. An address with neither icon nor
  text is refused (`social.<network>.says`), as is a shown text without words (`social.<network>.text`). `src/lib/networks.js` writes the link for the store and for the preview in the admin.
- **Update of the database** (version 4): stored links become `{ url, icon: true, says: false, text: '' }` and look as before. The copy from before is `backups/before-update-4.db`.
- **Pictures of the first stock** (`server/pictures.js`): once, at the first start. A photo of a product is changed for its new 4:3 version only when its file is, byte for byte, one
  that the program laid in (`server/first-pictures.json`), also when the owner had moved its crop. Of the three small given photographs only the crop is set, and only where it still was the middle.
  The new file has a new name; the old one stays for its orders and is cleared after 15 days when nothing shows it. Photos and crops of the owner stay as they are.
- **Going back** to the program of round 2 needs that copy of the database: the older program refuses a newer database (steps in `README.md`).
- Checks: `check-pages.mjs` has the column, the header while scrolling, the thumbnails, every order of the home page and the footer links; `check-work.mjs` the order in the admin; `check-admin.mjs` the social links.
