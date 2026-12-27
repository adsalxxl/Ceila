// What shoppers pay for each part on "Make yours".
import { h, add } from '../dom.js'
import { T } from '../texts.js'
import { api, shop, load } from '../api.js'
import { field } from '../ui.js'
import { savedForm, part } from '../form.js'
import { readPrice, writePrice, sign, signFirst } from '../format.js'
import { picture } from './products.js'

const B = T.beads
// The first colour of each piece, as on the store (src/lib/pieces.js).
const LOOK = { pearl: 'pearl-white', 'small-pearl': 'small-pearl-white', glass: 'glass-cherry', spacer: 'spacer-gold', letter: 'letter-a', cherry: 'cherry-cherry', bow: 'bow-gold', heart: 'heart-cherry', flower: 'flower-white', star: 'star-gold' }

export async function beadsScreen() {
  await Promise.all([load('products'), (async () => { shop.beads = await api('GET', '/beads') })()])
  const F = {}
  const line = (group, x) => {
    const f = F[`${group}.${x.id}`] = field({ label: x.name, latin: true, inputmode: 'decimal', autocomplete: 'off', enterkeyhint: 'next', cls: 'is-price is-line', 'aria-label': B.priceOf(x.name), ...(signFirst() ? { before: sign() } : { after: sign() }) })
    const src = group === 'bases' ? `/studio/small/kind-${x.id}.webp` : LOOK[x.id] && `/studio/sprites/${LOOK[x.id]}.webp`
    f.el.prepend(h('span', { class: `bead${group === 'bases' ? ' is-base' : ''}`, 'aria-hidden': 'true' }, src && h('img', { src, alt: '', loading: 'lazy' })))
    return f.el
  }
  const { bases, pieces } = shop.beads
  const groups = [[B.bases, bases.map((x) => line('bases', x))], ...['bead', 'letter', 'charm'].map((k) => [B[k], pieces.filter((x) => x.kind === k).map((x) => line('pieces', x))])]
  const read = () => Object.fromEntries(Object.entries(F).map(([k, f]) => [k, f.value.trim()]))
  const write = (v) => { for (const g of ['bases', 'pieces']) for (const x of shop.beads[g]) F[`${g}.${x.id}`].value = v ? v[`${g}.${x.id}`] : writePrice(x.price) }
  write(null)
  const linked = shop.products.filter((p) => p.customisable)
  const form = savedForm({
    key: 'beads', cls: 'parts is-beads', fields: F, read, write, said: B.saved,
    body: [h('h1', { tabindex: '-1' }, B.title), h('p', { class: 'lead' }, B.text),
      h('div', { class: 'linked' }, h('p', {}, linked.length ? B.changes(linked.length) : B.changesNone), linked.length > 0 && add(h('ul', {}), linked.map((p) => h('li', {}, h('a', { href: `#/products/${p.id}` }, picture(p), h('span', { dir: 'auto' }, p.name)))))),
      groups.filter(([, l]) => l.length).map(([t, l]) => part(t, '', l))],
    check: (v) => Object.fromEntries(Object.entries(v).filter(([, t]) => readPrice(t) === null).map(([k]) => [k, B.wrong])),
    async send(v) {
      const change = { bases: {}, pieces: {} }
      for (const g of ['bases', 'pieces']) for (const x of shop.beads[g]) { const n = readPrice(v[`${g}.${x.id}`]); if (n !== x.price) change[g][x.id] = n }
      shop.beads = await api('PATCH', '/beads', change); shop.products = null
    },
  })
  return { title: B.title, node: form.el, leave: form.leave, back: '#/more', backText: T.nav.more }
}
