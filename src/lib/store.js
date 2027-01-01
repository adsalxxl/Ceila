// The bag and the design on the tray. Both live in localStorage on this device and nowhere else, until she sends an order.
import { bySlug } from './catalogue.js'
import { decode, encode, priceOf } from './design.js'
import { cents, withSale } from './prices.js'

const BAG = 'ceila.bag'
const TRAY = 'ceila.design'
const read = (key) => { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true } catch { return false } }

export const MAX_QTY = 20
// A line: { slug } a piece as it is, { slug, design } that piece with her name on it, { design } a strand of her own; and qty, and pic of a strand.
const clean = (list) => (Array.isArray(list) ? list : []).flatMap((l) => {
  const qty = Math.min(MAX_QTY, Math.max(1, Math.round(+l?.qty) || 1)), p = bySlug[l?.slug], d = decode(l?.design)
  // A strand stays, also when its product is gone or has become another kind of piece: then it is one of her own.
  if (d) return [{ ...(p?.customisable && p.kind === d.base ? { slug: p.slug } : {}), design: encode(d), qty, ...(typeof l.pic === 'string' && l.pic.startsWith('data:image/') ? { pic: l.pic } : {}) }]
  return p ? [{ slug: p.slug, qty }] : []
})
let lines = clean(read(BAG))
const watchers = new Set()
export const onBag = (fn) => { watchers.add(fn); fn(lines) }
const save = () => {
  // Pictures are the first thing to go when the browser is out of room.
  const ok = write(BAG, lines) || write(BAG, lines.map(({ pic, ...l }) => l))
  watchers.forEach((fn) => fn(lines, ok))
  return ok
}
export const keyOf = (l) => [l.slug, l.design].filter(Boolean).join(' ')
/** The price of one piece before a sale, and today. The server has the last word: see checkBag. */
export const wasOfLine = (l) => (l.design ? priceOf(decode(l.design)) : bySlug[l.slug].price)
export const priceOfLine = (l) => todayFor(l.slug, wasOfLine(l))
/** What a strand made from this product costs today: its price with the product's sale. */
export const todayFor = (slug, price) => {
  const sale = bySlug[slug]?.sale
  return sale ? withSale(cents(price), sale.kind === 'price' ? { ...sale, value: cents(sale.value) } : sale) / 100 : price
}
/** Sold out since she put it in: it stays in sight, but is not counted. */
export const soldOut = (l) => heard.get(keyOf(l)) ?? !!bySlug[l.slug]?.soldOut
/** What the shop has said since this page was made (the lines of a Quote) counts from now on: for the count, the total and the order. */
const heard = new Map()
export function hear(quote) {
  for (const l of quote.lines) heard.set(keyOf(l), l.soldOut)
  watchers.forEach((fn) => fn(lines, true))
}
const counted = () => lines.filter((l) => !soldOut(l))
export const bagCount = () => counted().reduce((n, l) => n + l.qty, 0)
export const bagTotal = () => counted().reduce((n, l) => n + l.qty * cents(priceOfLine(l)), 0) / 100
export function addLine(line) {
  const had = lines.find((l) => keyOf(l) === keyOf(line))
  if (had) { had.qty = Math.min(MAX_QTY, had.qty + (line.qty || 1)); if (line.pic) had.pic = line.pic }
  else lines.push({ qty: 1, ...line })
  return save()
}
export function setQty(key, qty) {
  lines = qty < 1 ? lines.filter((l) => keyOf(l) !== key) : lines.map((l) => (keyOf(l) === key ? { ...l, qty: Math.min(MAX_QTY, qty) } : l))
  save()
}
addEventListener('storage', (e) => { if (e.key === BAG) { lines = clean(read(BAG)); watchers.forEach((fn) => fn(lines, true)) } })

export const savedDesign = () => decode(read(TRAY))
export const saveDesign = (d) => write(TRAY, encode(d))

// The shop's answer about the bag. Failures come as an Error with status, code, message (for her to read), fields and quote.
async function ask(path, body, more) {
  let r, answer = null
  try {
    r = await fetch(`/api/shop${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), ...more })
    answer = r.status === 204 ? {} : await r.json()
  } catch { /* no connection, or not an answer of ours */ }
  if (r?.ok && answer) return answer
  throw Object.assign(new Error(answer?.error?.message || 'The shop cannot be reached right now. Try again in a moment.'), { status: r?.status || 0, code: answer?.error?.code || 'offline', fields: answer?.error?.fields || {}, quote: answer?.error?.quote || null })
}
const plain = (list) => list.map(({ slug, design, qty }) => ({ slug, design, qty }))
/** What the whole bag costs right now: a Quote (docs/round-2.md). Pieces that are sold out come back marked. */
export const checkBag = (coupon = '', pickup = false) => ask('/check', { lines: plain(lines), coupon: coupon || undefined, pickup: pickup || undefined })

const TRY = 'ceila.order'
let last = read(TRY)
/** Sends everything that is not sold out: { name, email, phone, country, address or pickup, note, coupon, total } and `website`, the field nobody sees. Gives { number, whatsapp, link }
    and takes what was ordered out of the bag. total is the one she saw; when it is not right any more the Error has code 'changed' and the new quote. */
export async function sendOrder({ name, email, phone, country, address, pickup = false, note = '', coupon = '', total, website = '' }) {
  const sent = counted(), body = { lines: plain(sent), name, email, phone, country: country || undefined, ...(pickup ? { pickup } : { address }), note, coupon: coupon || undefined, total, website }
  // The same order twice (a second tap, an answer that was lost) has the same key; anything changed makes it another one.
  // What is kept is a sum of it, not her address.
  const of = String([...JSON.stringify(body)].reduce((h, c) => (Math.imul(h, 31) + c.codePointAt(0)) | 0, 7))
  if (last?.of !== of || typeof last.key !== 'string') { last = { of, key: [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('') }; write(TRY, last) }
  const answer = await ask('/orders', { ...body, key: last.key })
  last = null
  try { localStorage.removeItem(TRY) } catch { /* nothing was kept then */ }
  const gone = new Set(sent.map(keyOf))
  lines = lines.filter((l) => !gone.has(keyOf(l)))
  save()
  return answer
}
/** The country her phone number is probably from, or null. */
export const countryHere = () => ask('/country', {}).then((a) => a.country)

// The orders she sent from this browser and may still want to follow, the latest first: [{ number, link }]. They go when an order has ended.
const FOLLOW = 'ceila.follow'
export const follows = () => { const l = read(FOLLOW); return Array.isArray(l) ? l.filter((o) => typeof o?.number === 'string' && /^\/order\/[\w-]+$/.test(o.link)).slice(0, 5) : [] }
/** The path only: the page is asked for where this one came from. */
export const follow = ({ number, link }) => { if (link) write(FOLLOW, [{ number, link: new URL(link).pathname }, ...follows().filter((o) => o.number !== number)].slice(0, 5)) }
/** Asks which of them are still on their way. Resolves with true when one has ended. */
export async function checkFollows() {
  const had = follows()
  if (!had.length) return false
  const { open } = await ask('/following', { tokens: had.map((o) => o.link.slice(7)) }), still = had.filter((_, i) => open[i])
  if (still.length < had.length) write(FOLLOW, follows().filter((o) => still.some((x) => x.link === o.link) || !had.some((x) => x.link === o.link)))
  return still.length < had.length
}

/** Counts this page, and nothing about who looked. */
export const seen = () => { ask('/seen', { page: location.pathname, first: !document.referrer.startsWith(`${location.origin}/`) }, { keepalive: true }).catch(() => {}) }
