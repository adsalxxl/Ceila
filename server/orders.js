// Orders: what a bag costs today, an order and its stock in one step, and what becomes of it.
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { baseOf, decode, encode, fromProduct, nameOf, priceOf } from '../src/lib/design.js'
import { setPrices } from '../src/lib/pieces.js'
import { cents, sums } from '../src/lib/prices.js'
import { fold } from '../src/lib/words.js'
import { addDays } from './days.js'
import { now, tx } from './db.js'
import { Problem, gone } from './problem.js'
import { readable } from './phone.js'
import { partsOf, strandOf } from './stock.js'

export const STATES = { new: 'New', making: 'Making', sent: 'Sent', done: 'Done', cancelled: 'Cancelled' }
/** No vowels, nothing that looks or sounds like something else. Drawn by lot, so that a number does not tell how many there are. */
const SIGNS = '34679CDFGHJKMNPQRTWXY', PAGE = 50
const digits = (s) => fold(s).replace(/\D/g, '')
const UNKNOWN = 'This code does not work. Look at the letters once more, or the coupon has ended.'

export function orders({ db, all, one, run, out, today, costs, prices, settings, photoOut, field, take, giveBack, shortOf, runningCoupon, site, mail }) {
  const money = (n, currency = settings().currency) => new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: n % 100 ? 2 : 0, maximumFractionDigits: 2 }).format(n / 100)
  const says = (c) => (c.kind === 'percent' ? `${c.value}% off` : c.kind === 'amount' ? `${money(c.value)} off` : 'Free shipping')

  /** What this bag costs today, in hundredths. useCoupon(code) gives the coupon or throws a text. */
  function reckon(input, code, useCoupon, wantsPickup = false) {
    setPrices(prices())
    const day = today(), left = new Map(), merged = new Map()
    for (const l of input) { const k = `${l.slug ?? ''}|${l.design ?? ''}`; merged.set(k, { ...l, qty: (merged.get(k)?.qty || 0) + l.qty }) }
    const lines = [...merged.values()].map(({ slug = null, design = null, qty }) => {
      const r = slug && one('SELECT * FROM products WHERE slug = ? AND deleted_at IS NULL AND hidden = 0', slug)
      let d = design && decode(design)
      if (r?.customisable && !d) d = fromProduct(r.slug, r.category_id)
      // A strand that does not belong to this product is a strand of its own: no sale, no name of the product.
      const p = r && (!d || (r.customisable && d.base === r.category_id)) ? r : null
      if (!p && !d) return { slug, design: null, productId: null, name: '', asked: qty, qty, was: 0, price: 0, soldOut: true, left: 0, gone: true }
      const was = d ? cents(priceOf(d)) : p.price, price = p ? costs(p, was, day).now : was
      const there = !p ? Infinity : p.sold_out ? 0 : left.get(p.id) ?? p.stock ?? Infinity, sold = Math.min(qty, there)
      if (p) left.set(p.id, there - sold)
      return {
        slug: p?.slug ?? null, design: d ? encode(d) : null, productId: p?.id ?? null, name: p?.name ?? baseOf(d.base).name, asked: qty, qty: sold || qty, was, price,
        soldOut: !sold, left: there <= 3 || there < qty ? there : null, letters: d ? nameOf(d) : '',
      }
    })
    const counted = lines.filter((l) => !l.soldOut), { shipping, pickup: way } = settings(), pickup = wantsPickup && way.on, price = pickup ? way.price : shipping.price, ship = price === null ? null : cents(price)
    let coupon = null, couponError = null
    if (code) {
      try {
        coupon = useCoupon(code)
        const { goods } = sums(counted)
        if (coupon.least !== null && goods < coupon.least) { const { least } = coupon; coupon = null; throw `This coupon works from ${money(least)}.` }
      } catch (e) { if (typeof e !== 'string') throw e; couponError = e }
    }
    return { lines, counted, coupon, couponError, pickup: pickup ? `${way.from}-${way.until}` : '', ...sums(counted, { coupon, shipping: ship }) }
  }
  const quoteOut = (q) => ({
    lines: q.lines.map((l) => ({ slug: l.slug, design: l.design, name: l.name, qty: l.qty, was: l.was / 100, price: l.price / 100, sum: l.soldOut ? 0 : (l.price * l.qty) / 100, soldOut: l.soldOut, left: l.left, ...(l.gone ? { gone: true } : {}) })),
    goods: q.goods / 100, coupon: q.coupon && { code: q.coupon.code, says: says(q.coupon), off: q.off / 100 }, couponError: q.couponError,
    shipping: q.shipping === null ? null : q.shipping / 100, pickup: !!q.pickup, total: q.total / 100,
  })
  const anyCoupon = (code) => runningCoupon(code) || (() => { throw UNKNOWN })()

  function freeNumber() {
    for (let n = 0; ; n++) {
      const number = `CE-${Array.from({ length: n < 20 ? 4 : 6 }, () => SIGNS[randomInt(SIGNS.length)]).join('')}`
      if (!one('SELECT 1 FROM orders WHERE number = ?', number)) return number
    }
  }
  /** 192 random bits. The first eight signs find the row, the rest is compared in constant time. */
  const newTrack = () => randomBytes(24).toString('base64url')
  // The program of `main` knows neither email nor link: orders it took get their link here, and where it removed a customer's details
  // the rest of them goes now.
  tx(db, () => {
    run("UPDATE orders SET email = '', track = NULL WHERE source = 'store' AND name = '' AND phone = '' AND address = '' AND (email <> '' OR track IS NOT NULL)")
    for (const { id } of all("SELECT id FROM orders WHERE source = 'store' AND track IS NULL AND name <> ''")) run('UPDATE orders SET track = ? WHERE id = ?', newTrack(), id)
  })
  const event = (what) => ({ at: now(), what })
  function insert(o, lines) {
    const number = freeNumber()
    const columns = { number, key: o.key ?? null, source: o.source, state: o.state, paid: +!!o.paid, held: +!!o.held, at: o.at, day: o.day, name: o.name, email: o.email || '', phone: o.phone, track: o.source === 'store' ? newTrack() : null, pickup: o.pickup || '', address: o.address, note: o.note, own_note: o.ownNote || '', goods: o.goods, coupon: o.coupon?.code ?? null, coupon_id: o.coupon?.id ?? null, off: o.off || 0, shipping: o.shipping ?? null, total: o.total, history: JSON.stringify(o.history) }
    const id = run(`INSERT INTO orders (${Object.keys(columns)}) VALUES (${Object.keys(columns).map(() => '?')})`, ...Object.values(columns)).lastInsertRowid
    lines.forEach((l, place) => run('INSERT INTO order_lines (order_id, place, product_id, name, qty, was, price, photo_id, design, letters) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', id, place, l.productId, l.name, l.qty, l.was, l.price,
      l.productId ? one('SELECT id FROM photos WHERE product_id = ? ORDER BY place LIMIT 1', l.productId)?.id ?? null : null, l.design, l.letters || ''))
    if (o.held) take(number, lines)
    return number
  }

  const row = (number) => one('SELECT * FROM orders WHERE number = ?', String(number).toUpperCase()) || (() => { throw gone('order') })()
  const linesOf = (id) => all('SELECT product_id AS productId, name, qty, was, price, photo_id, design, letters FROM order_lines WHERE order_id = ? ORDER BY place', id)
  const photoOf = (l) => { const r = l.photo_id && one('SELECT * FROM photos WHERE id = ?', l.photo_id); return r ? photoOut(r) : null }
  // Beads are short for the orders that still have to be made.
  const shortFor = (r, lines) => (r.held && (r.state === 'new' || r.state === 'making') ? shortOf(lines) : [])
  function order(number) {
    const r = row(number), lines = linesOf(r.id)
    return {
      number: r.number, source: r.source, state: r.state, paid: !!r.paid, held: !!r.held, at: r.at, day: r.day,
      name: r.name, email: r.email, phone: r.phone, phoneText: readable(r.phone), pickup: pickupOf(r), address: r.address, note: r.note, ownNote: r.own_note,
      lines: lines.map((l) => ({
        productId: l.productId, name: l.name, qty: l.qty, was: l.was / 100, price: l.price / 100, sum: (l.price * l.qty) / 100, photo: photoOf(l), design: l.design,
        ...(l.design ? strandOf(l.design) : { base: null, metal: null, letters: '' }), parts: l.design ? partsOf(l.design) : [],
      })),
      goods: r.goods / 100, coupon: r.coupon, off: r.off / 100, shipping: r.shipping === null ? null : r.shipping / 100, total: r.total / 100,
      link: ['new', 'making', 'sent'].includes(r.state) ? linkTo(r) : null, mail: mail && r.source === 'store' ? mail.of(r) : null, short: shortFor(r, lines), history: JSON.parse(r.history),
    }
  }
  /** { from, until } of an order that is fetched, as the hours were when it was sent; otherwise null. */
  const pickupOf = (r) => { const [from, until] = r.pickup.split('-'); return until ? { from, until } : null }
  const short = (r) => {
    const lines = linesOf(r.id)
    return {
      number: r.number, source: r.source, state: r.state, paid: !!r.paid, at: r.at, day: r.day, name: r.name, pickup: !!r.pickup, pieces: lines.reduce((n, l) => n + l.qty, 0), total: r.total / 100,
      custom: lines.some((l) => l.design), short: shortFor(r, lines).length > 0, lines: lines.slice(0, 3).map((l) => ({ name: l.name, qty: l.qty, photo: photoOf(l), design: l.design })),
    }
  }
  const matches = (q) => {
    const words = fold(q).split(/\s+/).filter(Boolean), number = fold(q).replace(/[^a-z0-9]/g, ''), phone = digits(q).replace(/^0+/, '')
    return (r) => {
      const text = fold(`${r.name} ${r.email} ${linesOf(r.id).map((l) => `${l.name} ${l.letters}`).join(' ')}`)
      return words.every((w) => text.includes(w)) || (number.length > 2 && r.number.toLowerCase().replace('-', '').includes(number)) || (phone.length > 2 && !/\p{L}/u.test(q) && digits(r.phone).includes(phone))
    }
  }
  const link = (number) => { const to = digits(settings().contact.whatsapp); return to ? `https://wa.me/${to}?text=${encodeURIComponent(`Hello, I have just sent the order ${number}.`)}` : null }

  const linkTo = (r) => (r.track ? `${site}/order/${r.track}` : null)
  const placed = (r) => ({ number: r.number, whatsapp: link(r.number), link: linkTo(r) })
  /** The order behind a link, or null. Which of them it might be is looked up by eight signs, the rest is compared without telling how much of it was right. */
  function byTrack(token) {
    if (typeof token !== 'string' || !/^[\w-]{32}$/.test(token)) return null
    const given = Buffer.from(token)
    return all("SELECT * FROM orders WHERE substr(track, 1, 8) = ? AND name <> ''", token.slice(0, 8)).find((r) => r.track.length === token.length && timingSafeEqual(Buffer.from(r.track), given)) ?? null
  }

  return {
    quote: (lines, code, useCoupon = anyCoupon, pickup = false) => quoteOut(reckon(lines, code, useCoupon, pickup)),
    /** The answer to an order that is there already: a second tap, or an answer that was lost on the way. */
    answered: (key) => { const r = one("SELECT * FROM orders WHERE key = ? AND source = 'store'", key); return r ? placed(r) : null },
    storeOrders: (day) => one("SELECT count(*) AS n FROM orders WHERE source = 'store' AND day = ?", day).n,
    openOf: (numbers) => numbers.filter((n) => one("SELECT 1 FROM orders WHERE number = ? AND held = 1 AND state IN ('new', 'making')", n)).length,
    /** From a shopper. hold: whether it takes its pieces off the shelf at once. */
    placeOrder({ lines, coupon: code, total, pickup = false, ...who }, { hold = true, useCoupon = anyCoupon } = {}) {
      return tx(db, () => {
        const q = reckon(lines, code, useCoupon, pickup)
        if (q.couponError || !!q.pickup !== pickup || q.total !== total || q.lines.some((l) => l.soldOut || l.qty < l.asked)) throw new Problem(409, 'changed', 'Something in your bag has changed since you filled it. Look it over once more, then send your order.', { quote: quoteOut(q) })
        const history = [event('Order came in'), ...(hold ? [] : [event('Many orders from one place today: its pieces are still on the shelf until you start on it')])]
        const number = insert({ ...who, ...q, source: 'store', state: 'new', held: hold, at: now(), day: today(), history }, q.counted)
        const r = row(number)
        mail?.put(r.id)
        return placed(r)
      })
    },
    /** A sale made elsewhere, written down by the owner. Prices as she says, otherwise today's. */
    writeOrder({ lines: input, day = today(), key, ...o }) {
      const had = key && one('SELECT number FROM orders WHERE key = ?', key)
      if (had) return { fresh: false, order: order(had.number) }
      setPrices(prices())
      const wrong = {}
      const lines = input.map(({ productId = null, design = null, text = '', qty, price }, n) => {
        const r = productId === null ? null : one('SELECT * FROM products WHERE id = ? AND deleted_at IS NULL', productId), d = design && decode(design)
        if (productId !== null && !r) wrong[`lines.${n}.productId`] = 'This product is not there any more.'
        if (r && d && d.base !== r.category_id) wrong[`lines.${n}.design`] = 'This strand does not belong to this product.'
        if (!r && !d && price === undefined) wrong[`lines.${n}.price`] = 'Write what it cost.'
        const was = d ? cents(priceOf(d)) : r ? cents(out([r])[0].price) : price ?? 0
        const now = r ? costs(r, was, today()).now : was
        return { productId: r?.id ?? null, name: text || r?.name || (d ? baseOf(d.base).name : ''), qty, was: price === undefined ? was : Math.max(was, price), price: price ?? now, design: d ? encode(d) : null, letters: d ? nameOf(d) : '' }
      })
      const fields = Object.entries(wrong)
      if (fields.length) throw new Problem(400, 'invalid', fields[0][1], { fields: wrong })
      const at = day === today() ? now() : `${day}T12:00:00.000Z`
      const number = tx(db, () => insert({ ...o, ...sums(lines), key, source: 'owner', held: o.state !== 'cancelled', at, day, history: [event('Written down by you')] }, lines))
      return { fresh: true, order: order(number) }
    },

    linkTo,
    mailAgain: (number) => mail.again(row(number)),
    /** What the page behind the link shows: never who she is or where she lives. Of an order that has ended only that it has. */
    followed(token) {
      const r = byTrack(token)
      if (!r) return null
      if (r.state === 'done' || r.state === 'cancelled') return { state: r.state, number: r.number }
      return {
        state: r.state, number: r.number, day: r.day, pickup: r.pickup ? { ...pickupOf(r), where: settings().pickup.where || settings().contact.address } : null, goods: r.goods / 100, coupon: r.coupon, off: r.off / 100, shipping: r.shipping === null ? null : r.shipping / 100, total: r.total / 100,
        lines: linesOf(r.id).map((l) => ({ name: l.name, qty: l.qty, was: l.was / 100, price: l.price / 100, sum: (l.price * l.qty) / 100, photo: photoOf(l), design: l.design, letters: l.letters })),
      }
    },

    orders({ state, find, before }) {
      const from = before === undefined ? null : row(before)
      const list = all(`SELECT * FROM orders WHERE (? IS NULL OR state = ?) ${from ? 'AND (at, id) < (?, ?)' : ''} ORDER BY at DESC, id DESC ${find ? '' : `LIMIT ${PAGE + 1}`}`, state ?? null, state ?? null, ...(from ? [from.at, from.id] : []))
      const found = []
      const fits = find ? matches(find) : () => true
      for (const r of list) { if (fits(r)) found.push(r); if (found.length > PAGE) break }
      const count = Object.fromEntries(all('SELECT state, count(*) AS n FROM orders GROUP BY state').map((r) => [r.state, r.n]))
      return { orders: found.slice(0, PAGE).map(short), counts: { new: count.new || 0, making: count.making || 0, sent: count.sent || 0 }, more: found.length > PAGE }
    },
    order,
    editOrder(number, input) {
      tx(db, () => {
        const r = row(number), history = JSON.parse(r.history)
        let { held } = r
        if (input.state !== undefined && input.state !== r.state) {
          if (input.state === 'cancelled') { if (held) giveBack(r.number); held = 0 } else if (!held) { take(r.number, linesOf(r.id)); held = 1 }
          const says = r.pickup && input.state === 'sent' ? 'Ready for pickup' : STATES[input.state]
          history.push(event(r.state === 'cancelled' ? `Taken up again: ${says}` : says))
        }
        if (input.paid !== undefined && +input.paid !== r.paid) history.push(event(input.paid ? 'Paid' : 'Not paid'))
        run('UPDATE orders SET state = ?, held = ?, paid = ?, note = ?, own_note = ?, history = ? WHERE id = ?', input.state ?? r.state, held, +(input.paid ?? r.paid), input.note ?? r.note, input.ownNote ?? r.own_note, JSON.stringify(history.slice(-100)), r.id)
      })
      return order(number)
    },
    /** Who she was goes, what was sold stays. The owner's own note goes too: it may say her name. */
    forgetCustomer(number) {
      const r = row(number)
      run("UPDATE orders SET name = '', email = '', phone = '', track = NULL, address = '', note = '', own_note = '', history = ? WHERE id = ?", JSON.stringify([...JSON.parse(r.history), event('Customer’s details removed')]), r.id)
    },
    /** Nightly: details two years after the order, views when no comparison needs them any more. */
    forgetOld() {
      const [y, ...rest] = today().split('-')
      run("UPDATE orders SET name = '', email = '', phone = '', track = NULL, address = '', note = '', own_note = '' WHERE day < ? AND (name <> '' OR email <> '' OR track IS NOT NULL OR phone <> '' OR address <> '' OR note <> '' OR own_note <> '')", [y - 2, ...rest].join('-'))
      run('DELETE FROM views WHERE day < ?', addDays(today(), -800))
    },
    /** For the store's page of a piece: how few are left, from three down. */
    fewLeft: (stock) => (stock !== null && stock > 0 && stock <= 3 ? stock : null),
  }
}
