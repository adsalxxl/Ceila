import { T } from '../texts.js'
import { $, $$, esc, say, openDialog } from '../lib/shell.js'
import { money } from '../lib/catalogue.js'
import { addLine, savedDesign, saveDesign } from '../lib/store.js'
import { wireName } from '../lib/name-input.js'
import { mountStage } from '../lib/stage.js'
import { pieceFigure } from '../lib/figure.js'
import * as D from '../lib/design.js'

const q = new URLSearchParams(location.search)
const root = $('[data-maker]')
const panel = $('[data-panel]', root)
const strip = $('[data-strip]', root)
const edit = $('[data-edit]', root)
const nameInput = $('#make-name')

// A link wins, then the base or product she came from, then what she left on the tray.
function begin() {
  const linked = D.decode(q.get('d'))
  if (linked) return linked
  if (D.fromProduct(q.get('from'))) return D.fromProduct(q.get('from'))
  const saved = savedDesign()
  if (D.baseOf(q.get('base'))) return saved && saved.base === q.get('base') ? saved : saved && !untouched(saved) ? D.withBase(saved, q.get('base')).design : D.starter(q.get('base'))
  return saved || D.starter('necklace')
}
const untouched = (d) => D.same({ ...d, metal: 'gold' }, D.starter(d.base))

let design = begin()
let picked = -1
const past = []
const colours = {} // the colour last chosen for each kind of piece

const stage = mountStage($('[data-stage]', root), { design, view: 'tray', eager: true, onSelect: (i) => select(i === picked ? -1 : i, false) })

function set(next, { select: at = -1, remember = true } = {}) {
  if (remember && !D.same(next, design)) { past.push(design); if (past.length > 100) past.shift() }
  design = next
  picked = at
  saveDesign(design)
  history.replaceState(null, '', `?d=${D.encode(design)}`)
  render()
}
function select(i, focusEdit = true) {
  picked = i >= 0 && i < design.pieces.length ? i : -1
  render()
  if (picked >= 0) {
    say(T.make.selected(D.labelOf(design.pieces[picked]), picked + 1, design.pieces.length))
    $(`[data-i="${picked}"]`, strip)?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }
}

const nameField = wireName(nameInput, () => design, (d) => set(d))

function render() {
  const { base, metal, pieces } = design
  const b = D.baseOf(base)
  stage.set(design, picked)
  $(`[name="base"][value="${base}"]`, panel).checked = true
  $(`[name="metal"][value="${metal}"]`, panel).checked = true
  if (document.activeElement !== nameInput) nameInput.value = D.nameOf(design)

  const hadFocus = strip.contains(document.activeElement)
  strip.innerHTML = pieces.map((p, i) => `<li><button type="button" class="bead bead-${p.id}" data-i="${i}" aria-pressed="${i === picked}" tabindex="${i === (picked < 0 ? 0 : picked) ? 0 : -1}" aria-label="${esc(T.make.selected(D.labelOf(p), i + 1, pieces.length))}">${pieceFigure(p.id, p.colour, p.letter)}</button></li>`).join('')
  if (hadFocus) $('[tabindex="0"]', strip)?.focus({ preventScroll: true })

  const kept = edit.contains(document.activeElement) ? document.activeElement.dataset.do || document.activeElement.value : null
  edit.hidden = picked < 0
  root.classList.toggle('is-editing', picked >= 0)
  if (picked >= 0) {
    const p = pieces[picked]
    const def = D.pieceOf(p.id)
    edit.innerHTML = `<p class="edit-name">${esc(D.labelOf(p))}</p>
      <div class="swatches" role="group" aria-label="${T.make.colour}">${def.colours.map((c) => `<button type="button" class="swatch" value="${c.id}" aria-pressed="${c.id === D.colourOf(p).id}" aria-label="${esc(c.name)}" title="${esc(c.name)}"><i style="background:${c.hex}"></i></button>`).join('')}</div>
      <div class="edit-do"><button type="button" class="tool" data-do="earlier"${picked ? '' : ' disabled'}>${T.make.earlier}</button><button type="button" class="tool" data-do="later"${picked < pieces.length - 1 ? '' : ' disabled'}>${T.make.later}</button><button type="button" class="tool" data-do="remove">${T.make.remove}</button><button type="button" class="tool" data-do="done">${T.make.done}</button></div>`
    if (kept) ($(`[data-do="${kept}"]:not(:disabled), [value="${kept}"]`, edit) || $('[data-do="done"]', edit)).focus({ preventScroll: true })
  } else if (kept) $('[tabindex="0"]', strip)?.focus({ preventScroll: true })

  const full = D.roomFor(design) <= 0
  const need = b.min - pieces.length
  $$('[data-add-piece]', panel).forEach((x) => x.setAttribute('aria-disabled', full))
  $('[data-count]', root).textContent = need > 0 ? T.make.need(need) : T.make.count(pieces.length, b.max)
  $('[data-total]', root).textContent = money(D.priceOf(design))
  $('[data-add]', root).disabled = need > 0
  $('[data-undo]', root).disabled = !past.length
}

