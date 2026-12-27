// What a strand is made of, and every rule about changing one. No DOM in here.
import { PIECES, BASES } from './pieces.js'
import hero from '../data/hero-design.json' with { type: 'json' }
import { bySlug } from './catalogue.js'

export const MAX_NAME = 12
export const pieceOf = (id) => PIECES.find((p) => p.id === id)
export const baseOf = (id) => BASES.find((b) => b.id === id)
export const colourOf = (piece) => pieceOf(piece.id).colours.find((c) => c.id === piece.colour) || pieceOf(piece.id).colours[0]
export const isCharm = (piece) => pieceOf(piece.id).kind === 'charm'
export const isLetter = (piece) => piece.id === 'letter'
export const labelOf = (piece) => (isLetter(piece) ? `Letter ${piece.letter}` : pieceOf(piece.id).name)

const piece = (id, colour) => ({ id, colour: colour || pieceOf(id).colours[0].id })
const letter = (l, colour = 'white') => ({ id: 'letter', letter: l, colour })
const clone = (d) => ({ ...d, pieces: d.pieces.map((p) => ({ ...p })) })

/** Keeps A to Z, says what had to be left out: { letters, issue: 'letters' | 'long' | null } */
export function readName(text) {
  const plain = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
  const letters = plain.replace(/[^A-Z]/g, '')
  const odd = /[^A-Z\s'’-]/.test(plain)
  return { letters: letters.slice(0, MAX_NAME), issue: odd ? 'letters' : letters.length > MAX_NAME ? 'long' : null }
}

export const nameOf = (d) => d.pieces.filter(isLetter).map((p) => p.letter).join('')
export const priceOf = (d) => d.pieces.reduce((sum, p) => sum + pieceOf(p.id).price, baseOf(d.base).price)
export const roomFor = (d) => baseOf(d.base).max - d.pieces.length

// Where new pieces go when nothing is selected: in the middle.
const middle = (d) => Math.ceil(d.pieces.length / 2)

/** Letters that stay are left where they are; only what changed is taken off or threaded on. */
export function withName(d, name) {
  const out = clone(d)
  const at = out.pieces.flatMap((p, i) => (isLetter(p) ? [i] : []))
  const had = nameOf(d)
  let keep = 0
  while (keep < had.length && keep < name.length && had[keep] === name[keep]) keep++
  // A name always finds its place: plain beads at the two ends make room for it.
  for (let over = name.length - had.length - roomFor(d), n = 0; over > 0; over--, n++) {
    const plain = out.pieces.flatMap((p, i) => (isLetter(p) || isCharm(p) ? [] : [i]))
    if (!plain.length) break
    const i = n % 2 ? plain[0] : plain[plain.length - 1]
    out.pieces.splice(i, 1)
    at.forEach((a, k) => { if (a > i) at[k]-- })
  }
  const room = roomFor(out) + had.length
  const fits = name.slice(0, Math.max(0, room))
  const colour = at.length ? out.pieces[at[0]].colour : 'white'
  let spot
  if (keep) spot = at[keep - 1] + 1
  else if (at.length) spot = at[0]
  else {
    // The name goes into the middle, right before a charm that hangs there: that one then hangs under the name.
    const half = out.pieces.length / 2, near = out.pieces.flatMap((p, i) => (isCharm(p) && Math.abs(i + 0.5 - half) <= 2.5 ? [i] : [])).sort((x, y) => Math.abs(x + 0.5 - half) - Math.abs(y + 0.5 - half))[0]
    spot = near ?? Math.floor(half)
  }
  out.pieces = out.pieces.filter((p, i) => !isLetter(p) || at.indexOf(i) < keep)
  out.pieces.splice(spot, 0, ...[...fits.slice(keep)].map((l) => letter(l, colour)))
  return { design: out, missing: name.length - fits.length, room }
}

/** Beads go to whichever side of the name is shorter, charms next to it, or after the selected piece. */
export function withPiece(d, id, colour, after = -1) {
  if (roomFor(d) <= 0) return null
  const out = clone(d)
  const p = piece(id, colour)
  let at
  if (after >= 0) at = after + 1
  else if (isCharm(p)) {
    const last = out.pieces.findLastIndex(isLetter)
    at = last >= 0 ? last + 1 : middle(d)
  } else {
    const first = out.pieces.findIndex((x) => isLetter(x) || isCharm(x))
    const last = out.pieces.findLastIndex((x) => isLetter(x) || isCharm(x))
    at = first < 0 ? out.pieces.length : out.pieces.length - 1 - last < first ? last + 1 : first
  }
  out.pieces.splice(at, 0, p)
  return { design: out, index: at }
}

export function without(d, i) {
  const out = clone(d)
  out.pieces.splice(i, 1)
  return out
}
export function moved(d, i, by) {
  const to = i + by
  if (to < 0 || to >= d.pieces.length) return null
  const out = clone(d)
  out.pieces.splice(to, 0, ...out.pieces.splice(i, 1))
  return { design: out, index: to }
}
export function recoloured(d, i, colour) {
  const out = clone(d)
  // Letters belong together: one colour for the whole name.
  out.pieces.forEach((p, n) => { if (n === i || (isLetter(p) && isLetter(d.pieces[i]))) p.colour = colour })
  return out
}
/** Spacers, bows and stars follow the metal when it changes. */
export function withMetal(d, metal) {
  const out = clone(d)
  out.metal = metal
  out.pieces.forEach((p) => { if (['gold', 'silver'].includes(p.colour)) p.colour = metal })
  return out
}
export function withBase(d, base) {
  const out = clone(d)
  out.base = base
  const over = out.pieces.length - baseOf(base).max
  // Too many for the new base: plain beads come off the two ends, in turn.
  for (let n = 0; n < over; n++) {
    const plain = out.pieces.flatMap((p, i) => (isLetter(p) || isCharm(p) ? [] : [i]))
    const i = plain.length ? (n % 2 ? plain[0] : plain[plain.length - 1]) : out.pieces.length - 1
    out.pieces.splice(i, 1)
  }
  return { design: out, trimmed: Math.max(0, over) }
}

// Short notation for starting designs: "pearl:white*3 glass spacer:gold L:A"
const read = (s) => s.split(/\s+/).flatMap((part) => {
  const [what, times = 1] = part.split('*')
  const [id, colour] = what.split(':')
  return Array.from({ length: +times }, () => (id === 'L' ? letter(colour) : piece(id, colour)))
})
const STARTS = {
  'bag-charm': 'pearl*2 glass:cherry pearl spacer heart spacer pearl glass:cherry pearl*2',
  bracelet: 'pearl*4 spacer glass:blush spacer glass:cherry*2 spacer glass:blush spacer pearl*4',
  'phone-strap': 'glass:cherry pearl*3 glass:blush pearl*3 glass:cherry pearl*3 glass:blush pearl*3 glass:cherry',
}
// The necklace starts as the strand of the home page, which hero-still.webp shows too.
export const starter = (base) => (base === 'necklace' ? withName(hero, '').design : { base, metal: 'gold', pieces: read(STARTS[base]) })
// On the home page the strand spells the shop's name until she types her own. /make/ starts without letters.
export const HERO_NAME = 'CEILA'
export const heroStart = () => withName(hero, HERO_NAME).design
// Two products of the first stock are photographed with a strand of their own.
const OWN = { 'pearl-cherry-necklace': ['necklace', 'pearl*13 cherry pearl*13'], 'name-bracelet': ['bracelet', 'pearl*8 small-pearl*2 pearl*8'] }
/** The strand a customisable product starts with: its own, or the one of its category. */
export const fromProduct = (slug, kind = bySlug[slug]?.kind) => {
  const [base, pieces] = Object.hasOwn(OWN, slug) ? OWN[slug] : []
  if (base && (!kind || kind === base)) return { base, metal: 'gold', pieces: read(pieces) }
  return baseOf(kind) ? starter(kind) : null
}

// A design as a short piece of URL: "necklace.gold.p0p0g1LcA0": per piece one letter for what, one digit for the colour.
const CODE = { pearl: 'p', 'small-pearl': 's', glass: 'g', spacer: 'm', cherry: 'c', bow: 'b', heart: 'h', flower: 'f', star: 't' }
const BACK = Object.fromEntries(Object.entries(CODE).map(([k, v]) => [v, k]))
export const encode = (d) => [d.base, d.metal, d.pieces.map((p) => (isLetter(p) ? p.letter : CODE[p.id]) + Math.max(0, pieceOf(p.id).colours.findIndex((c) => c.id === p.colour))).join('')].join('.')
export function decode(text) {
  const [base, metal, list = ''] = String(text || '').split('.')
  if (!baseOf(base) || !['gold', 'silver'].includes(metal)) return null
  const pieces = (list.match(/[A-Za-z]\d/g) || []).flatMap(([k, n]) => {
    const id = k <= 'Z' ? 'letter' : BACK[k]
    const def = id && pieceOf(id)
    if (!def) return []
    const colour = (def.colours[+n] || def.colours[0]).id
    return id === 'letter' ? [letter(k, colour)] : [piece(id, colour)]
  })
  const d = { base, metal, pieces: pieces.slice(0, baseOf(base).max) }
  // A link is only trusted as far as the customiser itself could have made it.
  let letters = 0
  d.pieces = d.pieces.filter((p) => !isLetter(p) || ++letters <= MAX_NAME)
  return d
}
export const same = (a, b) => encode(a) === encode(b)
