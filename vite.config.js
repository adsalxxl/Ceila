import { existsSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import sharp from 'sharp'
import { defineConfig } from 'vite'

const root = import.meta.dirname
const PAGES = resolve(root, 'site/pages.js') // not a literal import: editing a page must not restart the dev server
const list = (dir) => (existsSync(resolve(root, 'public', dir)) ? readdirSync(resolve(root, 'public', dir)) : []).filter((f) => f.endsWith('.webp'))

/**
 * Every page is written by site/pages.js and exists only as a virtual file:
 * the dev server renders it on request, the build renders all of them.
 */
function pages() {
  let paths = []
  const load = async (server) => (server ? (await server.ssrLoadModule('/site/pages.js')).pages : (await import(PAGES)).pages)()
  let all
  return {
    name: 'ceila-pages',
    async config(_, { command }) {
      if (command !== 'build') return
      globalThis.__STILLS__ = stills
      all = await load()
      paths = Object.keys(all)
      return { build: { rollupOptions: { input: Object.fromEntries(paths.map((p) => [p.replace(/\W+/g, '-'), resolve(root, p)])) } } }
    },
    resolveId(id) {
      if (all && id.startsWith(root) && all[id.slice(root.length + 1)]) return id
    },
    load(id) {
      if (all && id.startsWith(root)) return all[id.slice(root.length + 1)]
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = decodeURIComponent(req.url.split('?')[0]).slice(1)
        if (/\.\w+$/.test(path) && path !== '404.html') return next()
        try {
          globalThis.__STILLS__ = list('studio/products')
          const rendered = await load(server)
          const file = path === '404.html' ? path : (path && !path.endsWith('/') ? path + '/' : path) + 'index.html'
          const found = rendered[file]
          if (!found && !(req.headers.accept || '').includes('text/html')) return next()
          res.statusCode = found ? 200 : 404
          res.setHeader('content-type', 'text/html')
          res.end(await server.transformIndexHtml('/' + (found ? file : '404.html'), found || rendered['404.html']))
        } catch (e) {
          next(e)
        }
      })
    },
  }
}

/** Every photograph also in half its width, for the grids: /studio/small/<name>.webp. Made on request here, all at once in a build. */
function small() {
  const made = new Map()
  const make = (f) => { if (!made.has(f)) made.set(f, sharp(resolve(root, 'public/studio/products', f)).resize(600).webp({ quality: 80, smartSubsample: true }).toBuffer()); return made.get(f) }
  return {
    name: 'ceila-small',
    configureServer(server) {
      server.middlewares.use('/studio/small', async (req, res, next) => {
        const f = req.url.split('?')[0].slice(1)
        if (!list('studio/products').includes(f)) return next()
        try { const b = await make(f); res.setHeader('content-type', 'image/webp'); res.end(b) } catch (e) { next(e) }
      })
    },
    async generateBundle() {
      for (const f of list('studio/products')) this.emitFile({ type: 'asset', fileName: `studio/small/${f}`, source: await make(f) })
    },
  }
}

const stills = list('studio/products')

export default defineConfig({
  appType: 'mpa',
  define: { __STILLS__: JSON.stringify(stills) },
  plugins: [pages(), small()],
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
})