// The wells of loose pieces
const wells = () => $$('[data-piece]', panel).forEach((w) => {
  const def = D.pieceOf(w.dataset.piece)
  const c = def.colours.find((x) => x.id === (colours[def.id] || (['gold', 'silver'].includes(def.colours[0].id) ? design.metal : def.colours[0].id))) || def.colours[0]
  w.innerHTML = `<button type="button" class="piece-add" data-add-piece="${def.id}" data-colour="${c.id}" aria-label="${esc(T.make.addPiece(def.name, c.name, money(def.price)))}">${pieceFigure(def.id, c.id)}<span class="piece-name">${esc(def.name)}</span><span class="piece-price">${money(def.price)}</span></button>
    <div class="swatches" role="group" aria-label="${esc(T.make.colourOf(def.name))}">${def.colours.map((x) => `<button type="button" class="swatch" data-tint="${x.id}" aria-pressed="${x === c}" aria-label="${esc(x.name)}" title="${esc(x.name)}"><i style="background:${x.hex}"></i></button>`).join('')}</div>`
})

panel.addEventListener('submit', (e) => e.preventDefault())
panel.addEventListener('change', (e) => {
  if (e.target.name === 'base') {
    const base = e.target.value
    const name = D.nameOf(design)
    if (untouched({ ...design, pieces: design.pieces.filter((p) => !D.isLetter(p)) })) {
      const fresh = D.withMetal(D.starter(base), design.metal)
      set(name ? D.withName(fresh, name).design : fresh)
    } else {
      const { design: next, trimmed } = D.withBase(design, base)
      set(next)
      if (trimmed) note(T.make.trimmed(D.baseOf(base).name, D.baseOf(base).max, trimmed))
    }
  }
  if (e.target.name === 'metal') { delete colours.spacer; delete colours.bow; delete colours.star; set(D.withMetal(design, e.target.value)); wells() }
})
panel.addEventListener('click', (e) => {
  const tint = e.target.closest('[data-tint]')
  if (tint) {
    const id = tint.closest('[data-piece]').dataset.piece
    colours[id] = tint.dataset.tint
    wells()
    $(`[data-piece="${id}"] [data-tint="${tint.dataset.tint}"]`, panel).focus()
    return
  }
  const add = e.target.closest('[data-add-piece]')
  if (!add) return
  const next = D.withPiece(design, add.dataset.addPiece, add.dataset.colour, picked)
  const b = D.baseOf(design.base)
  if (!next) return note(T.make.full(b.name, b.max))
  set(next.design, { select: picked >= 0 ? next.index : -1 })
  say(`${T.make.addedPiece(D.pieceOf(add.dataset.addPiece).name)}. ${T.make.count(design.pieces.length, b.max)}`)
})

strip.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) select(+b.dataset.i === picked ? -1 : +b.dataset.i) })
strip.addEventListener('keydown', (e) => {
  const i = +(e.target.closest('[data-i]')?.dataset.i ?? -1)
  if (i < 0) return
  const rtl = document.dir === 'rtl' ? -1 : 1
  const to = { ArrowRight: i + rtl, ArrowLeft: i - rtl, Home: 0, End: design.pieces.length - 1 }[e.key]
  if (to !== undefined) {
    e.preventDefault()
    const b = $(`[data-i="${Math.min(design.pieces.length - 1, Math.max(0, to))}"]`, strip)
    $$('[tabindex="0"]', strip).forEach((x) => { x.tabIndex = -1 })
    b.tabIndex = 0
    b.focus()
  } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); picked = i; act('remove') }
})
function act(what) {
  if (what === 'done') return select(-1)
  const label = D.labelOf(design.pieces[picked])
  if (what === 'remove') { set(D.without(design, picked)); return say(T.make.removedPiece(label)) }
  const next = D.moved(design, picked, what === 'later' ? 1 : -1)
  if (next) { set(next.design, { select: next.index }); say(T.make.movedPiece(label, next.index + 1)) }
}
edit.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b) return
  if (b.dataset.do) act(b.dataset.do)
  else set(D.recoloured(design, picked, b.value), { select: picked })
})
root.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && picked >= 0) select(-1)
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && e.target !== nameInput) { e.preventDefault(); undo() }
})

