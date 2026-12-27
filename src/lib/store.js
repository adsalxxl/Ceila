// The bag and the design on the tray. Both live in localStorage on this device and nowhere else.
import { bySlug } from './catalogue.js'
import { decode, encode, priceOf } from './design.js'

const BAG = 'ceila.bag'
const TRAY = 'ceila.design'
const read = (key) => { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true } catch { return false } }

export const MAX_QTY = 20
const clean = (list) => (Array.isArray(list) ? list : []).flatMap((l) => {
  const qty = Math.min(MAX_QTY, Math.max(1, Math.round(+l?.qty) || 1))
  if (bySlug[l?.slug]) return [{ slug: l.slug, qty }]
  const d = decode(l?.design)
  return d ? [{ design: encode(d), qty, ...(typeof l.pic === 'string' && l.pic.startsWith('data:image/') ? { pic: l.pic } : {}) }] : []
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
export const keyOf = (l) => l.slug || l.design
export const priceOfLine = (l) => (l.slug ? bySlug[l.slug].price : priceOf(decode(l.design)))
/** Sold out since she put it in: it stays in sight, but is not counted. */
export const soldOut = (l) => !!bySlug[l.slug]?.soldOut
const counted = () => lines.filter((l) => !soldOut(l))
export const bagCount = () => counted().reduce((n, l) => n + l.qty, 0)
export const bagTotal = () => counted().reduce((n, l) => n + l.qty * priceOfLine(l), 0)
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
