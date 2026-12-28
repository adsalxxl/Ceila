// What the forms for the shop and for the bead prices share: save when something changed, keep it when it could not be saved.
import { h } from './dom.js'
import { T } from './texts.js'
import { drafts } from './api.js'
import { saveBar, showErrors, toast } from './ui.js'
import { setGuard, goBack, redraw } from './main.js'

/**
 * read() -> plain object of what is in the fields; write(object) puts it back; check(values) -> { path: sentence };
 * send(values) saves and resolves; fields: { path: field }; said: the sentence after saving, or a function that gives one (then without the way to the store).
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
      bar.work(false); changed(); if (typeof said === 'function') toast(said()); else toast(said, { label: T.nav.store, href: '/' })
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

/**
 * A form for one thing that is made or changed and then left again (a coupon, a news). read() -> values, write(values) puts them back,
 * check(values) -> { path: sentence }, send(values) saves and answers with the thing, done(thing) says so.
 */
export function itemForm({ key, cls = '', title, body, aside, fields, read, write, check, send, done, back, onChange, extra, label, danger }) {
  let saved = false, wait
  const was = JSON.stringify(read()), dirty = () => !saved && JSON.stringify(read()) !== was
  const bar = saveBar({ label, extra }), note = h('div')
  const store = () => { clearTimeout(wait); if (saved) return; if (dirty()) drafts.set(key, { was, now: read() }); else drafts.drop(key) }
  const changed = () => { onChange?.(); bar.say(''); clearTimeout(wait); wait = setTimeout(store, 250) }
  const el = h('form', { class: `form ${cls}`, novalidate: true, oninput: changed, onchange: changed, onsubmit: async (e) => {
    e.preventDefault()
    if (bar.busy) return
    const v = read(), wrong = check(v), n = Object.keys(wrong).length
    if (n) { showErrors(wrong, fields); return bar.say(T.errors.fix(n)) }
    bar.work(true)
    try {
      const r = await send(v)
      saved = true; clearTimeout(wait); drafts.drop(key); goBack(back); done(r)
    } catch (x) {
      if (x.code === undefined) console.error(x)
      bar.work(false)
      const f = x.fields || {}, rest = showErrors(f, fields), c = Object.keys(f).length
      bar.say(c ? [T.errors.fix(c), ...rest].join(' ') : x.code ? x.message : T.errors.server)
    }
  } }, h('div', { class: 'form-main' }, h('h1', {}, title), note, body, danger), aside, bar.el)
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && e.target.matches('input:not([type=checkbox], [type=radio], [type=file])')) e.preventDefault() })
  const d = drafts.get(key)
  if (d && d.was === was) {
    write(d.now)
    note.replaceWith(h('div', { class: 'note' }, h('p', {}, T.product.draft), h('button', { class: 'link', type: 'button', onclick: () => { drafts.drop(key); saved = true; redraw() } }, T.product.draftNew)))
  } else if (d) drafts.drop(key)
  onChange?.()
  addEventListener('pagehide', store)
  setGuard({ dirty, drop: () => { saved = true; clearTimeout(wait); drafts.drop(key) } })
  return { el, changed, gone: () => { saved = true; clearTimeout(wait); drafts.drop(key); goBack(back) }, leave: () => { store(); removeEventListener('pagehide', store) } }
}
