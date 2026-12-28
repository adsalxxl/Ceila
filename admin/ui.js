// The parts every screen is made of.
import { h, add, fill, icon, uid, wide, calm } from './dom.js'
import { T } from './texts.js'
import { digits } from './format.js'

/* Messages */
let timer
export function toast(text, { action, label, href, error = false, stay = 0 } = {}) {
  const box = document.getElementById('toasts')
  clearTimeout(timer)
  const close = () => { clearTimeout(timer); t.remove() }
  const t = h('div', { class: `toast${error ? ' is-error' : ''}` },
    error && icon('alert', 22), h('p', {}, text),
    href && h('a', { class: 'toast-do', href, target: '_blank', rel: 'noopener' }, label, h('span', { class: 'sr' }, ' ' + T.common.newTab)),
    action && h('button', { class: 'toast-do', type: 'button', onclick: () => { close(); action() } }, label),
    h('button', { class: 'round', type: 'button', 'aria-label': T.common.close, onclick: close }, icon('close', 20)))
  fill(box, t)
  // Stays while somebody is on it, and longer when there is something to do.
  const wait = () => { clearTimeout(timer); timer = setTimeout(close, stay || (action || href || error ? 12000 : 5000)) }
  t.addEventListener('pointerenter', () => clearTimeout(timer)); t.addEventListener('pointerleave', wait)
  t.addEventListener('focusin', () => clearTimeout(timer)); t.addEventListener('focusout', wait)
  wait()
  return close
}
export const clearToast = () => document.getElementById('toasts').replaceChildren()
export const failed = (e) => { if (e?.code === undefined) console.error(e); toast(e?.code === 'offline' ? T.errors.offlineAction : e?.code ? e.message : T.errors.server, { error: true }) }

/* Dialogs. Resolves with what the pressed button says, null when it was closed. */
export function openDialog(cls, build, { label, locked = false, near } = {}) {
  return new Promise((done) => {
    let result = null
    const back = document.activeElement
    const d = h('dialog', { class: cls, 'aria-label': label })
    const close = (v = null) => { result = v; d.close() }
    add(d, build(close, d))
    d.addEventListener('cancel', (e) => { if (locked) e.preventDefault() })
    if (locked) d.addEventListener('keydown', (e) => { if (e.key === 'Escape') e.preventDefault() })
    // A press beside it closes it, if the finger also went down there.
    let outside = false
    d.addEventListener('pointerdown', (e) => { outside = e.target === d })
    d.addEventListener('click', (e) => { if (!locked && outside && e.target === d) close() })
    d.addEventListener('close', () => { if (d.isConnected) { d.remove(); if (back?.isConnected) back.focus({ preventScroll: true }); done(result) } })
    document.body.append(d)
    d.showModal()
    if (near && wide()) {
      const r = near.getBoundingClientRect(), b = d.getBoundingClientRect()
      d.style.top = `${Math.max(12, Math.min(r.bottom + 6, innerHeight - b.height - 12))}px`
      d.style.left = `${Math.max(12, Math.min(r.right - b.width, innerWidth - b.width - 12))}px`
      d.classList.add('is-near')
    }
  })
}
export const ask = ({ title, text, yes, no = T.common.cancel, danger = false }) => openDialog('sheet ask', (close) => [
  h('h2', {}, title), text && h('p', {}, text),
  h('div', { class: 'ask-do' }, h('button', { class: 'btn is-quiet', type: 'button', autofocus: true, onclick: () => close(false) }, no), yes && h('button', { class: `btn${danger ? ' is-danger' : ''}`, type: 'button', onclick: () => close(true) }, yes)),
], { label: title })
/** A list of things to do with something: from below on a phone, beside the button on a computer. */
export const menu = (label, head, items, near) => openDialog('sheet menu', (close) => [
  head, h('ul', {}, items.filter(Boolean).map((i) => h('li', {}, i.href
    ? h('a', { href: i.href, target: i.out ? '_blank' : null, rel: i.out ? 'noopener' : null, onclick: () => close(null) }, icon(i.icon), i.text)
    : h('button', { type: 'button', class: i.danger ? 'is-danger' : null, onclick: () => close(i.id) }, icon(i.icon), i.text)))),
  h('button', { class: 'btn is-quiet menu-close', type: 'button', onclick: () => close() }, T.common.close),
], { label, near })

