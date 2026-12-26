// The picture of one loose piece.
import { metaOf, srcOf, keyOf } from '../necklace/strand.js'

export function pieceFigure(id, colour, letter = 'a') {
  const key = keyOf({ id, colour, letter }), m = metaOf(key)
  return `<span class="fig fig-${id}"><img src="${srcOf(key)}" alt="" width="${m.w}" height="${m.h}" decoding="async"></span>`
}
