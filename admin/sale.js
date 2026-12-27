// A sale on a product: percentage or new price, a last day if she likes, and what shoppers then pay. For the form, the list and several at once.
import { h, fill } from './dom.js'
import { T } from './texts.js'
import { picks, field, dayField, openDialog } from './ui.js'
import { money, readPrice, writePrice, withSale, sign, signFirst, digits } from './format.js'
import { today, daysFrom, dayText } from './when.js'

const S = T.sale
export const saleRuns = (sale) => !!sale && (!sale.until || daysFrom(today(), sale.until) >= 0)
/** price(): the price now, null while there is none; strand(): the price follows the beads; many: for several products. */
export function saleField({ sale, price, strand = () => false, many = 0, onChange }) {
  const kind = picks({ label: S.how, options: [['percent', S.percent], ['price', S.price]], value: sale?.kind || 'percent', onchange: () => { paint(); onChange?.() } })
  const percent = field({ label: S.percentOff, value: sale?.kind === 'percent' ? String(sale.value) : '', latin: true, inputmode: 'numeric', max: 3, autocomplete: 'off', after: '%', cls: 'is-price' })
  const now = field({ label: S.newPrice, value: sale?.kind === 'price' ? writePrice(sale.value) : '', latin: true, inputmode: 'decimal', autocomplete: 'off', cls: 'is-price', ...(signFirst() ? { before: sign() } : { after: sign() }) })
  const until = dayField({ label: S.until, hint: S.untilHint, value: sale?.until, min: today() })
  const says = h('p', { class: 'sale-says', role: 'status' })
  const quick = h('div', { class: 'offers' }, [10, 15, 20, 30, 50].map((n) => h('button', { class: 'chip', type: 'button', onclick: () => { percent.value = String(n); percent.error(''); paint(); onChange?.() } }, `${n}%`)))
  const isPercent = () => many > 0 || strand() || kind.value === 'percent'
  const num = () => { if (!isPercent()) return readPrice(now.value); const t = digits(percent.value).trim(); return /^\d{1,2}$/.test(t) && Number(t) > 0 ? Number(t) : null }
  const value = () => { const n = num(); return n === null ? null : { kind: isPercent() ? 'percent' : 'price', value: n, until: until.value || null } }
  function paint() {
    const p = isPercent(), was = price?.() ?? null, v = value()
    kind.el.hidden = many > 0 || strand(); percent.el.hidden = quick.hidden = !p; now.el.hidden = p
    const day = until.value ? S.untilDay(dayText(until.value)) : ''
    fill(says, v && (many ? S.manyPay(v.value, day) : was !== null && withSale(was, v) < was ? [S.pay, ' ', h('b', {}, money(withSale(was, v))), ' ', S.insteadOf(money(was)), day, '.'] : null))
  }
  paint()
  const el = h('div', { class: 'sale-field', oninput: () => paint() }, kind.el, h('div', { class: 'sale-how' }, percent.el, now.el, quick), until.el, says)
  return {
    el, paint, value, fields: { 'sale.value': { el, input: percent.input, error: (t) => (isPercent() ? percent : now).error(t) }, 'sale.until': until },
    /** The sentences to what is wrong, by field. */
    check() {
      const v = value(), was = price?.() ?? null, wrong = {}
      if (!v) wrong['sale.value'] = isPercent() ? S.needPercent : S.needPrice
      else if (v.kind === 'price' && was !== null && v.value >= was) wrong['sale.value'] = S.lower(money(was))
      if (until.value && daysFrom(today(), until.value) < 0) wrong['sale.until'] = S.past
      return wrong
    },
    raw: () => ({ kind: kind.value, percent: percent.value, now: now.value, until: until.value }), set: (r) => { kind.value = r.kind; percent.value = r.percent; now.value = r.now; until.value = r.until; paint() },
  }
}
/** Asks for a sale. Resolves with it, or null. */
export const askSale = ({ title, head, ...rest }) => openDialog('sheet ask sale-ask', (close) => {
  const f = saleField(rest)
  return h('form', { novalidate: true, onsubmit: (e) => {
    e.preventDefault()
    const wrong = f.check(), bad = Object.keys(wrong)
    for (const [k, x] of Object.entries(f.fields)) x.error(wrong[k] || '')
    if (bad.length) return f.el.querySelector('[aria-invalid=true]')?.focus()
    close(f.value())
  } }, h('h2', {}, title), head, f.el, h('div', { class: 'ask-do' }, h('button', { class: 'btn is-quiet', type: 'button', onclick: () => close() }, T.common.cancel), h('button', { class: 'btn', type: 'submit' }, S.go)))
}, { label: title })
/** "20% off until 31 January" */
export const saleWords = (sale) => (sale.kind === 'percent' ? S.off(sale.value) : S.newPriceIs(money(sale.value))) + (sale.until ? S.untilDay(dayText(sale.until)) : '')