/* Fields */
/** Arabic and Persian digits become 0 to 9 while they are typed, the cursor stays where it is. */
function toLatin(input) {
  const now = digits(input.value)
  if (now === input.value) return
  const { selectionStart: a, selectionEnd: b } = input
  input.value = now; input.setSelectionRange(a, b)
}
/** One labelled field: { el, input, error(text), value }. */
export function field({ label, hint, type = 'text', value = '', rows, before, after, cls = '', id = uid(), max, counter, latin, ...rest }) {
  const hid = `${id}-hint`, eid = `${id}-error`
  if (latin) rest.dir = 'ltr'
  const input = rows ? h('textarea', { id, rows, dir: 'auto', maxlength: max, ...rest }) : h('input', { id, type, dir: 'auto', maxlength: max, ...rest })
  input.value = value
  const err = h('p', { class: 'wrong', id: eid }), tip = hint && h('p', { class: 'hint', id: hid }, hint)
  const left = counter && h('span', { class: 'left', 'aria-hidden': 'true' })
  const count = () => { if (left) { const n = max - input.value.length; left.textContent = T.product.left(n); left.classList.toggle('is-low', n <= 10) } }
  const el = h('div', { class: `field-row ${cls}` },
    h('div', { class: 'label-line' }, h('label', { for: id }, label), left),
    before || after ? h('div', { class: 'affix' }, before && h('span', { class: 'affix-sign', 'aria-hidden': 'true' }, before), input, after && h('span', { class: 'affix-sign', 'aria-hidden': 'true' }, after)) : input, err, tip)
  const describe = (on) => { const d = [on && eid, hint && hid].filter(Boolean).join(' '); if (d) input.setAttribute('aria-describedby', d); else input.removeAttribute('aria-describedby') }
  describe(false); count()
  const f = {
    el, input, count,
    get value() { return input.value },
    set value(v) { input.value = v; count() },
    error(text) {
      if (text) fill(err, icon('alert', 18), h('span', {}, text)); else err.replaceChildren()
      if (text) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid')
      describe(!!text)
    },
  }
  input.addEventListener('input', () => { if (latin) toLatin(input); count(); f.error('') })
  return f
}
/** A box to tick with a sentence: { el, input }. */
export function tick({ label, hint, checked, onchange, type = 'checkbox', name, value }) {
  const id = uid('tick'), input = h('input', { class: type === 'checkbox' ? 'switch' : null, type, id, name, value, checked: !!checked, onchange, role: type === 'checkbox' ? 'switch' : null, 'aria-describedby': hint ? `${id}-hint` : null })
  const tip = h('span', { class: 'hint', id: `${id}-hint` }, hint)
  return { el: h('label', { class: `tick is-${type}` }, input, h('span', { class: 'tick-text' }, h('span', {}, label), hint !== undefined && tip)), input, tip }
}
export function choose({ label, options, value = '', onchange, cls = '', hideLabel = false, id = uid('sel') }) {
  const select = h('select', { id, onchange }), eid = `${id}-error`, err = h('p', { class: 'wrong', id: eid })
  const set = (list, v) => { fill(select, list.map((o) => (o.group ? h('optgroup', { label: o.group }, o.options.map(([k, t]) => h('option', { value: k }, t))) : h('option', { value: o[0], disabled: o[2] === 'off' }, o[1])))); select.value = v }
  set(options, value)
  return {
    el: h('div', { class: `field-row ${cls}` }, h('div', { class: hideLabel ? 'sr' : 'label-line' }, h('label', { for: id }, label)), h('div', { class: 'select' }, select), err),
    select, set, input: select,
    error(text) { if (text) { fill(err, icon('alert', 18), h('span', {}, text)); select.setAttribute('aria-invalid', 'true'); select.setAttribute('aria-describedby', eid) } else { err.replaceChildren(); select.removeAttribute('aria-invalid'); select.removeAttribute('aria-describedby') } },
  }
}

