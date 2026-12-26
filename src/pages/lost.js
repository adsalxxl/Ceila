import { $ } from '../lib/shell.js'
import { flatStrand } from '../lib/flat.js'
import { starter, withName } from '../lib/design.js'

// Four, oh, four: the page that slipped off, on a short strand of its own.
const el = $('[data-lost]')
const design = withName({ ...starter('necklace') }, 'OH').design
const draw = () => { el.innerHTML = flatStrand(design, el.clientWidth, el.clientHeight) }
new ResizeObserver(draw).observe(el)
