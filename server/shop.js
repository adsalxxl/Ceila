// Everything the shop consists of, read from and written to the database. Speaks the words of the contract (docs/backend.md, docs/round-2.md).
// Stock, orders, coupons and news, and the numbers have files of their own; shop() puts them together.
import { daysAgo, now, tx } from './db.js'
import { Problem, gone } from './problem.js'
import { drop, duplicate } from './photos.js'
import { BASES, PIECES, setPrices } from '../src/lib/pieces.js'
import { fromProduct, priceOf } from '../src/lib/design.js'
import { cents, saleRuns, withSale } from '../src/lib/prices.js'
import { NO_LINK, PARTS } from './check.js'
import { dayIn } from './days.js'
import { numbers } from './numbers.js'
import { orders } from './orders.js'
import { promo } from './promo.js'
import { stock } from './stock.js'

/** Equal names: any case, however the letters were put together, whatever invisible signs are in between. */
export const keyOf = (name) => name.normalize('NFKC').replace(/[\u200b-\u200f\u00ad\ufeff]/g, '').toLowerCase()
const slugOf = (name) => name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').slice(0, 60).replace(/^-+|-+$/g, '')
const COLUMNS = { name: 'name', categoryId: 'category_id', price: 'price', brief: 'brief', text: 'text', made: 'made', fits: 'fits', handmade: 'handmade', customisable: 'customisable', soldOut: 'sold_out', hidden: 'hidden', onHome: 'on_home', keptIn: 'kept_in', low: 'low' }
const strand = (categoryId) => BASES.some((b) => b.id === categoryId)
const SETTINGS = {
  contact: { email: '', phone: '', whatsapp: '', address: '', hours: '' },
  social: Object.fromEntries(['instagram', 'facebook', 'tiktok', 'snapchat', 'pinterest', 'youtube', 'x', 'telegram'].map((n) => [n, NO_LINK])),
  shipping: { price: null, note: '' },
  orders: { open: false, says: '' },
  // Shoppers fetch their order themselves, within these hours. The price is 0 unless the owner asks for one.
  pickup: { on: false, price: 0, from: '14:00', until: '17:00', where: '' },
}
const ZONE = 'Asia/Damascus'
export const SITE = 'https://ceila.saltimedia.com'
/** The tag that looks after itself: on every visible product while its sale runs. */
export const ON_SALE = { id: 'on-sale', name: 'On sale' }
const reserved = (name) => keyOf(name).replace(/[^\p{L}\p{N}]/gu, '') === 'onsale'
export const HOME = { featured: 12, ready: 6 }

