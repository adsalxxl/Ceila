# Following an order, email and phone of the customer, emails (2026-12-28)

Adds to docs/round-2.md. The owner has no mailbox yet: everything is built, sending is off until it is set up under More, Email.

## Database: added to, never changed

`main` refuses a database whose `user_version` it does not know. So this work adds nothing to MIGRATIONS: `addWhatIsMissing` in `server/db.js`
runs at every start, adds what is not there (columns with a default, tables, indexes), copies the database to `backups/before-additions-<time>.db`
first when it has a column or table to add, and leaves `user_version` at 4. `test/back-to-main.test.js` opens a used database with the program of `origin/main` and
then with this one again.

| New | For |
| --- | --- |
| `orders.email` | the customer's address, `''` when there is none |
| `orders.track` | the token of her link, only for orders from the store; `NULL` once her details are removed |
| `mails` | one row per email: `state` waiting, sending, sent, failed; `tries`, `next_at`, `why`; `by_hand` 1 for "Send again". A unique index allows one row with `by_hand` 0 per order |

Orders that `main` takes have neither. At the next start here they get a link; where `main` removed a customer's details, email and link go too.

## Customer

- Email: needed in the store, optional in a sale written down. Latin letters only (an address in another script is refused). Search finds it.
- "Remove details" and the clean-up after two years take away name, email, phone, address, notes and the link.
- Phone: `libphonenumber-js` (min), asked for "possible", not "valid". Stored as `+963933111222`. The order form fetches the library when it opens.
  `country` (two letters) goes with a number written without its code. A number with `+` or `00` needs none, so old calls keep working.
  A sale written down: a number with its code is put into the same form, any other stays as she wrote it.
- The country the form starts with: `CF-IPCountry` (only with `TRUST_CF=1`), else that of the shop's phone or WhatsApp number, else none.

## Local pickup

Settings `pickup: { on, price, from, until, where }` (Shop details, Local pickup), off at first, free, 14:00 to 17:00. `where` is the pickup address,
plain text, needed to switch it on (a map may come later). The choice stands at the end of the order form; pickup shows the address and the hours.
The customer's own address is needed either way. `orders.pickup` keeps the hours as they
were when she ordered (`14:00-17:00`), `''` is shipping. The state stays `sent`; for pickup every screen and the email call it "Ready". An order that
asks for pickup after it was switched off is refused with `changed`, like a price that changed.

## Link

`<SITE_URL>/order/<token>`: 24 random bytes, base64url. The first 8 signs find the row (index), the whole is compared in constant time.
`SITE_URL` is a setting of the server, by default `https://ceila.saltimedia.com`; the Host header is never used.

| Order | Page |
| --- | --- |
| new, making, sent | number, day, step line, pieces, sums, ways to reach the shop |
| done | "This order is complete" and the way to the shop, nothing else |
| cancelled | that it was cancelled, ways to reach the shop, nothing else |
| details removed, unknown token | the 404 page |

Never name, email, phone, address or notes. `no-store`, `noindex`, `no-referrer`, not counted, not in our log. Scripts run only with the nonce of that
answer, so that nothing a proxy puts into the page can read the address. 60 unknown links in 15 minutes from one address: 429 for that address.
The thank-you view shows the link; `localStorage['ceila.follow']` keeps the last five, and the bag drops one when its order is done, cancelled or unknown.

## Emails

- `mail.json` in the data folder, mode 0600, holds the mailbox with its password. It is not in the database nor in its backups: after a loss of
  the volume the password is typed again. No answer, log or error contains it. It is only used for the address, server and port it was typed for.
- Port 465: TLS from the start. Every other port: STARTTLS or nothing is sent. The certificate is always checked.
- Switching on needs a successful test with exactly these settings (their mark is `tested` in the file).
- The email is written down in the same step as the order; the answer to the shopper does not wait for it. Next tries after 1, 5, 30, 120 and 360 minutes.
  Refused for good: given up at once. Older than two days, order ended, switched off: not sent.
- If the line breaks while the email is handed over, or the program stops then, nobody knows whether it arrived. It is not sent again by itself; the
  order says so and the owner can press "Send again".
- At most 5 emails in 24 hours to one address (the owner's "Send again" counts too).
- The name in the greeting is left out when it does not look like one: the email goes to whatever address was typed.

## API

Public, as before under `/api/shop`:

| Call | Body | Answer |
| --- | --- | --- |
| POST /country | `{}` | `{ country: 'SY' \| null }` |
| POST /orders | now also `email`, `country?` | 201 `{ number, whatsapp, link }` |
| POST /following | `{ tokens: [up to 5] }` | `{ open: [true, false] }`: which orders are still on their way |

Admin, under `/api/admin`:

| Call | Body | Answer |
| --- | --- | --- |
| Order | | also `email`, `phoneText` (easier to read), `link` (while it works), `mail: { state: 'off' \| 'none' \| 'waiting' \| 'sent' \| 'failed', at, why, again }` or null for a sale written down |
| POST /orders/:number/mail | | the `Order`; 409 `mail_off`, `no_email`, `ended` |
| GET /mail | | `{ on, name, address, host, port, hasPassword, tested }` |
| PUT /mail | `{ on, name, address, password?, host, port }` | the same; 400 `not_tested`. An empty `address` removes the mailbox and its password |
| POST /mail/test | the same without `on`, and `to` | `{ sent: true }`; 400 `mail_failed` with a sentence and its field |