/** A few choices side by side, one of them chosen: [[id, text, count?]]. */
export function picks({ label, options, value, onchange, cls = '' }) {
  const el = h('div', { class: `picks ${cls}`, role: 'group', 'aria-label': label })
  let list = options, now = value
  const paint = () => {
    const at = el.contains(document.activeElement) ? document.activeElement.dataset.id : null
    fill(el, list.map(([id, text, count]) => h('button', { class: 'chip pick-one', type: 'button', data: { id }, 'aria-pressed': id === now, onclick: () => { if (id === now) return; now = id; paint(); onchange?.(id) } }, text, count > 0 && h('span', { class: 'pick-n' }, String(count)))))
    if (at !== null) el.querySelector(`[data-id="${CSS.escape(at)}"]`)?.focus({ preventScroll: true })
  }
  paint()
  return { el, input: el, error() {}, get value() { return now }, set value(v) { now = v; paint() }, set(o, v = now) { list = o; now = v; paint() } }
}
/** Less and more around a number that can be typed. onchange(number) */
export function stepper({ label, value = 1, min = 1, max = 9999, onchange }) {
  let now = value
  const input = h('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', dir: 'ltr', 'aria-label': label, value: String(value), maxlength: 5, onfocus: () => input.select(), oninput: () => { toLatin(input); const n = Number(input.value); if (input.value && Number.isInteger(n) && n >= min && n <= max) { now = n; onchange?.(n); lock() } }, onblur: () => { input.value = String(now) } })
  const by = (n) => { now = Math.min(max, Math.max(min, now + n)); input.value = String(now); lock(); onchange?.(now) }
  const less = h('button', { class: 'round', type: 'button', 'aria-label': T.common.less(label), onclick: () => by(-1) }, icon('minus', 20)), more = h('button', { class: 'round', type: 'button', 'aria-label': T.common.plus(label), onclick: () => by(1) }, icon('plus', 20))
  const lock = () => { less.disabled = now <= min; more.disabled = now >= max }
  lock()
  return { el: h('span', { class: 'stepper' }, less, input, more), input, get value() { return now } }
}
/** A day, or none. */
export function dayField({ label, hint, value, min, cls = '' }) {
  const f = field({ label, hint, type: 'date', value: value || '', min, cls: `is-day ${cls}` })
  f.input.removeAttribute('dir')
  return f
}

/** Puts the sentences to their fields, moves to the first one. `fields`: { key: field }. Returns what found no field. */
export function showErrors(errors, fields) {
  const rest = []
  let first
  for (const [k, f] of Object.entries(fields)) f.error(errors[k] || '')
  for (const [k, text] of Object.entries(errors)) if (!fields[k]) rest.push(text)
  for (const [k, f] of Object.entries(fields)) if (errors[k] && !first) first = f
  if (first) {
    first.input.closest('details')?.setAttribute('open', '')
    first.input.focus({ preventScroll: true })
    ;(first.el || first.input).scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' })
  }
  return rest
}

/** Save at the lower edge, always in view, with the message that belongs to it. */
export function saveBar({ label = T.common.save, onSave, extra, onDiscard }) {
  const note = h('p', { class: 'save-note', role: 'alert' })
  const text = h('span', {}, label), save = h('button', { class: 'btn', type: 'submit' }, text)
  const discard = onDiscard && h('button', { class: 'btn is-quiet', type: 'button', onclick: onDiscard }, T.common.discard)
  const el = h('div', { class: 'save-bar' }, note, h('div', { class: 'save-do' }, extra, discard, save))
  let busy = false
  return {
    el, save,
    get busy() { return busy },
    say(t, error = true) { if (t) fill(note, error && icon('alert', 20), h('span', {}, t)); else note.replaceChildren(); note.classList.toggle('is-error', !!t && error) },
    work(on, t) { busy = on; save.setAttribute('aria-disabled', on); save.classList.toggle('is-busy', on); text.textContent = on ? t || T.common.saving : label },
  }
}

export const skeleton = (n = 6) => h('div', { class: 'bones', 'aria-busy': 'true' }, h('span', { class: 'sr' }, T.common.loading), Array.from({ length: n }, () => h('div', { class: 'bone' }, h('i'), h('div', {}, h('b'), h('b')))))
export function empty({ title, text, action }) { return h('div', { class: 'empty' }, h('h2', {}, title), h('p', {}, text), action) }
export const storeLink = (href = '/', text = T.nav.store, cls = 'store-link') => h('a', { class: cls, href, target: '_blank', rel: 'noopener' }, text, icon('out', 18), h('span', { class: 'sr' }, ' ' + T.common.newTab))

/**
 * Dragging things to another place, in a list or a grid, with mouse, pen or finger.
 * handle: what starts it (null: the thing itself, with a finger after a short hold). onDrop(ids) is called when the order changed.
 */
