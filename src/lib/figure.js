// The picture of one loose piece.
import { metaOf, srcOf, keyOf } from '../necklace/strand.js'

/** Letter beads in a row between two small pearls: a word of ours, or her name (see shell.js). For the eye only. */
export const beadRow = (word) => ['small-pearl', ...word, 'small-pearl'].map((x) => { const key = x === 'small-pearl' ? 'small-pearl-white' : keyOf({ id: 'letter', letter: x, colour: 'white' }), m = metaOf(key); return `<img${x === 'small-pearl' ? ' class="is-pearl"' : ''} src="${srcOf(key)}" alt="" width="${m.w}" height="${m.h}" loading="lazy" decoding="async">` }).join('')
export const nameBeads = (word) => `<span class="beads" data-beads aria-hidden="true">${beadRow(word)}</span>`

export function pieceFigure(id, colour, letter = 'a') {
  const key = keyOf({ id, colour, letter }), m = metaOf(key)
  return `<span class="fig fig-${id}"><img src="${srcOf(key)}" alt="" width="${m.w}" height="${m.h}" decoding="async"></span>`
}
