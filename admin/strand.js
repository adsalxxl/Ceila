// A customised piece, drawn by the store's own code (src/lib/flat.js, bundled by vite.config.js as /admin/shared/strand.js).
import { h, icon } from './dom.js'
import { decode, flatStrand } from './shared/strand.js'

const SIZE = { necklace: [400, 400], bracelet: [400, 340], 'bag-charm': [320, 400], 'phone-strap': [320, 400] }
/** null when the design cannot be read. */
export function strandPicture(design, label) {
  const d = typeof design === 'string' ? decode(design) : design
  if (!d) return null
  const [w, hi] = SIZE[d.base] || [400, 400], box = h('span', { class: 'strand', role: 'img', 'aria-label': label })
  // Our own drawing out of numbers and names of our own files: decode() lets nothing else through.
  box.append(document.importNode(new DOMParser().parseFromString(flatStrand(d, w, hi).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '), 'image/svg+xml').documentElement, true))
  return box
}
/** The picture of one bead, charm or letter, as the server names it. */
export const partPicture = (p) => h('span', { class: 'bead', 'aria-hidden': 'true' }, p.picture && h('img', { src: p.picture, alt: '', loading: 'lazy' }))
/** The small picture of an order line: drawn, a photo, or a pen for what was only written down. */
export function linePicture(l) {
  const drawn = l?.design && strandPicture(l.design, l.name)
  if (drawn) return h('span', { class: 'pic is-strand', 'aria-hidden': 'true' }, drawn)
  const src = l?.photo && (l.photo.small || l.photo), im = src && h('img', { src, alt: '', loading: 'lazy' })
  if (im && l.photo.x !== undefined) im.style.objectPosition = `${l.photo.x}% ${l.photo.y}%`
  return h('span', { class: `pic${im ? '' : ' is-none'}` }, im || icon('pen', 22))
}
