import { T } from '../texts.js'
import { $, $$, esc, say, openDialog } from '../lib/shell.js'
import { money, bySlug } from '../lib/catalogue.js'
import { addLine, savedDesign, saveDesign, todayFor } from '../lib/store.js'
import { priceTag } from '../lib/sale.js'
import { wireName } from '../lib/name-input.js'
import { mountNecklace } from '../necklace/index.js'
import { keepsake } from '../lib/keepsake.js'
import * as D from '../lib/design.js'

const q = new URLSearchParams(location.search)
const root = $('[data-maker]')
const panel = $('[data-panel]', root)
const list = $('[data-strip]', root)
const edit = $('[data-edit]', root)
const bench = $('[data-stage]', root)
const noteEl = $('[data-note]', root)
const nameInput = $('#make-name')

// A link wins, then the base or product she came from, then what she left on the table.
const untouched = (d) => D.same({ ...d, metal: 'gold' }, D.starter(d.base))
function begin() {
  const linked = D.decode(q.get('d'))
  if (linked) return linked
  if (D.fromProduct(q.get('from'))) return D.fromProduct(q.get('from'))
  const saved = savedDesign()
  if (D.baseOf(q.get('base'))) return saved && saved.base === q.get('base') ? saved : saved && !untouched(saved) ? D.withBase(saved, q.get('base')).design : D.starter(q.get('base'))
  return saved || D.starter('necklace')
}

let design = begin()
// The product she came from stays with the strand as long as it is that kind of piece: its sale counts, and the order says what it was.
const from = bySlug[q.get('from')]?.customisable ? bySlug[q.get('from')] : null
const slug = () => (from && from.kind === design.base ? from.slug : undefined)
const address = () => `?${slug() ? `from=${slug()}&` : ''}d=${D.encode(design)}`
let picked = -1
const past = []

// The piece on the table. Another kind of piece is another curve: it is laid down anew.
let neck, lies
function lay() {
  if (lies === design.base) return neck.setDesign(design)
  neck?.destroy()
  lies = design.base
  neck = mountNecklace(bench, { design, shape: lies, onPick: (i) => select(i === picked ? -1 : i) })
}

function set(next, { select: at = -1, remember = true } = {}) {
  if (remember && !D.same(next, design)) { past.push(design); if (past.length > 100) past.shift() }
  design = next
  picked = at
  saveDesign(design)
  history.replaceState(null, '', address())
  render()
}
function select(i) {
  picked = i >= 0 && i < design.pieces.length ? i : -1
  render()
  if (picked < 0) return note(T.make.tapHint, false)
  const p = design.pieces[picked]
  // On a phone one step is open at a time: the one this piece belongs to.
  open(D.isLetter(p) ? 'name' : D.isCharm(p) ? 'charm' : 'bead')
  say(T.make.selected(D.labelOf(p), picked + 1, design.pieces.length))
}

const nameField = wireName(nameInput, () => design, (d) => set(d))

