// What the forms for the shop and for the bead prices share: save when something changed, keep it when it could not be saved.
import { h } from './dom.js'
import { T } from './texts.js'
import { drafts } from './api.js'
import { saveBar, showErrors, toast } from './ui.js'
import { setGuard } from './main.js'

/**
 * read() -> plain object of what is in the fields; write(object) puts it back; check(values) -> { path: sentence };
 * send(values) saves and resolves; fields: { path: field }.
 */
export function savedForm({ key, cls, body, fields, read, write, check, send, said, onChange }) {
  let was = JSON.stringify(read()), wait
  const dirty = () => JSON.stringify(read()) !== was
  const bar = saveBar({ onSave: null, onDiscard: () => { write(JSON.parse(was)); for (const f of Object.values(fields)) f.error(''); drafts.drop(key); changed() } })
  const el = h('form', { class: cls, novalidate: true, oninput: () => changed(), onchange: () => changed(), onsubmit: async (e) => {
    e.preventDefault()
    if (bar.busy) return
    const v = read(), wrong = check(v)
    bar.say('')
    if (Object.keys(wrong).length) { showErrors(wrong, fields); return bar.say(T.errors.fix(Object.keys(wrong).length)) }
    bar.work(true)
    try {
      await send(v)
      // What was typed while it was being saved is still a change.
      const typed = JSON.stringify(read()) !== JSON.stringify(v) ? read() : null
      if (typed) { was = JSON.stringify(v) } else { write(null); was = JSON.stringify(read()); drafts.drop(key) }
      bar.work(false); changed(); toast(said, { label: T.nav.store, href: '/' })
      if (el.contains(document.activeElement) || document.activeElement === document.body) bar.el.closest('form').querySelector('h1')?.focus?.({ preventScroll: true })
    } catch (x) {
      if (x.code === undefined) console.error(x)
      bar.work(false)
      const rest = showErrors(x.fields || {}, fields), n = Object.keys(x.fields || {}).length
      bar.say(n ? [T.errors.fix(n), ...rest].join(' ') : x.code ? x.message : T.errors.server)
    }
  } }, body, bar.el)
  function changed() {
    const d = dirty()
    el.classList.toggle('is-changed', d); document.documentElement.classList.toggle('has-changes', d)
    if (!bar.busy) bar.say(d ? '' : '')
    onChange?.()
    clearTimeout(wait); wait = setTimeout(store, 250)
  }
  const store = () => { clearTimeout(wait); if (dirty()) drafts.set(key, { was, now: read() }); else drafts.drop(key) }
  const d = drafts.get(key)
  if (d && d.was === was) { write(d.now) } else if (d) drafts.drop(key)
  changed()
  addEventListener('pagehide', store)
  setGuard({ dirty, drop: () => { clearTimeout(wait); was = JSON.stringify(read()); drafts.drop(key) } })
  return { el, leave: () => { store(); removeEventListener('pagehide', store); document.documentElement.classList.remove('has-changes') } }
}
export const part = (title, text, ...kids) => h('section', { class: 'part' }, h('div', { class: 'part-head' }, h('h2', {}, title), text && h('p', { class: 'lead' }, text)), h('div', { class: 'part-in' }, kids))
