// The first stock: runs once in the life of a database, also when the owner has deleted everything since.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BASES, PIECES } from '../src/lib/pieces.js'
import { tx } from './db.js'
import { seedPhoto } from './photos.js'
import { VIEW } from './pictures.js'
import { keyOf } from './shop.js'

const CATEGORIES = { 'bag-charm': 'Bag charms', necklace: 'Necklaces', bracelet: 'Bracelets', earrings: 'Earrings', 'phone-strap': 'Phone straps', home: 'For the home' }
const HOME = ['cherry-bag-charm', 'heart-necklace', 'pearl-bow-earrings', 'glass-bead-bracelet', 'bow-bag-charm', 'cherry-earrings']
const NEWEST = ['lily-bag-charm', 'name-bracelet'] // what "Made by hand" on the home page starts with

export async function seed(db, dir, pictures) {
  if (db.prepare("SELECT 1 FROM settings WHERE key = 'seeded'").get()) return
  const { products, currency } = JSON.parse(readFileSync(join(import.meta.dirname, '../src/data/products.json'), 'utf8'))
  const photos = {}
  for (const { slug } of products) {
    photos[slug] = []
    for (const n of [1, 2]) { const f = join(pictures, `${slug}-${n}.webp`); if (!existsSync(f)) continue; const [x, y] = VIEW[`${slug}-${n}`] || [50, 50]; photos[slug].push({ ...await seedPhoto(dir, f), x, y }) }
  }
  const start = Date.now()
  tx(db, () => {
    const add = (table, row) => db.prepare(`INSERT INTO ${table} (${Object.keys(row)}) VALUES (${Object.keys(row).map(() => '?')})`).run(...Object.values(row))
    Object.entries(CATEGORIES).forEach(([id, name], place) => add('categories', { id, name, key: keyOf(name), locked: BASES.some((b) => b.id === id) ? 1 : 0, place }))
    for (const b of BASES) add('prices', { id: `base:${b.id}`, price: Math.round(b.price * 100) })
    for (const p of PIECES) add('prices', { id: `piece:${p.id}`, price: Math.round(p.price * 100) })
    products.forEach((p, place) => {
      const at = new Date(start - (NEWEST.includes(p.slug) ? NEWEST.indexOf(p.slug) : place + 10) * 1000).toISOString()
      const { lastInsertRowid: id } = add('products', {
        slug: p.slug, name: p.name, category_id: p.kind, price: Math.round(p.price * 100), brief: p.brief, text: p.text, made: p.made || '', fits: p.fits || '',
        handmade: +p.handmade, customisable: +p.customisable, on_home: +HOME.includes(p.slug), place, created_at: at, updated_at: at,
      })
      photos[p.slug].forEach((f, n) => add('photos', { ...f, product_id: id, place: n }))
    })
    add('settings', { key: 'currency', value: JSON.stringify(currency) })
    add('settings', { key: 'seeded', value: JSON.stringify(new Date(start).toISOString()) })
  })
}