function render() {
  const { base, metal, pieces } = design, b = D.baseOf(base)
  root.dataset.base = base
  lay()
  neck.select(picked)
  root.dataset.metal = metal
  $(`[name="base"][value="${base}"]`, panel).checked = true
  $(`[name="metal"][value="${metal}"]`, panel).checked = true
  const letter = pieces.find(D.isLetter)
  if (letter) $(`[name="letters"][value="${letter.colour}"]`, panel).checked = true
  if (document.activeElement !== nameInput) nameInput.value = D.nameOf(design).toLowerCase()
  $$('.tile[data-colour=""] img', panel).forEach((im) => { im.src = im.src.replace(/-(gold|silver)\./, `-${metal}.`) })

  // The same strand as a list: for the keyboard and for those who listen. The ring on the table shows where she is.
  const here = list.contains(document.activeElement) ? +document.activeElement.dataset.i : -1
  const stop = picked >= 0 ? picked : Math.min(Math.max(0, here), pieces.length - 1)
  list.innerHTML = pieces.map((p, i) => `<li><button type="button" data-i="${i}" aria-pressed="${i === picked}" tabindex="${i === stop ? 0 : -1}">${esc(T.make.selected(D.labelOf(p), i + 1, pieces.length))}</button></li>`).join('')
  if (here >= 0) $('[tabindex="0"]', list)?.focus({ preventScroll: true })

  const kept = edit.contains(document.activeElement) ? document.activeElement.dataset.do : null
  edit.hidden = picked < 0
  $('.bench-row', root).hidden = picked >= 0
  root.classList.toggle('is-editing', picked >= 0)
  const swap = picked >= 0 && !D.isLetter(pieces[picked])
  for (const k of ['bead', 'charm']) $(`.step-${k} legend`, panel).textContent = (swap ? T.make.swaps : T.make.asks)[k]
  if (picked >= 0) {
    const p = pieces[picked], c = D.colourOf(p)
    edit.innerHTML = `<p><b>${esc(D.labelOf(p))}</b></p><div class="edit-do">
      <button type="button" class="tool" data-do="earlier"${picked ? '' : ' disabled'}>${T.make.earlier}</button><button type="button" class="tool" data-do="later"${picked < pieces.length - 1 ? '' : ' disabled'}>${T.make.later}</button><button type="button" class="tool" data-do="remove">${T.make.remove}</button><button type="button" class="tool" data-do="done">${T.make.done}</button></div>`
    if (kept) ($(`[data-do="${kept}"]:not(:disabled)`, edit) || $('[data-do="done"]', edit)).focus({ preventScroll: true })
    $$('.tile', panel).forEach((t) => t.setAttribute('aria-pressed', t.dataset.piece === p.id && (t.dataset.colour || metal) === c.id))
  } else {
    if (kept) $('[tabindex="0"]', list)?.focus({ preventScroll: true })
    $$('.tile', panel).forEach((t) => t.removeAttribute('aria-pressed'))
  }

  const need = b.min - pieces.length
  $('[data-count]', root).textContent = need > 0 ? T.make.need(need) : T.make.count(pieces.length, b.max)
  $('[data-count]', root).classList.toggle('is-need', need > 0)
  const full = D.priceOf(design), now = todayFor(slug(), full), total = $('[data-total]', root)
  if (now < full) { const [a, b] = [$('[data-now]', total), $('[data-was]', total)]; if (a) { a.textContent = money(now); b.textContent = money(full) } else total.innerHTML = priceTag({ was: money(full), now: money(now) }) } else total.textContent = money(full)
  $('[data-add]', root).disabled = need > 0
  $('[data-undo]', root).disabled = !past.length
}

// Steps: all of them beside the table, one at a time on a phone
function open(step) {
  root.dataset.at = step
  $$('[data-tab]', panel).forEach((t) => t.setAttribute('aria-pressed', t.dataset.tab === step))
}
$('[data-tabs]', panel).addEventListener('click', (e) => {
  const t = e.target.closest('[data-tab]')
  if (!t) return
  if (picked >= 0) select(-1)
  open(t.dataset.tab)
})

panel.addEventListener('submit', (e) => e.preventDefault())
panel.addEventListener('change', (e) => {
  const { name, value } = e.target
  if (name === 'base') {
    const word = D.nameOf(design)
    if (untouched({ ...design, pieces: design.pieces.filter((p) => !D.isLetter(p)) })) {
      const fresh = D.withMetal(D.starter(value), design.metal)
      set(word ? D.withName(fresh, word).design : fresh)
    } else {
      const { design: next, trimmed } = D.withBase(design, value)
      set(next)
      if (trimmed) note(T.make.trimmed(D.baseOf(value).name, D.baseOf(value).max, trimmed))
    }
  }
  if (name === 'metal') set(D.withMetal(design, value))
  if (name === 'letters') { const i = design.pieces.findIndex(D.isLetter); if (i >= 0) set(D.recoloured(design, i, value)) }
})
panel.addEventListener('click', (e) => {
  const tile = e.target.closest('.tile')
  if (!tile) return
  const id = tile.dataset.piece, colour = tile.dataset.colour || design.metal, name = D.pieceOf(id).name
  if (picked >= 0 && !D.isLetter(design.pieces[picked])) {
    const was = D.labelOf(design.pieces[picked])
    set({ ...design, pieces: design.pieces.map((p, i) => (i === picked ? { id, colour } : p)) }, { select: picked })
    return say(T.make.swappedPiece(was, name))
  }
  const next = D.withPiece(design, id, colour), b = D.baseOf(design.base)
  if (!next) return note(T.make.full(b.name, b.max))
  set(next.design)
  say(`${T.make.addedPiece(name)}. ${T.make.count(design.pieces.length, b.max)}`)
})

