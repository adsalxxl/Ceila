// Writing down a sale made somewhere else: product, how many, price, day. A few taps.
import { h, fill, icon } from '../dom.js'
import { T } from '../texts.js'
import { api, shop, load, drafts } from '../api.js'
import { toast, field, tick, picks, dayField, stepper, saveBar, showErrors } from '../ui.js'
import { money, readPrice, writePrice, sign, signFirst } from '../format.js'
import { today, shiftDay } from '../when.js'
import { setGuard, goBack } from '../main.js'
import { pickProducts } from '../pick.js'
import { picture } from './products.js'
import { freshOrder } from './orders.js'

const S = T.sold, KEY = 'sold'

export async function soldScreen() {
  await Promise.all([load('products'), shop.settings ? null : load('settings')])
  const days = [['today', T.when.today], ['yesterday', T.when.yesterday], ['other', S.otherDay]]
  let lines = [], saved = false, n = 0 // { key, productId | text, qty, price (as typed) }
  const list = h('ul', { class: 'sold-lines' }), total = h('p', { class: 'sold-total', role: 'status' })
  const productOf = (l) => shop.products.find((p) => p.id === l.productId)
  const need = h('p', { class: 'wrong', role: 'alert' })

  async function choose() {
    const got = await pickProducts({ title: S.product, also: { id: 'other', text: S.other }, skip: lines.map((l) => l.productId).filter(Boolean) })
    if (!got) return
    const p = got[0] !== 'other' && shop.products.find((x) => x.id === got[0])
    lines.push(p ? { key: ++n, productId: p.id, qty: 1, price: writePrice(p.now ?? p.price) } : { key: ++n, text: '', qty: 1, price: '' })
    paint(); changed()
    const last = list.lastElementChild; (p ? last.querySelector('.stepper button:last-child') : last.querySelector('input'))?.focus({ preventScroll: true })
  }
  const F = {}
  function paint() {
    need.replaceChildren()
    for (const k of Object.keys(F)) if (k !== 'day') delete F[k]
    fill(list, lines.map((l, i) => {
      const p = productOf(l), name = p?.name || S.otherName
      const price = F[`lines.${i}.price`] = field({ label: S.price, value: l.price, latin: true, inputmode: 'decimal', autocomplete: 'off', cls: 'is-price', 'aria-label': S.priceOf(name), ...(signFirst() ? { before: sign() } : { after: sign() }) })
      price.input.addEventListener('input', () => { l.price = price.value; changed() })
      const text = !p && (F[`lines.${i}.text`] = field({ label: S.otherName, value: l.text, max: 80, autocomplete: 'off', autocapitalize: 'sentences' }))
      if (text) text.input.addEventListener('input', () => { l.text = text.value; changed() })
      return h('li', { class: 'sold-line' }, h('div', { class: 'sold-what' }, p ? [picture(p), h('b', { dir: 'auto' }, p.name)] : text.el, h('button', { class: 'round', type: 'button', 'aria-label': S.remove(name), onclick: () => { lines = lines.filter((x) => x !== l); paint(); changed() } }, icon('close', 20))),
        h('div', { class: 'sold-how' }, h('div', { class: 'field-row' }, h('span', { class: 'label', 'aria-hidden': 'true' }, S.howMany), stepper({ label: S.qty(name), value: l.qty, onchange: (q) => { l.qty = q; changed() } }).el), price.el))
    }))
    list.hidden = !lines.length
    fill(add, icon(lines.length ? 'plus' : 'search', 20), lines.length ? S.another : S.choose)
    add.classList.toggle('is-first', !lines.length)
  }
  const add = h('button', { class: 'btn is-quiet sold-add', type: 'button', onclick: choose })
  const other = F.day = dayField({ label: S.theDay, value: '' })
  const when = picks({ label: S.day, options: days, value: 'today', onchange: () => { other.el.hidden = when.value !== 'other'; if (when.value === 'other') other.input.focus(); changed() } })
  other.el.hidden = true
  const paid = tick({ label: S.paid, checked: true, onchange: () => changed() })
  const name = field({ label: S.name, hint: S.nameHint, max: 80, autocomplete: 'off' }), email = field({ label: S.email, hint: S.emailHint, type: 'email', inputmode: 'email', autocapitalize: 'none', max: 254, autocomplete: 'off', dir: 'ltr' }), phone = field({ label: S.phone, latin: true, type: 'tel', inputmode: 'tel', max: 40, autocomplete: 'off' }), note = field({ label: S.note, rows: 2, max: 1000 })
  const more = h('details', { class: 'more' }, h('summary', {}, h('span', { class: 'more-title' }, S.more), icon('down', 22)), h('div', { class: 'more-in' }, name.el, email.el, phone.el, note.el))

  const day = () => (when.value === 'today' ? today() : when.value === 'yesterday' ? shiftDay(today(), -1) : other.value)
  const dirty = () => !saved && (lines.length > 0 || !!(name.value || email.value || phone.value || note.value))
  const store = () => { if (saved) return; if (dirty()) drafts.set(KEY, { lines, when: when.value, day: other.value, paid: paid.input.checked, name: name.value, email: email.value, phone: phone.value, note: note.value }); else drafts.drop(KEY) }
  function changed() {
    const sum = lines.reduce((t, l) => t + (readPrice(l.price) || 0) * l.qty, 0)
    fill(total, lines.length > 0 && [S.total, ' ', h('b', {}, money(Math.round(sum * 100) / 100))]); bar.say(''); store()
  }
  const bar = saveBar({ label: S.go })
  let key = crypto.randomUUID?.() || String(Math.random()).slice(2)
  const form = h('form', { class: 'form sold', novalidate: true, oninput: () => changed(), onsubmit: async (e) => {
    e.preventDefault()
    if (bar.busy) return
    if (!lines.length) { fill(need, icon('alert', 18), h('span', {}, S.need)); return add.focus() }
    const wrong = {}
    lines.forEach((l, i) => { if (!l.productId && !l.text.trim()) wrong[`lines.${i}.text`] = S.needName; if (readPrice(l.price) === null) wrong[`lines.${i}.price`] = S.needPrice })
    if (!day()) wrong.day = S.needDay; else if (day() > today()) wrong.day = S.future
    if (Object.keys(wrong).length) { showErrors(wrong, F); return bar.say(T.errors.fix(Object.keys(wrong).length)) }
    bar.work(true)
    try {
      const o = await api('POST', '/orders', { key, lines: lines.map((l) => ({ ...(l.productId ? { productId: l.productId } : { text: l.text.trim() }), qty: l.qty, price: readPrice(l.price) })), name: name.value.trim(), email: email.value.trim(), phone: phone.value.trim(), address: '', note: '', ownNote: note.value.trim(), day: day(), state: 'done', paid: paid.input.checked })
      saved = true; drafts.drop(KEY); shop.products = null; freshOrder(o.number); goBack('#/orders'); toast(S.done, { label: S.see, action: () => { location.hash = `#/orders/${o.number}` } })
    } catch (x) {
      if (x.code === undefined) console.error(x)
      bar.work(false)
      const f = x.fields || {}, rest = showErrors(f, { ...F, name, email, phone, note }), c = Object.keys(f).length
      bar.say(c ? [T.errors.fix(c), ...rest].join(' ') : x.code ? x.message : T.errors.server)
    }
  } }, h('div', { class: 'form-main' }, h('div', {}, h('h1', {}, S.title), h('p', { class: 'lead' }, S.text)), list, h('div', { class: 'field-row' }, add, need), total,
    h('div', { class: 'field-row' }, h('span', { class: 'label' }, S.day), when.el, other.el), paid.el, more), bar.el)

  const d = drafts.get(KEY)
  if (d) {
    lines = (d.lines || []).filter((l) => !l.productId || shop.products.some((p) => p.id === l.productId)).map((l) => ({ ...l, key: ++n }))
    when.value = d.when || 'today'; other.value = d.day || ''; other.el.hidden = when.value !== 'other'; paid.input.checked = d.paid !== false
    name.value = d.name || ''; email.value = d.email || ''; phone.value = d.phone || ''; note.value = d.note || ''; more.open = !!(d.name || d.email || d.phone || d.note)
  }
  paint(); changed()
  setGuard({ dirty, drop: () => { saved = true; drafts.drop(KEY) } })
  return { title: S.title, node: form, back: '#/orders', backText: T.nav.orders, form: true, leave: store }
}