export function sortable(box, { item, handle = null, onDrop, onStart }) {
  let d = null
  const ids = () => [...box.querySelectorAll(item)].map((e) => e.dataset.id)
  const pose = () => { d.el.style.translate = '0 0'; const r = d.el.getBoundingClientRect(); d.el.style.translate = `${d.x - d.gx - r.left}px ${d.y - d.gy - r.top}px` }
  const glide = (els, change) => {
    const was = els.map((e) => e.getBoundingClientRect()); change()
    if (!calm()) els.forEach((e, i) => { const now = e.getBoundingClientRect(), x = was[i].left - now.left, y = was[i].top - now.top; if (x || y) e.animate([{ translate: `${x}px ${y}px` }, { translate: '0 0' }], { duration: 180, easing: 'cubic-bezier(.2,.8,.2,1)' }) })
  }
  const place = () => {
    const all = [...box.querySelectorAll(item)], at = all.indexOf(d.el)
    const over = all.findIndex((e, i) => { if (i === at) return false; const r = e.getBoundingClientRect(); return d.x > r.left && d.x < r.right && d.y > r.top && d.y < r.bottom && !e.getAnimations().length })
    if (over < 0) return
    const passed = over > at ? all.slice(at + 1, over + 1) : all.slice(over, at)
    glide(passed, () => { if (over > at) d.el.before(...passed); else d.el.after(...passed) })
  }
  const step = () => {
    if (!d?.on) return
    const edge = 90, low = innerHeight - edge
    const by = d.y < edge ? (d.y - edge) / 6 : d.y > low ? (d.y - low) / 6 : 0
    if (by) scrollBy(0, by)
    pose(); place(); pose()
    d.frame = requestAnimationFrame(step)
  }
  const begin = () => {
    d.on = true; d.before = ids().join()
    const r = d.el.getBoundingClientRect(); d.gx = d.x - r.left; d.gy = d.y - r.top
    d.el.classList.add('is-dragged'); box.classList.add('is-sorting'); document.documentElement.classList.add('is-dragging')
    if (d.touch) navigator.vibrate?.(12)
    onStart?.(d.el)
    d.frame = requestAnimationFrame(step)
  }
  const end = (e) => {
    if (!d || (e && e.pointerId !== d.id)) return
    clearTimeout(d.hold); cancelAnimationFrame(d.frame)
    for (const [t, f] of LISTEN) removeEventListener(t, f)
    const was = d; d = null
    if (!was.on) return
    was.el.classList.remove('is-dragged'); box.classList.remove('is-sorting'); document.documentElement.classList.remove('is-dragging')
    const from = was.el.style.translate; was.el.style.translate = ''
    if (!calm() && from) was.el.animate([{ translate: from }, { translate: '0 0' }], { duration: 160, easing: 'ease-out' })
    // The click that ends a drag opens nothing.
    const eat = (x) => { x.stopPropagation(); x.preventDefault() }
    box.addEventListener('click', eat, { capture: true, once: true }); setTimeout(() => box.removeEventListener('click', eat, { capture: true }), 60)
    if (ids().join() !== was.before) onDrop(ids(), was.el)
  }
  const move = (e) => {
    if (!d || e.pointerId !== d.id) return
    const far = Math.hypot(e.clientX - d.x0, e.clientY - d.y0)
    d.x = e.clientX; d.y = e.clientY
    if (!d.on) { if (d.hold) { if (far > 10) end() } else if (far > 5) begin() }
  }
  const LISTEN = [['pointermove', move], ['pointerup', end], ['pointercancel', end]]
  box.addEventListener('pointerdown', (e) => {
    const el = e.target.closest(item)
    if (d || !el || !box.contains(el) || e.button || (handle && !e.target.closest(handle)) || (!handle && e.target.closest('[data-still]'))) return
    d = { el, id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, touch: e.pointerType === 'touch' }
    for (const [t, f] of LISTEN) addEventListener(t, f)
    if (handle) { e.preventDefault(); begin() } else if (d.touch) d.hold = setTimeout(() => { if (d) { d.hold = 0; begin() } }, 280)
  })
  box.addEventListener('touchmove', (e) => { if (d?.on) e.preventDefault() }, { passive: false })
  box.addEventListener('contextmenu', (e) => { if (d) e.preventDefault() })
  box.addEventListener('dragstart', (e) => e.preventDefault())
}
