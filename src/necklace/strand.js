// From a design to pieces in a row, and from a row to places on a curve. Pure, shared by the server's picture and the canvas.
import META from './sprites.json' with { type: 'json' }
import FITTINGS from './fittings.json' with { type: 'json' }

export const UNIT = META.unit
// Beads of one kind are not all alike: some have more than one picture.
const LOOKS = META.variants || {}
export const lookOf = (key, n) => { const all = LOOKS[key]; return all ? all[(n * 7 + (n >> 2)) % all.length] : key }
export const keyOf = (p) => (p.id === 'letter' ? `letter-${p.colour === 'blush' ? 'blush-' : ''}${p.letter.toLowerCase()}` : `${p.id}-${p.colour}`)
export const metaOf = (key) => META.pieces[key] || FITTINGS[key] || META.pieces['pearl-white']
export const srcOf = (key) => `/studio/sprites/${key}.webp`
export const shadowOf = (key) => `/studio/sprites/${metaOf(key).shadowFile || key}.shadow.webp`

/** What holds a strand of this shape: the picture at the top of a loop, or the chain a necklace goes on with. */
export const heldBy = (shape, metal = 'gold') => ({ 'bag-charm': { top: `clip-${metal}` }, 'phone-strap': { top: `cord-${metal}` }, necklace: { chain: `chain-${metal}` } })[shape] || {}
export const CHAIN = 0.42 // units one picture of the chain covers

const CHARMS = new Set(['cherry', 'bow', 'heart', 'flower', 'star'])
export const isCharm = (id) => CHARMS.has(id)

// Outwards from where the design ends, on and on past the top edge.
const MORE = ['pearl-white', 'spacer-gold', 'glass-blush', 'glass-cherry', 'pearl-white', 'pearl-white', 'pearl-white', 'pearl-white', 'pearl-white', 'glass-cherry', 'pearl-white', 'pearl-white', 'spacer-gold', 'glass-blush', 'spacer-gold', 'pearl-white', 'pearl-white', 'pearl-white']

/**
 * The row from left to right: { key, i (index in the design, -1 for filling), letter, logo, charm, under }.
 * The first charm that follows the name directly hangs under the middle of the name.
 */
export function row(design, endless) {
  const list = design.pieces.map((p, i) => ({ key: keyOf(p), id: p.id, i, letter: p.id === 'letter' ? p.letter.toLowerCase() : '', logo: !!p.logo, charm: isCharm(p.id), under: false }))
  const last = list.findLastIndex((p) => p.letter)
  if (last >= 0 && list[last + 1]?.charm) list[last + 1].under = true
  // Pearls that take the place of our own letters while those are away in the corner.
  for (let n = list.length - 1; n >= 0; n--) if (list[n].logo) list.splice(n + 1, 0, { key: 'pearl-white', id: '', i: -1, letter: '', logo: false, charm: false, under: false, fill: true })
  if (endless) {
    const silver = design.metal === 'silver'
    const fill = (n) => ({ key: endless === 'plain' ? 'pearl-white' : silver ? MORE[n % MORE.length].replace('gold', 'silver') : MORE[n % MORE.length], id: '', i: -1, letter: '', logo: false, charm: false, under: false })
    for (let n = 0; n < 48; n++) { list.push(fill(n)); list.unshift(fill(n)) }
  }
  // Counted from the ends, so that a new letter in the middle changes no pearl's face.
  const half = list.findIndex((p) => p.letter), cut = half < 0 ? list.length / 2 : half
  list.forEach((p, n) => { p.pic = lookOf(p.key, n < cut ? n : list.length - n + 2) })
  return list
}

/** Room a piece takes on the thread, in units. */
export const lengthOf = (p, prev) => (p.under ? 0 : p.charm ? (prev?.charm && !prev.under ? 1.3 : 0) : metaOf(p.key).len)

export function nameLength(list) {
  return list.reduce((n, p) => n + (p.letter && !p.gone ? metaOf(p.key).len : 0), 0)
}

/** How far the lowest charm hangs below the middle of the name, in units. */
export const hangs = (list) => list.reduce((n, p) => (p.charm && !p.gone ? Math.max(n, (p.under ? 0.6 : 0.06) + (metaOf(p.next || p.key).h - metaOf(p.next || p.key).cy) / UNIT) : n), 0)

/**
 * Where each piece sits, touching its neighbours, counted from the middle of the name.
 * `grow(p)` is how much of a piece is there (0..1). Writes p.s.
 */
export function string(list, grow = (p) => (p.fill ? 0 : 1)) {
  let first = list.findIndex((p) => p.letter), last = list.findLastIndex((p) => p.letter || p.fill)
  if (first < 0) {
    // No name: the middle of the row, whatever lies there.
    first = 0; last = list.length - 1
  }
  let s = 0, from = 0, to = 0
  list.forEach((p, n) => {
    const len = lengthOf(p, list[n - 1]) * grow(p)
    if (n === first) from = s
    p.s = s + len / 2
    s += len
    if (n === last) to = s
  })
  const mid = (from + to) / 2
  for (const p of list) p.s = p.under ? 0 : p.s - mid
  return s
}

// How far a picture may turn with the curve before its light goes wrong. Pearls and glass keep theirs.
export function turnOf(p, angle) {
  if (p.letter) return angle
  if (p.key.startsWith('spacer')) { let a = angle; while (a > Math.PI / 2) a -= Math.PI; while (a < -Math.PI / 2) a += Math.PI; return a }
  return 0
}
