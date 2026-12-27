// How the shop is doing. Counted per day and page only: nobody can be told apart, and nothing is kept about anybody.
import { decode, isLetter } from '../src/lib/design.js'
import { addDays } from './days.js'
import { partsOf } from './stock.js'

export const VISIT = '*' // the row for "somebody came in", beside the rows per page
const money = (n) => n / 100
const TOP = 8

export function numbers({ all, one, run, out, today }) {
  return {
    /** page: "/", "/shop/", "/make/" or "/product/<slug>/". Anything else is not counted. first: she came from somewhere else. */
    seen(page, first) {
      const slug = /^\/product\/([a-z0-9-]{1,80})\/$/.exec(page)?.[1]
      const product = slug && one('SELECT id FROM products WHERE slug = ? AND deleted_at IS NULL AND hidden = 0', slug)
      if (!product && !['/', '/shop/', '/make/'].includes(page)) return
      const day = today()
      for (const p of [product ? `product/${product.id}` : page, ...(first ? [VISIT] : [])]) run('INSERT INTO views (day, page, n) VALUES (?, ?, 1) ON CONFLICT (day, page) DO UPDATE SET n = n + 1', day, p)
    },
    numbers(days) {
      const last = today(), from = addDays(last, 1 - days), before = addDays(from, -days)
      const counted = "state <> 'cancelled' AND day >= ? AND day <= ?"
      const sum = (a, b) => one(`SELECT count(*) AS n, coalesce(sum(total), 0) AS sum FROM orders WHERE ${counted}`, a, b)
      const came = (a, b) => one('SELECT coalesce(sum(n), 0) AS n FROM views WHERE page = ? AND day >= ? AND day <= ?', VISIT, a, b).n
      const fill = (rows, empty) => { const m = new Map(rows.map((r) => [r.day, r])); return Array.from({ length: days }, (_, n) => { const day = addDays(from, n); return { day, ...empty, ...m.get(day) } }) }
      const now = sum(from, last), was = sum(before, addDays(from, -1))
      const products = new Map(out(all('SELECT * FROM products')).map((p) => [p.id, p])), photo = (id) => products.get(id)?.photos[0] || null
      const lines = all(`SELECT l.product_id AS productId, l.name, l.qty, l.qty * l.price AS sum, l.design, l.order_id FROM order_lines l JOIN orders o ON o.id = l.order_id WHERE ${counted}`, from, last)

      const best = new Map(), sold = new Map()
      for (const l of lines) {
        const key = l.productId ?? l.name, b = best.get(key) || { productId: l.productId, name: products.get(l.productId)?.name ?? l.name, photo: photo(l.productId), qty: 0, sum: 0 }
        best.set(key, { ...b, qty: b.qty + l.qty, sum: b.sum + l.sum })
        if (l.productId) sold.set(l.productId, (sold.get(l.productId) || 0) + l.qty)
      }
      const made = lines.filter((l) => l.design), pieces = new Map()
      for (const l of made) for (const p of partsOf(l.design, l.qty)) if (p.kind !== 'letter') pieces.set(p.id, { id: p.id, name: p.name, colourName: p.colourName, picture: p.picture, count: (pieces.get(p.id)?.count || 0) + p.count })
      const looked = all("SELECT page, sum(n) AS n FROM views WHERE page LIKE 'product/%' AND day >= ? AND day <= ? GROUP BY page ORDER BY n DESC", from, last)
        .map((r) => ({ p: products.get(Number(r.page.slice(8))), views: r.n })).filter((r) => r.p && !r.p.deletedAt).slice(0, TOP)
      return {
        days, from, until: last,
        sales: { now: money(now.sum), before: money(was.sum), byDay: fill(all(`SELECT day, count(*) AS orders, sum(total) / 100.0 AS sum FROM orders WHERE ${counted} GROUP BY day`, from, last), { orders: 0, sum: 0 }) },
        orders: { now: now.n, before: was.n },
        visits: { now: came(from, last), before: came(before, addDays(from, -1)), byDay: fill(all('SELECT day, n AS visits FROM views WHERE page = ? AND day >= ? AND day <= ?', VISIT, from, last), { visits: 0 }) },
        average: now.n ? money(Math.round(now.sum / now.n)) : null,
        best: [...best.values()].sort((a, b) => b.qty - a.qty || b.sum - a.sum).slice(0, TOP).map((b) => ({ ...b, sum: money(b.sum) })),
        custom: {
          orders: new Set(made.map((l) => l.order_id)).size, sum: money(made.reduce((n, l) => n + l.sum, 0)),
          names: made.reduce((n, l) => n + (decode(l.design)?.pieces.some(isLetter) ? l.qty : 0), 0),
          pieces: [...pieces.values()].sort((a, b) => b.count - a.count).slice(0, TOP),
        },
        looked: looked.map(({ p, views }) => ({ productId: p.id, name: p.name, photo: p.photos[0] || null, views, sold: sold.get(p.id) || 0 })),
        coupons: all(`SELECT coupon AS code, count(*) AS used, sum(off) / 100.0 AS off FROM orders WHERE coupon IS NOT NULL AND ${counted} GROUP BY coupon ORDER BY used DESC LIMIT ${TOP}`, from, last),
        stock: this.lowStock(), waiting: one("SELECT count(*) AS n FROM orders WHERE state = 'new'").n,
      }
    },
  }
}
