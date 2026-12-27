// What lies on the shelf: products by the piece, beads and charms per colour, letters per letter and colour. null: not counted.
import { PIECES } from '../src/lib/pieces.js'
import { decode, nameOf, baseOf } from '../src/lib/design.js'
import { keyOf as spriteOf, srcOf } from '../src/necklace/strand.js'
import { now, tx } from './db.js'
import { Problem, gone } from './problem.js'

const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
/** Every part there is: { 'pearl:white': {...}, 'letter:white:A': {...} } */
const PARTS = new Map(PIECES.flatMap((p) => p.colours.flatMap((c) => (p.kind === 'letter' ? LETTERS : [null]).map((letter) => {
  const id = [p.id, c.id, letter].filter(Boolean).join(':')
  return [id, { id, name: p.name, colour: c.id, colourName: c.name, letter, kind: p.kind, picture: srcOf(spriteOf({ id: p.id, colour: c.id, letter: letter || 'a' })) }]
}))))
const LOW = 5
const METALS = { gold: 'Gold-tone', silver: 'Silver-tone' }

/** Everything a strand is made of, in the order it is threaded: [{ ...part, count }] */
export function partsOf(design, times = 1) {
  const count = new Map(), d = decode(design)
  for (const p of d?.pieces || []) { const id = [p.id, p.colour, p.letter].filter(Boolean).join(':'); count.set(id, (count.get(id) || 0) + times) }
  return [...count].map(([id, n]) => ({ ...PARTS.get(id), count: n }))
}
/** For a line of an order: what it is, in words. */
export const strandOf = (design) => { const d = decode(design); return d && { base: baseOf(d.base).name, metal: METALS[d.metal], letters: nameOf(d) } }