function undo() {
  if (!past.length) return
  set(past.pop(), { remember: false })
  nameInput.value = D.nameOf(design)
  nameField.tell('')
  wells()
  say(T.make.undone)
}
$('[data-undo]', root).addEventListener('click', undo)
$('[data-over]', root).addEventListener('click', () => { set(D.starter(design.base)); nameInput.value = ''; wells(); note(T.make.restarted) })
$('[data-share]', root).addEventListener('click', async (e) => {
  const b = e.currentTarget
  let ok = true
  try { await navigator.clipboard.writeText(location.href) } catch { ok = false }
  note(ok ? T.make.shared : T.make.shareFail)
  if (ok) { b.textContent = T.make.shared; setTimeout(() => { b.textContent = T.make.share }, 2200) }
})

// A line that stays for a few seconds beside the count
let noteTimer
function note(text) {
  const el = $('[data-note]', root)
  el.textContent = text
  el.classList.add('is-on')
  clearTimeout(noteTimer)
  noteTimer = setTimeout(() => el.classList.remove('is-on'), 6000)
  say(text)
}

// The part of a picture that is not empty, with a little air
function edges(im) {
  const k = 200 / Math.max(im.width, im.height)
  const w = Math.round(im.width * k), h = Math.round(im.height * k)
  const x = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d')
  x.drawImage(im, 0, 0, w, h)
  const a = x.getImageData(0, 0, w, h).data
  let l = w, t = h, r = 0, b = 0
  for (let i = 3, n = 0; i < a.length; i += 4, n++) if (a[i] > 60) { const px = n % w, py = (n / w) | 0; l = Math.min(l, px); r = Math.max(r, px); t = Math.min(t, py); b = Math.max(b, py) }
  if (r <= l || b <= t) return { x: 0, y: 0, w: im.width, h: im.height }
  l = Math.max(0, l - 5); t = Math.max(0, t - 5); r = Math.min(w, r + 6); b = Math.min(h, b + 6)
  return { x: l / k, y: t / k, w: (r - l) / k, h: (b - t) / k }
}

// A small picture for the bag, so that it fits into localStorage
async function picture() {
  try {
    const blob = await stage.still()
    if (!blob) return null
    const im = await createImageBitmap(blob)
    const cut = edges(im)
    const k = Math.min(1, 280 / Math.max(cut.w, cut.h))
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(cut.w * k), height: Math.round(cut.h * k) })
    c.getContext('2d').drawImage(im, cut.x, cut.y, cut.w, cut.h, 0, 0, c.width, c.height)
    return c.toDataURL('image/webp', 0.82)
  } catch { return null }
}
$('[data-add]', root).addEventListener('click', async (e) => {
  const b = e.currentTarget
  const code = D.encode(design)
  b.disabled = true
  if (picked >= 0) select(-1)
  const pic = await Promise.race([picture(), new Promise((r) => setTimeout(r, 2500, null))])
  addLine({ design: code, ...(pic ? { pic } : {}) })
  b.disabled = false
  b.textContent = T.product.added
  say(T.product.added)
  setTimeout(() => { b.textContent = T.product.add }, 2400)
  openDialog('bag')
})

// Somebody else's link is only looked at: her own saved design is replaced with the first change, not before.
history.replaceState(null, '', `?d=${D.encode(design)}`)
render()
wells()

// The row of links shows what the panel holds and which part is in view.
const jump = $('[data-jump]', panel)
const links = $$('a', jump)
const steps = links.map((a) => $(a.hash))
const wide = () => getComputedStyle(panel).overflowY === 'auto'
const mark = () => {
  const line = jump.getBoundingClientRect().bottom + 40
  const box = wide() ? panel : document.scrollingElement
  const end = box.scrollTop + box.clientHeight >= box.scrollHeight - 4
  let at = steps.findLastIndex((s) => s.getBoundingClientRect().top <= line)
  if (end) at = steps.length - 1
  links.forEach((a, i) => (i === Math.max(0, at) ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')))
  root.classList.toggle('at-end', end)
}
jump.addEventListener('click', (e) => {
  const a = e.target.closest('a')
  if (!a) return
  e.preventDefault()
  const step = $(a.hash)
  // Where the row of links will rest once it has stopped scrolling along
  const rest = wide() ? panel.getBoundingClientRect().top : $('.maker-view', root).offsetHeight
  const top = rest + jump.offsetHeight + 16
  const how = { top: step.getBoundingClientRect().top - top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }
  ;(wide() ? panel : window).scrollBy(how)
  // The keyboard goes along.
  $('input:checked, input, button', step)?.focus({ preventScroll: true })
})
panel.addEventListener('scroll', mark, { passive: true })
addEventListener('scroll', mark, { passive: true })
new ResizeObserver(mark).observe(panel)
mark()
