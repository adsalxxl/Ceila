// What the shop sells, as it stands in the database. On the server fill() is called before a page is written; in the browser the
// page loads /catalogue/<version>.js first (see site/layout.js), which leaves the same data in window.CEILA.
import { setPrices } from './pieces.js'

export let products = [], categories = [], tags = [], bySlug = {}
export let shipping = { price: null, note: '' }
/** { price, from, until, where } while the owner offers local pickup, otherwise null. */
export let pickup = null
/** Round 2: today in the shop's time zone, "2027-01-31"; slugs in the owner's order; the parts of the home page that are shown, in order; news that runs today, { bar, popup }; orders { open, says }. */
export let featured = [], ready = [], parts = [], news = { bar: null, popup: null }, orders = { open: false, says: '' }, today = ''
let whole, cents

export function fill(data) {
  ({ products, categories, tags, shipping, pickup = null, featured, ready, parts, news, orders, today } = data)
  bySlug = Object.fromEntries(products.map((p) => [p.slug, p]))
  setPrices(data.prices)
  const format = (digits) => new Intl.NumberFormat('en-US', { style: 'currency', currency: data.currency, minimumFractionDigits: digits, maximumFractionDigits: digits })
  whole = format(0)
  cents = format(2)
}
if (typeof window !== 'undefined') fill(window.CEILA)

export const money = (n) => { const r = Math.round(n * 100) / 100; return (Number.isInteger(r) ? whole : cents).format(r) }
/** The owner says which point of a photograph stays in view; the middle needs no words. */
export const focus = (im) => (im.x === 50 && im.y === 50 ? '' : ` style="object-position:${im.x}% ${im.y}%"`)