const PAGE = 50
export function stock({ db, all, one, run, out, field }) {
  const partRow = (id) => ({ ...PARTS.get(id), stock: null, low: LOW, keptIn: '', ...((r) => r && { stock: r.stock, low: r.low, keptIn: r.kept_in })(one('SELECT * FROM parts WHERE id = ?', id)) })
  const productRow = (p) => ({ id: p.id, name: p.name, photo: p.photos[0] || null, stock: p.stock, low: p.low, keptIn: p.keptIn, soldOut: p.soldOut, out: p.out, hidden: p.hidden })
  const log = ({ productId = null, part = null }, change, after, why, order = null) => run('INSERT INTO stock_log (at, product_id, part, change, after, why, order_number) VALUES (?, ?, ?, ?, ?, ?, ?)', now(), productId, part, change, after, why, order)
  const target = ({ productId, part }) => {
    if (part !== undefined) { if (!PARTS.has(part)) throw gone('piece'); return { part } }
    if (!one('SELECT 1 FROM products WHERE id = ? AND deleted_at IS NULL', productId)) throw gone('product')
    return { productId }
  }
  const stockOf = (at) => (at.part ? one('SELECT stock FROM parts WHERE id = ?', at.part) : one('SELECT stock FROM products WHERE id = ?', at.productId))?.stock ?? null
  const put = (at, n) => (at.part
    ? run('INSERT INTO parts (id, stock) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET stock = excluded.stock', at.part, n)
    : run('UPDATE products SET stock = ? WHERE id = ?', n, at.productId))

  /** change: how many came or went. count: how many there are, null for "no longer counted". The caller holds the transaction. */
  function count(at, { change, count, why = '' }) {
    const had = stockOf(at)
    if (count === undefined && change === undefined) return
    const next = count !== undefined ? count : (had ?? 0) + change
    // Of a bead more can be promised than there is; that is what a shortage is. It can come nearer to zero, but nobody takes away what is not there.
    if (next !== null && next < 0 && !(at.part && count === undefined && change > 0)) throw field('change', had ? `There ${had === 1 ? 'is' : 'are'} only ${Math.max(0, had)} left to take away.` : 'There is nothing left to take away.')
    if (next === had) { if (count !== undefined && count !== null) log(at, 0, next, why); return }
    put(at, next)
    log(at, next === null ? null : next - (had ?? 0), next, why)
  }

  return {
    count,
    stock: () => ({ products: out(all('SELECT * FROM products WHERE deleted_at IS NULL ORDER BY place, id')).map(productRow), parts: [...PARTS.keys()].map(partRow) }),
    changeStock(input) {
      const at = target(input)
      tx(db, () => {
        count(at, input)
        for (const [k, column] of [['low', 'low'], ['keptIn', 'kept_in']]) {
          if (input[k] === undefined) continue
          if (at.part) { run('INSERT OR IGNORE INTO parts (id) VALUES (?)', at.part); run(`UPDATE parts SET ${column} = ? WHERE id = ?`, input[k], at.part) } else run(`UPDATE products SET ${column} = ? WHERE id = ?`, input[k], at.productId)
        }
      })
      return at.part ? partRow(at.part) : productRow(out([one('SELECT * FROM products WHERE id = ?', at.productId)])[0])
    },
    stockHistory({ productId, part, before }) {
      const rows = all(`SELECT * FROM stock_log WHERE ${part ? 'part = ?' : productId ? 'product_id = ?' : '? IS NULL'} AND id < ? ORDER BY id DESC LIMIT ${PAGE + 1}`, part ?? productId ?? null, before ?? Number.MAX_SAFE_INTEGER)
      const name = (r) => (r.part ? PARTS.get(r.part) : one('SELECT name FROM products WHERE id = ?', r.product_id))
      return {
        entries: rows.slice(0, PAGE).map((r) => { const { name: n, colourName = null, letter = null } = name(r) || { name: '' }; return { id: r.id, at: r.at, productId: r.product_id, part: r.part, name: n, colourName, letter, change: r.change, after: r.after, why: r.why, order: r.order_number } }),
        more: rows.length > PAGE,
      }
    },

    /** Everything an order needs leaves the shelf, or a Problem says what is missing. lines: [{ productId, design, qty }] */
    take(number, lines) {
      const products = new Map(), parts = new Map(), add = (m, k, n) => m.set(k, (m.get(k) || 0) + n)
      for (const l of lines) {
        if (l.productId) add(products, l.productId, l.qty)
        if (l.design) for (const p of partsOf(l.design, l.qty)) add(parts, p.id, p.count)
      }
      for (const [productId, n] of products) {
        const had = stockOf({ productId })
        if (had === null) continue
        if (had < n) { const { name } = one('SELECT name FROM products WHERE id = ?', productId); throw new Problem(409, 'no_stock', `Only ${had} left of ${name}, and this order needs ${n}. Put the right number into Stock first.`, { productId, left: had }) }
        put({ productId }, had - n); log({ productId }, -n, had - n, 'order', number)
      }
      for (const [part, n] of parts) { const had = stockOf({ part }); if (had !== null) { put({ part }, had - n); log({ part }, -n, had - n, 'order', number) } }
    },
    /** What the order has taken comes back, no more and no less. */
    giveBack(number) {
      for (const r of all('SELECT product_id AS productId, part, sum(change) AS n FROM stock_log WHERE order_number = ? GROUP BY product_id, part HAVING n < 0', number)) {
        const at = r.part ? { part: r.part } : { productId: r.productId }, had = stockOf(at)
        if (had === null) log(at, -r.n, null, 'cancelled', number) // no longer counted: only the order is squared
        else { put(at, had - r.n); log(at, -r.n, had - r.n, 'cancelled', number) }
      }
    },
    /** The parts of these lines of which more is promised than there is. count: how many are missing, of those this order needs. */
    shortOf(lines) {
      const needs = new Map()
      for (const l of lines) if (l.design) for (const p of partsOf(l.design, l.qty)) needs.set(p.id, { ...p, count: p.count + (needs.get(p.id)?.count || 0) })
      return [...needs.values()].flatMap((p) => { const n = stockOf({ part: p.id }); return n !== null && n < 0 ? [{ ...p, count: Math.min(p.count, -n) }] : [] })
    },
    lowStock: () => ({
      out: one('SELECT count(*) AS n FROM products WHERE deleted_at IS NULL AND hidden = 0 AND (sold_out = 1 OR stock = 0)').n,
      low: one('SELECT (SELECT count(*) FROM products WHERE deleted_at IS NULL AND hidden = 0 AND sold_out = 0 AND stock > 0 AND stock <= low) + (SELECT count(*) FROM parts WHERE stock <= low) AS n').n,
    }),
  }
}
