// The picture of one loose piece, or a plain disc in its colour while there is no picture.
import { hasPiece } from './catalogue.js'
import { pieceOf } from './design.js'

export function pieceFigure(id, colour, letter = '') {
  const p = pieceOf(id)
  const c = p.colours.find((x) => x.id === colour) || p.colours[0]
  const file = `${id}-${c.id}.webp`
  const pic = hasPiece(file) ? `<img src="/pieces/${file}" alt="" width="320" height="320" decoding="async">` : `<i class="disc" style="background:${c.hex}"></i>`
  return `<span class="fig fig-${id}">${pic}${letter ? `<b>${letter}</b>` : ''}</span>`
}
