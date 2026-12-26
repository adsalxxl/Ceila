import { $ } from '../lib/shell.js'
import { flatStrand } from '../lib/flat.js'
import { starter, withName, isCharm } from '../lib/design.js'

// Four letters on a strand, and the last one came off.
const el = $('[data-lost]')
const plain = starter('necklace')
const design = withName({ ...plain, pieces: plain.pieces.filter((p) => !isCharm(p)) }, 'OOPS').design
const last = design.pieces.findLastIndex((p) => p.id === 'letter')
const draw = () => {
  el.innerHTML = flatStrand(design, el.clientWidth, el.clientHeight, { thread: '#8e0c2c', bead: 0.14 })
  $(`[data-i="${last}"]`, el).classList.add('is-off')
}
new ResizeObserver(draw).observe(el)