list.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) select(+b.dataset.i === picked ? -1 : +b.dataset.i) })
list.addEventListener('focusin', (e) => { if (picked < 0) neck.select(+e.target.dataset.i) })
list.addEventListener('focusout', () => { if (picked < 0) neck.select(-1) })
list.addEventListener('keydown', (e) => {
  const i = +(e.target.closest('[data-i]')?.dataset.i ?? -1)
  if (i < 0) return
  const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: design.pieces.length - 1 }[e.key]
  if (to !== undefined) {
    e.preventDefault()
    const b = $(`[data-i="${Math.min(design.pieces.length - 1, Math.max(0, to))}"]`, list)
    $$('[tabindex="0"]', list).forEach((x) => { x.tabIndex = -1 })
    b.tabIndex = 0
    b.focus({ preventScroll: true })
  } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); picked = i; act('remove') }
})
function act(what) {
  if (what === 'done') return select(-1)
  const label = D.labelOf(design.pieces[picked])
  if (what === 'remove') { set(D.without(design, picked)); return say(T.make.removedPiece(label)) }
  const next = D.moved(design, picked, what === 'later' ? 1 : -1)
  if (next) { set(next.design, { select: next.index }); say(T.make.movedPiece(label, next.index + 1)) }
}
edit.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b) act(b.dataset.do) })
root.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && picked >= 0) select(-1)
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && e.target !== nameInput) { e.preventDefault(); undo() }
})
function undo() {
  if (!past.length) return
  set(past.pop(), { remember: false })
  nameInput.value = D.nameOf(design).toLowerCase()
  nameField.tell('')
  say(T.make.undone)
}
$('[data-undo]', root).addEventListener('click', undo)
$('[data-over]', root).addEventListener('click', () => { set(D.starter(design.base)); nameInput.value = ''; note(T.make.restarted) })

// One line on the table: how to change a piece, and for a while whatever has to be said.
let noteTimer
function note(text, aloud = true) {
  clearTimeout(noteTimer)
  noteEl.textContent = text
  noteEl.classList.toggle('is-news', aloud)
  if (!aloud) return
  say(text)
  noteTimer = setTimeout(() => note(T.make.tapHint, false), 6000)
}

$('[data-add]', root).addEventListener('click', async (e) => {
  const b = e.currentTarget, code = D.encode(design)
  b.disabled = true
  if (picked >= 0) select(-1)
  const pic = await Promise.race([keepsake(design), new Promise((r) => setTimeout(r, 2000, null))])
  addLine({ slug: slug(), design: code, ...(pic ? { pic } : {}) })
  b.disabled = false
  b.textContent = T.product.added
  say(T.product.added)
  setTimeout(() => { b.textContent = T.product.add }, 2400)
  openDialog('bag')
})

// With the keyboard of a phone open, table and field share what is left of the window.
if (window.visualViewport && matchMedia('(pointer: coarse)').matches) {
  const fit = () => {
    const typing = document.activeElement === nameInput && visualViewport.height < innerHeight * 0.85
    root.classList.toggle('is-typing', typing)
    if (typing) { root.style.setProperty('--room', `${visualViewport.height}px`); scrollTo(0, 0) } else root.style.removeProperty('--room')
  }
  visualViewport.addEventListener('resize', fit)
  nameInput.addEventListener('blur', () => setTimeout(fit, 60))
}

// Somebody else's link is only looked at: her own saved strand is replaced with the first change, not before.
history.replaceState(null, '', address())
render()
if (q.get('base') || q.get('from') || q.get('d')) open('name')
if (import.meta.env.DEV || q.has('probe')) window.__make = { get neck() { return neck }, get design() { return design }, set, D }
