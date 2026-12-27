// Coupons: a code, what it takes off, and a sentence that says it back.
import { h, fill, icon } from '../dom.js'
import { T } from '../texts.js'
import { api, shop, load } from '../api.js'
import { toast, failed, ask, menu, empty, field, tick, picks, dayField } from '../ui.js'
import { itemForm } from '../form.js'
import { money, readPrice, writePrice, readCount, sign, signFirst } from '../format.js'
import { today, daysFrom, dayText } from '../when.js'
import { go } from '../main.js'

const C = T.coupons
/** "10% off orders of $30 or more, until 31 January" */
export function couponWords(c) {
  const from = c.from && daysFrom(today(), c.from) > 0
  const what = c.kind === 'free-shipping' ? C.freeShipping : C.off(c.kind === 'percent' ? `${c.value}%` : money(c.value))
  return [what + (c.least ? (c.kind === 'free-shipping' ? C.leastFree : C.least)(money(c.least)) : ''), from && C.from(dayText(c.from)), c.until && C.until(dayText(c.until)), c.times && C.times(c.times)].filter(Boolean).join(', ')
}
export const runMark = (s, words = C.states) => h('span', { class: `state is-${s}` }, words[s])
const copy = (code) => navigator.clipboard.writeText(code).then(() => toast(C.copied(code)), failed)

export async function couponsScreen() {
  const [got] = await Promise.all([api('GET', '/coupons'), shop.settings ? null : load('settings')])
  let all = got.coupons
  const list = h('ul', { class: 'rows' }), none = h('div'), add = h('a', { class: 'btn add-btn', href: '#/coupons/new' }, icon('plus', 22), C.add)
  const again = async () => { all = (await api('GET', '/coupons')).coupons; paint() }
  const change = async (c, body, said, undo) => { try { await api('PATCH', `/coupons/${c.id}`, body); await again(); toast(said, undo && { label: T.common.undo, action: () => change(c, undo, T.common.undone) }) } catch (e) { failed(e) } }
  async function more(c, near) {
    const did = await menu(C.menu(c.code), h('div', { class: 'menu-head' }, h('b', { dir: 'auto' }, c.code)), [
      { href: `#/coupons/${c.id}`, icon: 'pen', text: C.edit }, { id: 'copy', icon: 'copy', text: C.copy }, { id: 'on', icon: c.on ? 'hidden' : 'eye', text: c.on ? C.switchOff : C.switchOn }, { id: 'delete', icon: 'bin', text: T.common.delete, danger: true }], near)
    if (did === 'copy') copy(c.code)
    if (did === 'on') change(c, { on: !c.on }, c.on ? C.isOff(c.code) : C.isOn(c.code), { on: c.on })
    if (did === 'delete') removeCoupon(c, again)
  }
  function paint() {
    fill(list, all.map((c) => { const btn = h('button', { class: 'round row-more', type: 'button', 'aria-label': C.menu(c.code), 'aria-haspopup': 'dialog', onclick: () => more(c, btn) }, icon('more'))
      return h('li', { class: `row is-coupon${['runs', 'waits'].includes(c.state) ? '' : ' is-off'}` }, h('span', { class: 'row-text' }, h('a', { class: 'row-name code', href: `#/coupons/${c.id}`, dir: 'auto' }, c.code), h('span', { class: 'coupon-says' }, couponWords(c)), h('span', { class: 'row-sub' }, runMark(c.state), h('span', {}, C.used(c.used)))),
        h('button', { class: 'round do-copy', type: 'button', 'aria-label': C.copyThis(c.code), onclick: () => copy(c.code) }, icon('copy', 22)), btn) }))
    list.hidden = add.hidden = !all.length
    fill(none, !all.length && empty({ title: C.none, text: C.noneText, action: h('a', { class: 'btn', href: '#/coupons/new' }, icon('plus', 22), C.add) }))
  }
  paint()
  return { title: C.title, back: '#/more', backText: T.nav.more, node: h('div', { class: 'list-screen is-narrow' }, h('div', { class: 'head-line' }, h('h1', {}, C.title), add), list, none) }
}
async function removeCoupon(c, after) {
  if (!await ask({ title: C.ask(c.code), text: C.askText, yes: C.askYes, danger: true })) return false
  try { await api('DELETE', `/coupons/${c.id}`) } catch (e) { failed(e); return false }
  await after?.(); toast(C.isDeleted(c.code)); return true
}

const WORDS = ['PEARL', 'CHERRY', 'RIBBON', 'BOW', 'CHARM', 'ROSE', 'SATIN']
const made = () => { const n = crypto.getRandomValues(new Uint32Array(2)); return WORDS[n[0] % WORDS.length] + String(100 + (n[1] % 900)) }

