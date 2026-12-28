import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import sharp from 'sharp'
import { build, defineConfig } from 'vite'

// Builds the scripts and styles of the store into dist/. The pages themselves are written by the server on request (server/pages.js),
// which finds the built files through dist/manifest.json.
const root = import.meta.dirname
const files = (dir, end) => readdirSync(resolve(root, dir)).filter((f) => f.endsWith(end)).map((f) => join(dir, f))

/** The four pictures "What shall we string for you?" also at half their width, for phones. Product photos: server/photos.js. */
const small = {
  name: 'ceila-small',
  async generateBundle() {
    for (const f of files('public/studio/products', '.webp').filter((f) => f.includes('/kind-'))) {
      this.emitFile({ type: 'asset', fileName: f.replace('public/studio/products', 'studio/small'), source: await sharp(resolve(root, f)).resize(600).webp({ quality: 80, smartSubsample: true }).toBuffer() })
    }
  },
}
/** What the admin shares with the store, served at /admin/shared/. */
const SHARED = {
  'tokens.css': 'src/styles/tokens.css',
  'components.css': 'src/styles/components.css',
  'card.css': 'src/styles/card.css',
  'wordmark.js': 'src/lib/wordmark.js',
  'words.js': 'src/lib/words.js',
  'networks.js': 'src/lib/networks.js',
  'sale.js': 'src/lib/sale.js',
  'sale.css': 'src/styles/sale.css',
  'news.js': 'src/lib/news.js',
  'news.css': 'src/styles/news.css',
  'prices.js': 'src/lib/prices.js',
  'hanken.woff2': 'node_modules/@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2',
  'hanken-ext.woff2': 'node_modules/@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-ext-wght-normal.woff2',
  'arabic.woff2': 'node_modules/@fontsource-variable/vazirmatn/files/vazirmatn-arabic-wght-normal.woff2',
  'arabic-serif.woff2': 'node_modules/@fontsource/amiri/files/amiri-arabic-700-normal.woff2',
  'serif.woff2': 'node_modules/@fontsource/dm-serif-display/files/dm-serif-display-latin-400-normal.woff2',
}
const shared = {
  name: 'ceila-shared',
  async generateBundle() {
    // The store's drawing of a strand as one file, without its catalogue: the admin hands over the design itself.
    const strand = await build({ configFile: false, root, logLevel: 'error', publicDir: false, plugins: [{ name: 'no-catalogue', enforce: 'pre', resolveId: (id) => (id.endsWith('/catalogue.js') ? '\0none' : null), load: (id) => (id === '\0none' ? 'export const bySlug = {}' : null) }],
      build: { write: false, target: 'es2022', lib: { entry: resolve(root, 'src/lib/admin-strand.js'), formats: ['es'], fileName: 'strand' } } })
    this.emitFile({ type: 'asset', fileName: 'admin-shared/strand.js', source: [strand].flat()[0].output[0].code })
    for (const [name, from] of Object.entries(SHARED)) this.emitFile({ type: 'asset', fileName: `admin-shared/${name}`, source: readFileSync(resolve(root, from)) })
  },
}

export default defineConfig({
  plugins: [small, shared],
  build: {
    target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900, manifest: 'manifest.json',
    rollupOptions: { input: [...files('src/pages', '.js'), ...files('src/styles', '.css').filter((f) => !/(tokens|components|card)\.css$/.test(f))].map((f) => resolve(root, f)) },
  },
})
