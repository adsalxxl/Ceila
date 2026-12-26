import { T } from '../texts.js'
import { $, $$, esc, say } from '../lib/shell.js'
import { heroStart, withPiece, encode, pieceOf } from '../lib/design.js'
import { saveDesign } from '../lib/store.js'
import { wireName } from '../lib/name-input.js'
import { mountStage } from '../lib/stage.js'
import { pieceFigure } from '../lib/figure.js'

const CLIPS = [['cherry'], ['bow'], ['heart'], ['flower'], ['star'], ['glass']]
const hero = $('[data-hero]')
const el = $('[data-stage]', hero)
const input = $('#hero-name')
let design = heroStart()

const stage = mountStage(el, { design, view: 'hero', keepStill: !!$('.hero-still', el) })
const set = (d) => { design = d; stage.set(d) }
wireName(input, () => design, set)
if (input.value) input.dispatchEvent(new Event('input')) // the browser kept the name after going back

// The strand gets the room above the words, whatever the window.
const measure = () => {
  const box = hero.getBoundingClientRect()
  const text = Math.min($('[data-hero-text]').getBoundingClientRect().top, $('[data-hero-form]').getBoundingClientRect().top)
  const wide = box.width >= 700
  stage.insets({ top: 0, right: 0, bottom: Math.max(0, Math.round(box.bottom - text) + (wide ? 8 : 0)), left: 0 })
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
  saveDesign(design)
  location.href = `/make/?d=${encode(design)}`
})
