// The store: pages written on request from the database and kept in memory until the owner saves something, or another process does
// (a deploy where two run side by side, set-password), or a new day begins in the shop: sales and news end by themselves.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fill } from '../src/lib/catalogue.js'
import { about } from '../site/layout.js'
import { pageAt } from '../site/pages.js'
import { HOME } from './shop.js'

const versionOf = (text) => createHash('sha256').update(text).digest('base64url').slice(0, 16)

/** The built scripts and styles by the names of their sources. */
function files(dist) {
  const manifest = JSON.parse(readFileSync(join(dist, 'manifest.json'), 'utf8'))
  const imports = (name, seen = new Set()) => { for (const i of manifest[name].imports || []) if (!seen.has(i)) { seen.add(i); imports(i, seen) } return seen }
  return { file: (name) => `/${manifest[name].file}`, imports: (name) => [...imports(name)].map((i) => `/${manifest[i].file}`) }
}

export function store(shop, dist) {
  const built = files(dist)
  let data, script, version, pages, day

  function read() {
    const { contact, social, shipping, currency, orders } = shop.settings()
    // Of categories and tags only what a visible product uses: the name of something hidden may still be a secret.
    const goods = shop.visible(), used = (list, uses) => list.filter(({ id }) => goods.some((p) => uses(p, id))).map(({ id, name }) => ({ id, name }))
    const { featured, ready, parts } = shop.home(), slugs = (ids, most) => ids.map((id) => goods.find((p) => p.id === id)?.slug).filter(Boolean).slice(0, most)
    data = {
      today: day, currency, shipping, orders, news: shop.runningNews(), featured: slugs(featured, HOME.featured), ready: slugs(ready, HOME.ready), parts: parts.filter((p) => p.on).map((p) => p.id), prices: shop.prices(),
      // How many there are and where they lie is the owner's business: the store only learns when few are left.
      products: goods.map(({ categoryId, stock, keptIn, low, ...p }) => ({ ...p, kind: categoryId, soldOut: p.out, sale: p.onSale ? p.sale : null, left: p.out ? null : shop.fewLeft(stock) })),
      categories: used(shop.categories(), (p, id) => p.categoryId === id), tags: used(shop.tags(), (p, id) => p.tagIds.includes(id)),
    }
    // The browser gets what it uses. "<" is written so that no text can end the script early.
    const products = data.products.map((p) => ({ slug: p.slug, name: p.name, kind: p.kind, price: p.price, now: p.now, onSale: p.onSale, sale: p.sale, out: p.out, left: p.left, text: p.text, handmade: p.handmade, customisable: p.customisable, soldOut: p.soldOut, tagIds: p.tagIds, photos: p.photos.slice(0, 1) }))
    script = `window.CEILA=${JSON.stringify({ ...data, products }).replace(/</g, '\\u003c')}`
    version = versionOf(script)
    pages = new Map()
    return { contact, social }
  }
  let owner = null, seen
  /** Reads the database when nothing is kept, or what is kept has become old. */
  function current() {
    const at = shop.changedOutside(), today = shop.today()
    if (at !== seen || today !== day) { owner = null; seen = at; day = today }
    return owner ??= read()
  }

  return {
    /** Something was saved: everything is written anew when it is asked for. */
    forget() { owner = null },
    /** { html, tag } or null when there is no such page. */
    page(path) {
      current()
      if (!pages.has(path)) {
        fill(data) // another shop may have used the templates in between (tests)
        about({ ...built, ...owner, catalogue: `/catalogue/${version}.js` })
        const html = pageAt(path)
        if (!html) return null
        pages.set(path, { html, tag: `"${versionOf(html)}"` })
      }
      return pages.get(path)
    },
    catalogue() { current(); return { script, version } },
  }
}

export async function pages(app, { store }) {
  const send = (req, reply, { html, tag }, status = 200) => {
    reply.code(status).headers({ 'cache-control': 'no-cache', 'content-security-policy': "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'", vary: 'accept-encoding' })
    if (status === 200) {
      reply.header('etag', `W/${tag}`)
      if ((req.headers['if-none-match'] || '').includes(tag)) return reply.code(304).send()
    }
    return reply.type('text/html; charset=utf-8').send(html)
  }
  const lost = (req, reply) => send(req, reply, store.page('404'), 404)
  const page = (req, reply) => {
    const [path, query] = req.raw.url.split('?')
    // One address per page: with a slash at the end, without index.html.
    const proper = path.replace(/(^|\/)index\.html$/, '$1').replace(/([^/])$/, '$1/')
    const found = store.page(proper.slice(1))
    if (!found) return lost(req, reply)
    return proper === path ? send(req, reply, found) : reply.redirect(proper + (query === undefined ? '' : `?${query}`), 301)
  }
  for (const p of ['/', '/index.html', '/shop', '/shop/', '/shop/index.html', '/make', '/make/', '/make/index.html', '/design-system', '/design-system/', '/product/:slug', '/product/:slug/', '/product/:slug/index.html']) app.get(p, page)

  app.get('/catalogue/:version.js', async (req, reply) => {
    const { script, version } = store.catalogue()
    // An older page in a browser gets today's goods, but must not keep them under the old name.
    return reply.header('cache-control', req.params.version === version ? 'public, max-age=31536000, immutable' : 'no-store').type('text/javascript; charset=utf-8').send(script)
  })
  return lost
}
