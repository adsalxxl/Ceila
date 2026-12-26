import { T } from '../texts.js'
import { $, $$, esc, say } from '../lib/shell.js'
import { HERO_NAME, heroStart, withPiece, withName, readName, encode, nameOf, pieceOf } from '../lib/design.js'
import { saveDesign } from '../lib/store.js'
import { wireName } from '../lib/name-input.js'
import { mountStage } from '../lib/stage.js'
import { pieceFigure } from '../lib/figure.js'

const CLIPS = [['cherry'], ['bow'], ['heart'], ['flower'], ['star'], ['pearl']]
const hero = $('[data-hero]')
const el = $('[data-stage]', hero)
const input = $('#hero-name')
let design = heroStart()

const stage = mountStage(el, { design, view: 'hero', keepStill: !!$('.hero-still', el) })
const set = (d) => { design = d; stage.set(d); measure() }
// An emptied field brings the shop's own name back.
wireName(input, () => design, (d) => set(nameOf(d) ? d : withName(d, HERO_NAME).design))
if (input.value) input.dispatchEvent(new Event('input')) // the browser kept the name after going back

// The strand gets the room above the words, whatever the window.
const measure = () => {
  const box = hero.getBoundingClientRect()
  const words = $('[data-hero-text]').getBoundingClientRect()
  const form = $('[data-hero-form]').getBoundingClientRect()
  // In a low window there is nothing left above the form: the strand hangs beside it, over the headline.
  const beside = box.height < 520 && form.left > words.left
  const top = beside ? words.top : Math.min(words.top, form.top)
  // Wide windows: the ends leave at the sides, above the logo's line. On phones the strand is told where the header
  // ends, and leaves the window below the logo and the bag.
  const wide = box.width >= 900
  const out = wide ? -Math.round(box.width * 0.1) : 0
  const head = wide || beside ? 0 : Math.round($('.head').getBoundingClientRect().bottom - box.top)
  stage.insets({ top: Math.max(0, head), right: beside ? Math.round(box.right - form.left) : out, bottom: Math.max(0, Math.round(box.bottom - top) + (wide ? 0 : 10)), left: beside ? 0 : out, clear: beside ? 0 : Math.round(words.top - box.top) })
}
new ResizeObserver(measure).observe(hero)
document.fonts?.ready.then(measure)

const clips = $('[data-clips]')
clips.innerHTML = CLIPS.map(([id, colour]) => `<button type="button" class="clip" data-id="${id}"${colour ? ` data-colour="${colour}"` : ''} aria-label="${esc(pieceOf(id).name)}">${pieceFigure(id, colour)}</button>`).join('')
clips.addEventListener('click', (e) => {
  const b = e.target.closest('[data-id]')
  if (!b) return
  const next = withPiece(design, b.dataset.id, b.dataset.colour)
  if (!next) return say(T.name.room(0))
  set(next.design)
  say(T.make.addedPiece(pieceOf(b.dataset.id).name))
})

$('[data-hero-form]').addEventListener('submit', (e) => {
  e.preventDefault()
  // Our name was only the example: without one of her own the strand goes on without letters.
  const mine = readName(input.value).letters ? design : withName(design, '').design
  saveDesign(mine)
  location.href = `/make/?d=${encode(mine)}`
})
