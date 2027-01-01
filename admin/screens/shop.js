// Shop details: contact, social links, shipping, currency.
import { h, fill, icon, uid } from '../dom.js'
import { T } from '../texts.js'
import { api, shop, load } from '../api.js'
import { field, tick, choose } from '../ui.js'
import { savedForm, part } from '../form.js'
import { networks, socialLink as footLink } from '../shared/networks.js'
import { money, readPrice, writePrice, sign, signFirst, socialLink, socialName, useCurrency, digits } from '../format.js'

const S = T.shop
const NETS = Object.keys(S.networks)
const COMMON = ['USD', 'EUR', 'GBP', 'SYP', 'TRY', 'AED', 'SAR', 'QAR', 'KWD', 'JOD', 'LBP', 'EGP']
const names = new Intl.DisplayNames(['en'], { type: 'currency' })
const option = (c) => { let n = c; try { n = names.of(c) } catch { /* the code will do */ } return [c, `${n} (${c})`] }

export async function shopScreen({ query }) {
  await load('settings')
  const F = {}
  const c = (k, more = {}) => (F[`contact.${k}`] = field({ label: S[k], hint: S[`${k}Hint`], max: 200, ...more }))
  c('email', { type: 'email', inputmode: 'email', autocomplete: 'off', autocapitalize: 'none', dir: 'ltr' }); c('phone', { type: 'tel', latin: true, inputmode: 'tel', autocomplete: 'off', dir: 'ltr' }); c('whatsapp', { type: 'tel', latin: true, inputmode: 'tel', autocomplete: 'off', dir: 'ltr' })
  c('address', { rows: 2 }); c('hours', { rows: 2 })

  const tests = {}
  for (const n of NETS) {
    const f = F[`social.${n}`] = field({ label: S.networks[n], placeholder: '@name', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', inputmode: 'url', dir: 'ltr', cls: 'is-social' })
    tests[n] = h('p', { class: 'social-test' }); f.el.append(tests[n])
  }
  // What a link looks like in the footer: its sign, words of the owner, or both.
  const looks = {}, shows = {}
  for (const n of NETS) {
    const name = S.networks[n], icon = tick({ label: S.showIcon }), says = tick({ label: S.showText }), see = h('p', { class: 'social-see', 'aria-hidden': 'true' }), err = h('p', { class: 'wrong', id: uid('nobody'), role: 'alert' })
    const text = F[`social.${n}.text`] = field({ label: S.linkText, max: 40, counter: true, autocomplete: 'off', cls: 'social-text' })
    const both = [icon, says]
    for (const t of both) t.input.setAttribute('aria-label', `${t === icon ? S.showIcon : S.showText}, ${name}`)
    text.input.setAttribute('aria-label', `${S.linkText}, ${name}`)
    // The first time she wants words there, her account's name stands ready.
    says.input.addEventListener('change', () => { if (says.input.checked && !text.value.trim()) text.value = socialName(n, F[`social.${n}`].value) })
    const box = h('div', { class: 'social-look' }, h('div', { class: 'social-ticks' }, icon.el, says.el), err, text.el, h('div', { class: 'social-seen' }, h('span', { class: 'hint' }, S.inFooter), see))
    F[`social.${n}`].el.append(box)
    looks[n] = { icon: icon.input, says: says.input, text, see, box }
    shows[`social.${n}.says`] = { el: box, input: icon.input, error: (t) => { fill(err, t && [h('span', {}, t)]); for (const x of both) if (t) x.input.setAttribute('aria-describedby', err.id); else x.input.removeAttribute('aria-describedby') } }
  }
  const nobody = (n) => !looks[n].icon.checked && !looks[n].says.checked
  function paintLooks() {
    for (const n of NETS) {
      const { icon, says, text, see, box } = looks[n], l = socialLink(n, F[`social.${n}`].value)
      box.hidden = !l
      if (!l) continue
      text.el.hidden = !says.checked
      shows[`social.${n}.says`].error(nobody(n) ? S.nobody : '')
      see.parentNode.hidden = nobody(n) || (says.checked && !text.value.trim())
      if (see.parentNode.hidden) continue
      // Only a picture of the link: nothing to tap, and nothing to hear.
      const a = document.importNode(new DOMParser().parseFromString(footLink({ ...networks.find((x) => x.id === n), url: l.url, icon: icon.checked, says: says.checked, text: text.value.trim() }, false), 'text/html').body.firstChild, true)
      see.replaceChildren(h('span', { class: a.className }, [...a.childNodes]))
    }
  }
  const paintLinks = () => { for (const n of NETS) { const l = socialLink(n, F[`social.${n}`].value); fill(tests[n], l && h('a', { class: 'link', href: l.url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `${S.test(S.networks[n])} ${T.common.newTab}` }, h('span', { dir: 'ltr' }, l.show), icon('out', 16))) } }

  const open = tick({ label: S.takeOrders, hint: S.takeOrdersHint })
  const says = F['orders.says'] = field({ label: S.says, hint: S.saysHint, rows: 3, max: 400 })
  const zone = F.timeZone = choose({ label: S.zone, options: [] })
  const zones = Intl.supportedValuesOf?.('timeZone') || []
  const zoneName = (z) => { let t = ''; try { t = new Intl.DateTimeFormat('en-GB', { timeZone: z, hour: '2-digit', minute: '2-digit' }).format() } catch { /* the name will do */ } return [z, `${z.split('/').pop().replace(/_/g, ' ')}${t ? `, now ${t}` : ''}`] }

  const mode = Object.fromEntries(['fixed', 'free', 'open'].map((m) => [m, tick({ type: 'radio', name: 'shipping', value: m, label: S[m] })]))
  const cost = F['shipping.price'] = field({ label: S.shippingPrice, latin: true, inputmode: 'decimal', autocomplete: 'off', cls: 'is-price', before: ' ', after: ' ' })
  const [before, after] = cost.el.querySelectorAll('.affix-sign')
  const note = F['shipping.note'] = field({ label: S.note, hint: S.noteHint, max: 160, autocomplete: 'off' })
  const fetchOn = tick({ label: S.pickupOn, hint: S.pickupOnHint }), fee = F['pickup.price'] = field({ label: S.pickupPrice, hint: S.pickupPriceHint, latin: true, inputmode: 'decimal', autocomplete: 'off', cls: 'is-price' })
  const from = F['pickup.from'] = field({ label: S.from, type: 'time' }), until = F['pickup.until'] = field({ label: S.until, type: 'time' }), where = F['pickup.where'] = field({ label: S.pickupWhere, hint: S.pickupWhereHint, rows: 3, max: 200 })
  const fetched = h('div', { class: 'pickup' }, where.el, h('div', { class: 'days-pair', role: 'group', 'aria-label': S.pickupHours }, from.el, until.el), fee.el)
  const bag = h('dl', { class: 'bag' })
  const currency = F.currency = choose({ label: S.currency, options: [] })
  const all = (Intl.supportedValuesOf?.('currency') || []).map(option).sort((a, b) => a[1].localeCompare(b[1]))
  const modeNow = () => Object.keys(mode).find((m) => mode[m].input.checked)

  const read = () => ({ ...Object.fromEntries(Object.entries(F).map(([k, f]) => [k, (f.select || f.input).value.trim()])), ...Object.fromEntries(NETS.flatMap((n) => ['icon', 'says'].map((k) => [`social.${n}.${k}`, looks[n][k].checked]))), mode: modeNow(), open: open.input.checked, pickup: fetchOn.input.checked, 'shipping.price': modeNow() === 'fixed' ? cost.value.trim() : '' })
  /** From the shop, or from what was typed before (null: from the shop). */
  function write(v) {
    const s = shop.settings
    v ||= { ...Object.fromEntries(['email', 'phone', 'whatsapp', 'address', 'hours'].map((k) => [`contact.${k}`, s.contact[k] || ''])), ...Object.assign({}, ...NETS.map((n) => ({ [`social.${n}`]: s.social[n].url, [`social.${n}.icon`]: s.social[n].icon, [`social.${n}.says`]: s.social[n].says, [`social.${n}.text`]: s.social[n].text }))), 'shipping.price': s.shipping.price ? writePrice(s.shipping.price) : '', 'shipping.note': s.shipping.note || '', currency: s.currency, timeZone: s.timeZone || 'Asia/Damascus', open: !!s.orders?.open, pickup: !!s.pickup?.on, 'pickup.price': s.pickup?.price ? writePrice(s.pickup.price) : '', 'pickup.from': s.pickup?.from || '14:00', 'pickup.until': s.pickup?.until || '17:00', 'pickup.where': s.pickup?.where || s.contact.address || '', 'orders.says': s.orders?.says || '', mode: s.shipping.price === null || s.shipping.price === undefined ? 'open' : s.shipping.price === 0 ? 'free' : 'fixed' }
    const common = COMMON.includes(s.currency) ? COMMON : [s.currency, ...COMMON]
    currency.set([{ group: S.currencyCommon, options: common.map(option) }, { group: S.currencyAll, options: all.filter(([k]) => !common.includes(k)) }], v.currency)
    zone.set([...new Set([v.timeZone, ...zones])].map(zoneName), v.timeZone); open.input.checked = !!v.open; fetchOn.input.checked = !!v.pickup
    for (const [k, f] of Object.entries(F)) if (k !== 'currency' && k !== 'timeZone') f.value = v[k] ?? ''
    for (const n of NETS) { looks[n].icon.checked = v[`social.${n}.icon`] ?? true; looks[n].says.checked = !!v[`social.${n}.says`] }
    for (const m of Object.keys(mode)) mode[m].input.checked = m === v.mode
  }
  const goods = () => shop.products?.find((p) => !p.hidden)?.price || 24
  function paint() {
    paintLinks(); paintLooks()
    const m = modeNow(), cur = currency.select.value, n = m === 'fixed' ? readPrice(cost.value) : m === 'free' ? 0 : null, g = goods()
    cost.el.hidden = m !== 'fixed'; fetched.hidden = !fetchOn.input.checked
    before.textContent = signFirst(cur) ? sign(cur) : ''; after.textContent = signFirst(cur) ? '' : sign(cur); before.hidden = !before.textContent; after.hidden = !after.textContent
    const line = (a, b, cls) => h('div', { class: cls }, h('dt', {}, a), h('dd', {}, b))
    const known = m !== 'open'
    fill(bag, known && line(S.goods, money(g, cur)), known && line(S.shippingRow, m === 'free' ? S.freeRow : money(n || 0, cur)), line(S.total, money(g + (n || 0), cur), 'is-total'),
      !known && h('div', { class: 'bag-note' }, h('dt', { class: 'sr' }, S.shippingRow), h('dd', {}, S.openRow)), note.value.trim() && h('div', { class: 'bag-note' }, h('dt', { class: 'sr' }, S.note), h('dd', { dir: 'auto' }, note.value.trim())))
  }
  write(null)

  const orders = part(S.orders, S.ordersText, open.el, says.el); orders.id = 'part-orders'
  const form = savedForm({
    key: 'shop', cls: 'parts', fields: { ...F, ...shows }, read, write, onChange: paint, said: S.saved,
    body: [h('h1', { tabindex: '-1' }, S.title),
      orders,
      part(S.contact, S.contactText, ['email', 'phone', 'whatsapp', 'address', 'hours'].map((k) => F[`contact.${k}`].el)),
      part(S.social, S.socialText, NETS.map((n) => F[`social.${n}`].el)),
      part(S.shipping, '', h('fieldset', { class: 'ticks' }, h('legend', { class: 'sr' }, S.shipping), mode.fixed.el, cost.el, mode.free.el, mode.open.el), note.el, h('figure', { class: 'bag-box' }, h('figcaption', {}, S.bag), bag)),
      part(S.pickup, '', fetchOn.el, fetched),
      part(S.currency, S.currencyText, currency.el), part(S.zone, S.zoneText, zone.el)],
    check(v) {
      const wrong = {}
      if (v['contact.email'] && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v['contact.email'])) wrong['contact.email'] = S.emailWrong
      for (const k of ['phone', 'whatsapp']) { const t = digits(v[`contact.${k}`]); if (t && (!/^(\+|00)[\d\s()./-]+$/.test(t) || t.replace(/\D/g, '').length < 7)) wrong[`contact.${k}`] = S.phoneWrong }
      for (const n of NETS) if (v[`social.${n}`] && !socialLink(n, v[`social.${n}`])) wrong[`social.${n}`] = S.socialWrong(S.networks[n])
      for (const n of NETS) if (v[`social.${n}`] && !wrong[`social.${n}`]) {
        if (nobody(n)) wrong[`social.${n}.says`] = S.nobody
        else if (v[`social.${n}.says`] && !v[`social.${n}.text`]) wrong[`social.${n}.text`] = S.needText
      }
      if (v.mode === 'fixed' && !readPrice(v['shipping.price'])) wrong['shipping.price'] = S.needShipping
      if (v.pickup) {
        if (!v['pickup.where']) wrong['pickup.where'] = S.needWhere
        if (v['pickup.price'] && readPrice(v['pickup.price']) === null) wrong['pickup.price'] = S.needPickup
        for (const k of ['from', 'until']) if (!v[`pickup.${k}`]) wrong[`pickup.${k}`] = S.needTime
        if (v['pickup.from'] && v['pickup.until'] && v['pickup.until'] <= v['pickup.from']) wrong['pickup.until'] = S.timeOrder
      }
      return wrong
    },
    async send(v) {
      const tel = (t) => digits(t).replace(/^00/, '+')
      shop.settings = await api('PATCH', '/settings', {
        contact: { email: v['contact.email'], phone: tel(v['contact.phone']), whatsapp: tel(v['contact.whatsapp']), address: v['contact.address'], hours: v['contact.hours'] },
        social: Object.fromEntries(NETS.map((n) => [n, v[`social.${n}`] ? { url: socialLink(n, v[`social.${n}`]).url, icon: v[`social.${n}.icon`], says: v[`social.${n}.says`], text: v[`social.${n}.text`] } : ''])),
        shipping: { price: v.mode === 'fixed' ? readPrice(v['shipping.price']) : v.mode === 'free' ? 0 : null, note: v['shipping.note'] }, currency: v.currency, timeZone: v.timeZone, orders: { open: v.open, says: v['orders.says'] },
        pickup: v.pickup ? { on: true, price: readPrice(v['pickup.price']) || 0, from: v['pickup.from'], until: v['pickup.until'], where: v['pickup.where'] } : { on: false },
      })
      useCurrency(shop.settings.currency)
    },
  })
  return { title: S.title, node: form.el, leave: form.leave, back: '#/more', backText: T.nav.more, shown: () => { if (query.get('to')) form.el.querySelector(`#part-${query.get('to')}`)?.scrollIntoView({ block: 'start' }) } }
}
