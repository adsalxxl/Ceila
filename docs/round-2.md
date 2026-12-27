# Round 2: sales, orders, stock, coupons, news, numbers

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
| GET /home, PUT /home | `{ featured: [ids], ready: [ids] }` | what the home page shows and in which order; 12 and 6 at most |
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