/** site: where the shop lives, for links that leave it. */
export function shop(db, dir, { site = SITE, mail } = {}) {
  const all = (sql, ...v) => db.prepare(sql).all(...v)
  const one = (sql, ...v) => db.prepare(sql).get(...v)
  const run = (sql, ...v) => db.prepare(sql).run(...v)

  const prices = () => Object.fromEntries(all('SELECT id, price FROM prices').map((r) => [r.id, r.price / 100]))
  /** What the strand costs it starts with, in hundredths. */
  const strandPrice = (slug, categoryId) => { setPrices(prices()); return Math.round(priceOf(fromProduct(slug, categoryId)) * 100) }

  const setting = (key) => { const r = one('SELECT value FROM settings WHERE key = ?', key); return r && JSON.parse(r.value) }
  const today = () => dayIn(setting('timeZone') || ZONE)
  /** What a product costs, in hundredths: before its sale, and today. Set the prices of the beads first (strandPrice does). */
  const saleOf = (r) => (r.sale_kind ? { kind: r.sale_kind, value: r.sale_value, until: r.sale_until } : null)
  const costs = (r, was, day) => { const sale = saleOf(r), on = saleRuns(sale, was, day); return { onSale: on, now: on ? withSale(was, sale) : was } }

  const photoOut = (r) => ({ id: r.id, url: `/photos/${r.id}.webp`, small: `/photos/${r.id}-600.webp`, width: r.width, height: r.height, x: r.x, y: r.y })
  function out(rows) {
    const group = (list, value) => { const m = new Map(); for (const r of list) m.set(r.product_id, [...(m.get(r.product_id) || []), value(r)]); return m }
    const tags = group(all('SELECT product_id, tag_id FROM product_tags JOIN tags ON tags.id = tag_id ORDER BY key'), (r) => r.tag_id)
    const photos = group(all('SELECT * FROM photos WHERE product_id IS NOT NULL ORDER BY place'), photoOut)
    const day = today()
    return rows.map((r) => {
      const price = r.customisable ? strandPrice(r.slug, r.category_id) : r.price, { onSale, now } = costs(r, price, day), sale = saleOf(r)
      return {
        id: r.id, slug: r.slug, url: `/product/${r.slug}/`, name: r.name, categoryId: r.category_id,
        price: price / 100, now: now / 100, onSale, sale: sale && { ...sale, value: sale.kind === 'price' ? sale.value / 100 : sale.value },
        stock: r.stock, out: !!r.sold_out || r.stock === 0, keptIn: r.kept_in, low: r.low, featured: r.featured !== null,
        brief: r.brief, text: r.text, made: r.made, fits: r.fits,
        handmade: !!r.handmade, customisable: !!r.customisable, soldOut: !!r.sold_out, hidden: !!r.hidden, onHome: !!r.on_home,
        tagIds: [...(onSale && !r.hidden && !r.deleted_at ? [ON_SALE.id] : []), ...(tags.get(r.id) || [])], photos: photos.get(r.id) || [], createdAt: r.created_at, updatedAt: r.updated_at, deletedAt: r.deleted_at,
      }
    })
  }
  const row = (id) => one('SELECT * FROM products WHERE id = ?', /^\d{1,15}$/.test(id) ? Number(id) : -1) || (() => { throw gone('product') })()
  const living = (id) => { const r = row(id); if (r.deleted_at) throw gone('product'); return r }
  const product = (id) => out([row(id)])[0]

  function freeSlug(name, id) {
    const plain = slugOf(name), base = /[a-z]/.test(plain) ? plain : `piece-${id}`
    let slug = base
    for (let n = 2; one('SELECT 1 FROM products WHERE slug = ? AND id <> ?', slug, id); n++) slug = `${base}-${n}`
    return slug
  }
  const field = (name, says) => new Problem(400, 'invalid', says, { fields: { [name]: says } })
  /** A sale has to fit its product. given: undefined when only the price was changed. */
  function fitSale(id, given) {
    const r = one('SELECT * FROM products WHERE id = ?', id), sale = saleOf(r)
    if (sale?.kind !== 'price') return
    if (r.customisable) throw field('sale', 'The price of this piece follows its beads, so its sale has to be a percentage.')
    // An old sale that is over may stand above a new price; one that counts may not.
    if (sale.value >= r.price && (given || !sale.until || sale.until >= today())) throw field(given ? 'sale' : 'price', given ? 'The sale price has to be lower than the price.' : 'The price has to be higher than the sale price. Change the sale first.')
  }
  /** Columns, tags and photos of one product; the caller has checked the values and holds the transaction. */
  function write(id, input) {
    const before = one('SELECT * FROM products WHERE id = ?', id)
    const set = Object.entries(COLUMNS).filter(([k]) => input[k] !== undefined).map(([k, c]) => [c, typeof input[k] === 'boolean' ? +input[k] : input[k]])
    run(`UPDATE products SET ${[...set.map(([c]) => `${c} = ?`), 'updated_at = ?']} WHERE id = ?`, ...set.map(([, v]) => v), now(), id)
    // The address of a copy says "copy of" only until it gets a name of its own, as long as nobody has seen it.
    if (input.name && input.name !== before.name && before.hidden && before.slug.startsWith('copy-of-')) run('UPDATE products SET slug = ? WHERE id = ?', freeSlug(input.name, id), id)
    const r = one('SELECT * FROM products WHERE id = ?', id)
    if (r.customisable) {
      if (!strand(r.category_id)) {
        const says = `Only ${all('SELECT name FROM categories WHERE locked = 1 ORDER BY place').map((c) => c.name).join(', ')} can carry a name.`
        throw new Problem(400, 'invalid', says, { fields: { [input.customisable === undefined ? 'categoryId' : 'customisable']: says } })
      }
      run('UPDATE products SET price = ? WHERE id = ?', strandPrice(r.slug, r.category_id), id)
    }
    if (input.sale !== undefined) run('UPDATE products SET sale_kind = ?, sale_value = ?, sale_until = ? WHERE id = ?', input.sale?.kind ?? null, input.sale?.value ?? null, input.sale?.until ?? null, id)
    if (input.sale !== undefined || input.price !== undefined || input.customisable !== undefined) fitSale(id, input.sale)
    if (input.featured !== undefined && input.featured !== (before.featured !== null)) {
      if (input.featured && one('SELECT count(*) AS n FROM products WHERE featured IS NOT NULL AND deleted_at IS NULL').n >= HOME.featured) throw field('featured', `There is room for ${HOME.featured} featured pieces. Take one off first.`)
      run('UPDATE products SET featured = CASE WHEN ? THEN (SELECT coalesce(max(featured), -1) + 1 FROM products) END WHERE id = ?', +input.featured, id)
    }
    if (input.onHome === false) run('UPDATE products SET home_place = NULL WHERE id = ?', id)
    if (input.tagIds) {
      run('DELETE FROM product_tags WHERE product_id = ?', id)
      for (const t of input.tagIds) run('INSERT INTO product_tags (product_id, tag_id) VALUES (?, ?)', id, t)
    }
    if (input.photos) {
      run('UPDATE photos SET product_id = NULL, loose_since = ? WHERE product_id = ?', now(), id)
      input.photos.forEach((p, place) => {
        const { changes } = run('UPDATE photos SET product_id = ?, place = ?, x = ?, y = ?, loose_since = NULL WHERE id = ? AND product_id IS NULL AND loose_since IS NOT NULL', id, place, p.x, p.y, p.id)
        if (!changes) { const says = 'One of the photos is not there any more. Add it again.'; throw new Problem(400, 'invalid', says, { fields: { photos: says } }) }
      })
    }
  }
  function insert(input) {
    const place = (one('SELECT min(place) AS p FROM products').p ?? 1) - 1
    const id = Number(run('INSERT INTO products (slug, name, category_id, price, place, created_at, updated_at) VALUES (?, ?, ?, 0, ?, ?, ?)', `new-${Date.now()}-${Math.random()}`, input.name, input.categoryId, place, now(), now()).lastInsertRowid)
    run('UPDATE products SET slug = ? WHERE id = ?', freeSlug(input.name, id), id)
    write(id, input)
    if (input.stock !== undefined && input.stock !== null) trade.count({ productId: id }, { count: input.stock, why: 'counted' })
    return id
  }
  const same = (ids, have) => ids.length === have.length && have.every((id) => ids.includes(id))
  const reorder = (table, ids, have) => {
    if (!same(ids, have)) throw new Problem(409, 'changed', 'The list has changed in the meantime. Reload the page and move it again.')
    tx(db, () => ids.forEach((id, place) => run(`UPDATE ${table} SET place = ? WHERE id = ?`, place, id)))
  }
  const taken = (what) => new Problem(409, 'exists', `There is already a ${what} with this name.`, { fields: { name: `There is already a ${what} with this name.` } })

  const categories = () => all('SELECT id, name, locked, (SELECT count(*) FROM products WHERE category_id = categories.id AND deleted_at IS NULL) AS count FROM categories ORDER BY place, name').map((c) => ({ ...c, locked: !!c.locked, ...(c.locked ? { strandPrice: strandPrice('', c.id) / 100 } : {}) }))
  const category = (id) => categories().find((c) => c.id === id) || (() => { throw gone('category') })()
  const ownTags = () => all('SELECT id, name, (SELECT count(*) FROM product_tags JOIN products p ON p.id = product_id WHERE tag_id = tags.id AND deleted_at IS NULL) AS count FROM tags').sort((a, b) => a.name.localeCompare(b.name))
  const tags = () => {
    const count = out(all('SELECT * FROM products WHERE sale_kind IS NOT NULL AND deleted_at IS NULL AND hidden = 0')).filter((p) => p.onSale).length
    return [...(count ? [{ ...ON_SALE, count, auto: true }] : []), ...ownTags()]
  }
  const looksAfterItself = (name) => new Problem(409, 'reserved', '"On sale" looks after itself: every piece with a sale has it, for as long as the sale runs.', name ? { fields: { name: 'This name is taken by the tag that looks after itself.' } } : {})
  const tag = (id) => { if (id === ON_SALE.id) throw looksAfterItself(); return ownTags().find((t) => String(t.id) === String(id)) || (() => { throw gone('tag') })() }

  const settings = () => ({ ...Object.fromEntries(Object.entries(SETTINGS).map(([k, d]) => [k, { ...d, ...setting(k) }])), currency: setting('currency') || 'USD', timeZone: setting('timeZone') || ZONE })

  const HOMES = {
    featured: 'SELECT id FROM products WHERE featured IS NOT NULL AND deleted_at IS NULL ORDER BY featured, id',
    ready: 'SELECT id FROM products WHERE on_home = 1 AND deleted_at IS NULL ORDER BY home_place IS NULL, home_place, place, id',
  }
  const home = () => ({
    ...Object.fromEntries(Object.entries(HOMES).map(([k, sql]) => [k, all(sql).map((r) => r.id)])),
    parts: setting('homeParts') || PARTS.map((id) => ({ id, on: true })),
  })
  const keep = (key, value) => run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, JSON.stringify(value))

  const kit = { db, all, one, run, out, today, costs, prices, settings, photoOut, field, site, mail }
  const trade = { ...stock(kit) }
  Object.assign(trade, promo(kit), numbers(kit))
  Object.assign(trade, orders({ ...kit, ...trade }))

  return {
    ...trade, today, home,
    /** What the home page shows and in which order. Whatever is not named is taken off. */
    setHome(input) {
      const known = new Set(all('SELECT id FROM products WHERE deleted_at IS NULL').map((p) => p.id))
      for (const k of Object.keys(HOMES)) if (input[k]?.some((id) => !known.has(id))) throw field(k, 'One of these pieces was deleted. Reload the page and choose again.')
      tx(db, () => {
        if (input.featured) { run('UPDATE products SET featured = NULL'); input.featured.forEach((id, n) => run('UPDATE products SET featured = ? WHERE id = ?', n, id)) }
        if (input.parts) keep('homeParts', input.parts)
        if (input.ready) { run('UPDATE products SET on_home = 0, home_place = NULL'); input.ready.forEach((id, n) => run('UPDATE products SET on_home = 1, home_place = ? WHERE id = ?', n, id)) }
      })
      return home()
    },
    /** Another number once another process has written to the same file; what we write ourselves does not change it. */
    changedOutside: () => one('PRAGMA data_version').data_version,
    known: () => ({ categories: new Set(all('SELECT id FROM categories').map((c) => c.id)), tags: new Set(all('SELECT id FROM tags').map((t) => t.id)) }),

    products: () => ({ products: out(all('SELECT * FROM products WHERE deleted_at IS NULL ORDER BY place, id')), deleted: out(all('SELECT * FROM products WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC')) }),
    visible: () => out(all('SELECT * FROM products WHERE deleted_at IS NULL AND hidden = 0 ORDER BY place, id')),
    product,
    addProduct: (input) => product(tx(db, () => insert(input))),
    editProduct(id, input) { const r = living(id); tx(db, () => write(r.id, input)); return product(id) },
    async copyProduct(id) {
      living(id)
      const from = product(id), photos = []
      for (const p of from.photos) photos.push({ ...p, id: await duplicate(dir, p.id) })
      return product(tx(db, () => {
        for (const p of photos) run('INSERT INTO photos (id, width, height, loose_since) VALUES (?, ?, ?, ?)', p.id, p.width, p.height, now())
        return insert({ ...from, name: [...`Copy of ${from.name}`].slice(0, 80).join('').trim(), price: cents(from.price), tagIds: from.tagIds.filter((t) => t !== ON_SALE.id), sale: null, stock: null, hidden: true, onHome: false, featured: false, photos })
      }))
    },
    deleteProduct: (id) => { run('UPDATE products SET deleted_at = ? WHERE id = ?', now(), living(id).id) },
    restoreProduct(id) { run('UPDATE products SET deleted_at = NULL, hidden = 1, updated_at = ? WHERE id = ? AND deleted_at IS NOT NULL', now(), row(id).id); return product(id) },
    orderProducts: (ids) => reorder('products', ids, all('SELECT id FROM products WHERE deleted_at IS NULL').map((p) => p.id)),

    addPhoto(p) { run('INSERT INTO photos (id, width, height, loose_since) VALUES (?, ?, ?, ?)', p.id, p.width, p.height, now()); return photoOut(one('SELECT * FROM photos WHERE id = ?', p.id)) },

    categories,
    addCategory(name) {
      if (one('SELECT 1 FROM categories WHERE key = ?', keyOf(name))) throw taken('category')
      const base = slugOf(name) || 'category'
      let id = base
      for (let n = 2; one('SELECT 1 FROM categories WHERE id = ?', id); n++) id = `${base}-${n}`
      run('INSERT INTO categories (id, name, key, place) VALUES (?, ?, ?, (SELECT coalesce(max(place), 0) + 1 FROM categories))', id, name, keyOf(name))
      return category(id)
    },
    renameCategory(id, name) {
      category(id)
      if (one('SELECT 1 FROM categories WHERE key = ? AND id <> ?', keyOf(name), id)) throw taken('category')
      run('UPDATE categories SET name = ?, key = ? WHERE id = ?', name, keyOf(name), id)
      return category(id)
    },
    deleteCategory(id) {
      const { locked, count, name } = category(id)
      if (locked) throw new Problem(409, 'locked', `${name} belongs to "Make yours" and stays. You can give it another name.`)
      // Products under "Deleted" can still come back, so they count too.
      const kept = one('SELECT count(*) AS n FROM products WHERE category_id = ?', id).n
      if (kept) throw new Problem(409, 'category_in_use', count ? `${name} still has ${count === 1 ? '1 product' : `${count} products`}. Move them to another category first.` : `${name} still has ${kept === 1 ? 'a product' : `${kept} products`} under Deleted. It can go once they are gone for good.`, { count: kept })
      run('DELETE FROM categories WHERE id = ?', id)
    },
    orderCategories: (ids) => reorder('categories', ids, all('SELECT id FROM categories').map((c) => c.id)),

    tags,
    addTag(name) {
      if (reserved(name)) throw looksAfterItself(true)
      const had = one('SELECT id FROM tags WHERE key = ?', keyOf(name))
      return { fresh: !had, tag: tag(had ? had.id : run('INSERT INTO tags (name, key) VALUES (?, ?)', name, keyOf(name)).lastInsertRowid) }
    },
    renameTag(id, name) {
      const { id: at } = tag(id)
      if (reserved(name)) throw looksAfterItself(true)
      if (one('SELECT 1 FROM tags WHERE key = ? AND id <> ?', keyOf(name), at)) throw taken('tag')
      run('UPDATE tags SET name = ?, key = ? WHERE id = ?', name, keyOf(name), at)
      return tag(id)
    },
    deleteTag: (id) => { run('DELETE FROM tags WHERE id = ?', tag(id).id) },

    settings,
    editSettings(input) {
      const had = settings()
      tx(db, () => {
        for (const [key, v] of Object.entries(input)) {
          const value = typeof v === 'string' ? v : { ...had[key], ...v, ...(v.price === undefined || v.price === null ? {} : { price: v.price / 100 }) }
          keep(key, value)
        }
      })
      return settings()
    },

    prices,
    beads() {
      const p = prices()
      return { bases: BASES.map((b) => ({ id: b.id, name: b.name, price: p[`base:${b.id}`] })), pieces: PIECES.map((x) => ({ id: x.id, name: x.name, kind: x.kind, price: p[`piece:${x.id}`] })) }
    },
    editBeads: (input) => tx(db, () => { for (const [id, price] of Object.entries(input)) run('UPDATE prices SET price = ? WHERE id = ?', price, id) }),

    /** Deleted products after 30 days, photos that belong to nothing after 15: longer than the 14 backups, so that a restored one finds its
        photos. A photo that an order shows stays with the order. Customers' details go two years after the order, views after a little more. */
    async tidy() {
      const photos = tx(db, () => {
        const old = daysAgo(30), loose = daysAgo(15)
        run('UPDATE photos SET product_id = NULL, loose_since = ? WHERE product_id IN (SELECT id FROM products WHERE deleted_at < ?) AND id IN (SELECT photo_id FROM order_lines)', now(), old)
        const gone = all('SELECT id FROM photos WHERE ((product_id IS NULL AND loose_since < ?) OR product_id IN (SELECT id FROM products WHERE deleted_at < ?)) AND id NOT IN (SELECT photo_id FROM order_lines WHERE photo_id IS NOT NULL)', loose, old)
        for (const { id } of gone) run('DELETE FROM photos WHERE id = ?', id)
        run('DELETE FROM products WHERE deleted_at < ?', old)
        trade.forgetOld()
        return gone
      })
      for (const { id } of photos) await drop(dir, id)
    },
  }
}