export async function couponScreen({ id }) {
  const isNew = id === 'new'
  const [got] = await Promise.all([isNew ? null : api('GET', '/coupons'), load('settings')])
  const c = isNew ? { code: '', kind: 'percent', value: null, least: null, from: null, until: null, times: null, on: true } : got.coupons.find((x) => String(x.id) === id)
  if (!c) throw Object.assign(new Error(), { code: 'not_found', status: 404 })
  const price = () => (signFirst() ? { before: sign() } : { after: sign() })
  const code = field({ label: C.code, hint: C.codeHint, value: c.code, max: 24, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', cls: 'is-code' })
  code.input.addEventListener('input', () => { const { selectionStart: a } = code.input, v = code.value.toUpperCase().replace(/\s/g, ''); if (v !== code.value) { code.value = v; code.input.setSelectionRange(a, a) } })
  const make = h('button', { class: 'tool', type: 'button', onclick: () => { code.value = made(); code.error(''); form.changed() } }, icon('spark', 20), C.make)
  code.input.after(make); code.el.classList.add('has-make')
  const kind = picks({ label: C.kind, options: [['percent', C.kinds.percent], ['amount', C.kinds.amount], ['free-shipping', C.kinds.shipping]], value: c.kind, onchange: () => form.changed() })
  const percent = field({ label: T.sale.percentOff, value: c.kind === 'percent' && c.value ? String(c.value) : '', latin: true, inputmode: 'numeric', max: 3, autocomplete: 'off', after: '%', cls: 'is-price' })
  const amount = field({ label: T.sale.percentOff, value: c.kind === 'amount' ? writePrice(c.value) : '', latin: true, inputmode: 'decimal', autocomplete: 'off', cls: 'is-price', ...price() })
  const least = field({ label: C.leastLabel, hint: C.leastHint, value: c.least ? writePrice(c.least) : '', latin: true, inputmode: 'decimal', autocomplete: 'off', cls: 'is-price', ...price() })
  const from = dayField({ label: C.fromLabel, value: c.from }), until = dayField({ label: C.untilLabel, value: c.until })
  const times = field({ label: C.timesLabel, hint: C.timesHint, value: c.times ? String(c.times) : '', latin: true, inputmode: 'numeric', max: 5, autocomplete: 'off', cls: 'is-count' })
  const on = tick({ label: C.on, hint: C.onHint, checked: c.on })
  const says = h('p', { class: 'coupon-back', role: 'status' })
  const values = (v) => ({ code: v.code.trim(), kind: v.kind, value: v.kind === 'percent' ? readCount(v.percent) : v.kind === 'amount' ? readPrice(v.amount) : null, least: v.least.trim() ? readPrice(v.least) : null, from: v.from || null, until: v.until || null, times: v.times.trim() ? readCount(v.times) : null, on: v.on })
  const read = () => ({ code: code.value, kind: kind.value, percent: percent.value, amount: amount.value, least: least.value, from: from.value, until: until.value, times: times.value, on: on.input.checked })
  const form = itemForm({
    key: `coupon-${id}`, cls: 'is-coupon-form', title: isNew ? C.newTitle : C.editTitle, back: '#/coupons', label: isNew ? C.go : T.common.save,
    fields: { code, value: { el: percent.el, get input() { return (kind.value === 'amount' ? amount : percent).input }, error: (t) => (kind.value === 'amount' ? amount : percent).error(t) }, least, from, until, times },
    body: [code.el, h('div', { class: 'field-row' }, h('span', { class: 'label' }, C.kind), kind.el), percent.el, amount.el, h('div', { class: 'says-box' }, says), h('h2', { class: 'form-h2' }, C.limits), least.el, h('div', { class: 'days-pair' }, from.el, until.el), times.el, on.el],
    danger: !isNew && h('div', { class: 'danger-line' }, h('button', { class: 'tool is-danger', type: 'button', onclick: () => removeCoupon(c, () => form.gone()) }, icon('bin', 20), C.askYes)),
    read, write: (v) => { code.value = v.code; kind.value = v.kind; percent.value = v.percent; amount.value = v.amount; least.value = v.least; from.value = v.from; until.value = v.until; times.value = v.times; on.input.checked = v.on },
    onChange: () => {
      percent.el.hidden = kind.value !== 'percent'; amount.el.hidden = kind.value !== 'amount'
      const v = values(read()), whole = v.kind === 'free-shipping' || v.value > 0
      fill(says, whole ? [v.code && [h('b', { dir: 'auto' }, v.code), ': '], couponWords({ ...v, least: v.least || 0, times: v.times || 0 }), '.'] : C.saysLater)
    },
    check: (raw) => { const v = values(raw), w = {}
      if (!v.code) w.code = C.needCode; else if (!/^[A-Z0-9_-]{3,24}$/.test(v.code)) w.code = C.shortCode
      if (v.kind === 'percent' && !(v.value >= 1 && v.value <= 100)) w.value = C.needPercent
      if (v.kind === 'amount' && !v.value) w.value = C.needAmount
      if (raw.least.trim() && v.least === null) w.least = C.needAmount
      if (raw.times.trim() && !(v.times > 0)) w.times = T.stock.wrong
      if (v.from && v.until && v.until < v.from) w.until = C.order
      return w },
    send: (raw) => { const v = values(raw); return isNew ? api('POST', '/coupons', v) : api('PATCH', `/coupons/${c.id}`, v) },
    done: (r) => toast(isNew ? C.isMade(r.code) : T.common.saved, { label: C.copy, action: () => copy(r.code) }),
  })
  return { title: isNew ? C.newTitle : c.code, node: form.el, back: '#/coupons', backText: C.title, form: true, leave: form.leave }
}
