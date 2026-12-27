// Numbers: what came in, said the way a person says it, one picture of it, and what to learn from it.
import { h, fill, icon } from '../dom.js'
import { T } from '../texts.js'
import { api, shop, load } from '../api.js'
import { failed, picks, empty } from '../ui.js'
import { money, sign } from '../format.js'
import { dayText, dayName, daysFrom, monthText, monthShort, today } from '../when.js'
import { partPicture } from '../strand.js'
import { picture } from './products.js'

const N = T.numbers
let days = 30
const cents = (n) => Math.round(n * 100) / 100
const whole = (n) => money(Math.abs(n) >= 100 ? Math.round(n) : cents(n))

/** Days put together so that a column stays wide enough: weeks for 90 days, months for a year. */
export function columns(byDay, n) {
  const out = []
  if (n <= 30) return byDay.map((d) => ({ from: d.day, to: d.day, orders: d.orders, sum: d.sum }))
  if (n <= 90) { for (let end = byDay.length; end > 0; end -= 7) { const l = byDay.slice(Math.max(0, end - 7), end); out.unshift(l) } } else for (const d of byDay) { if (out.at(-1)?.[0].day.slice(0, 7) === d.day.slice(0, 7)) out.at(-1).push(d); else out.push([d]) }
  return out.map((l) => ({ from: l[0].day, to: l.at(-1).day, orders: l.reduce((a, d) => a + d.orders, 0), sum: cents(l.reduce((a, d) => a + d.sum, 0)) }))
}
/** A clean number at or above the highest column: 1, 2, 2.5 or 5 with zeros. */
export function ceiling(max) { if (max <= 0) return 0; const p = 10 ** Math.floor(Math.log10(max)); return [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= max - 1e-9) }

const SVG = 'http://www.w3.org/2000/svg'
const s = (tag, a) => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e }
function chart(byDay, n) {
  const cols = columns(byDay, n), top = ceiling(Math.max(...cols.map((c) => c.sum))), best = cols.reduce((a, c, i) => (c.sum > cols[a].sum ? i : a), 0)
  const spanOf = (c) => (n > 90 ? monthText(c.from) : n > 30 && c.from !== c.to ? N.week(dayText(c.from, { short: true }), dayText(c.to, { short: true })) : dayName(c.from) === dayText(c.from) ? dayText(c.from) : `${dayName(c.from)}, ${dayText(c.from)}`)
  const box = h('div', { class: 'chart-room' }), says = h('p', { class: 'chart-says', role: 'status' })
  let on = -1, bars = []
  const say = (i) => { on = i; const c = cols[i < 0 ? best : i]; fill(says, h('b', {}, money(c.sum)), ' ', h('span', {}, i < 0 ? N.bestOf(spanOf(c), n) : `${spanOf(c)}, ${T.orders.found(c.orders)}`)); bars.forEach((b, j) => b.classList.toggle('is-on', j === i)) }
  function draw() {
    const W = Math.max(260, box.clientWidth || 340), H = innerWidth < 600 ? 190 : 230, axis = (v) => (v >= 10000 ? `${sign()}${v / 1000}K` : whole(v)), labels = [top, top / 2]
    const L = 8 + Math.max(...labels.map((v) => axis(v).length)) * 8, B = 26, Tp = 12, iw = W - L, ih = H - B - Tp, step = iw / cols.length, w = Math.max(3, Math.min(24, step - Math.max(2, step * 0.28)))
    const y = (v) => Tp + ih - (v / top) * ih, el = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'chart', 'aria-hidden': 'true' })
    for (const v of labels) { el.append(s('line', { x1: L, x2: W, y1: y(v), y2: y(v), class: 'grid-line' })); const t = s('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }); t.textContent = axis(v); el.append(t) }
    const every = n <= 7 ? 1 : n <= 30 ? (W < 480 ? 7 : 5) : n <= 90 ? (W < 480 ? 4 : 2) : W < 480 ? 3 : 1
    bars = cols.map((c, i) => {
      const x = L + i * step + (step - w) / 2, hi = c.sum > 0 ? Math.max(3, (c.sum / top) * ih) : 0, r = Math.min(4, w / 2, hi), y0 = Tp + ih, g = s('g', { class: 'bar' })
      if (hi) g.append(s('path', { d: `M${x} ${y0}V${y0 - hi + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${y0}z` }))
      g.append(s('rect', { x: L + i * step, y: 0, width: step, height: H - B, class: 'hit' }))
      if ((cols.length - 1 - i) % every === 0) { const cx = L + (i + 0.5) * step, last = i === cols.length - 1, t = s('text', { x: last ? Math.min(cx + 18, W) : cx, y: H - 6, 'text-anchor': last ? 'end' : 'middle' }); t.textContent = n > 90 ? monthShort(c.from) : n <= 7 && W >= 480 ? dayName(c.from).slice(0, 9) : last && c.to === today() ? T.when.today : dayText(c.from, { short: true }).replace(/ \d{4}$/, ''); if (cx > L + 14 || n > 90) el.append(t) }
      el.append(g); return g
    })
    el.append(s('line', { x1: L, x2: W, y1: Tp + ih, y2: Tp + ih, class: 'base-line' }))
    const at = (e) => { const r = el.getBoundingClientRect(), i = Math.floor((((e.clientX - r.left) / r.width) * W - L) / step); return i >= 0 && i < cols.length ? i : -1 }
    el.addEventListener('pointermove', (e) => say(at(e))); el.addEventListener('pointerdown', (e) => say(at(e))); el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') say(-1) })
    fill(box, el); say(on)
  }
  const el = h('figure', { class: 'chart-box', tabindex: '0', role: 'group', 'aria-label': N.chart, onkeydown: (e) => { const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (by) { e.preventDefault(); say(Math.min(cols.length - 1, Math.max(0, (on < 0 ? cols.length - 1 : on + by)))) } } }, says, box,
    h('details', { class: 'chart-list' }, h('summary', {}, N.asList), h('table', {}, h('thead', {}, h('tr', {}, N.table.map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, [...cols].reverse().map((c) => h('tr', {}, h('th', { scope: 'row' }, spanOf(c)), h('td', {}, String(c.orders)), h('td', {}, money(c.sum))))))))
  const seen = new ResizeObserver(() => draw())
  return { el, start: () => { draw(); seen.observe(box) }, stop: () => seen.disconnect() }
}

export async function numbersScreen() {
  let [g] = await Promise.all([api('GET', `/numbers?days=${days}`), shop.settings ? null : load('settings')]), turn = 0, drawing = null
  const body = h('div', { class: 'numbers' })
  const pick = picks({ label: N.which, options: [7, 30, 90, 365].map((d) => [d, N.days[d]]), value: days, cls: 'is-row', onchange: async (d) => {
    const mine = ++turn, was = days; days = d; body.classList.add('is-waiting')
    try { const x = await api('GET', `/numbers?days=${d}`); if (mine === turn) { g = x; paint() } } catch (e) { if (mine === turn) { days = was; pick.value = was; failed(e) } } finally { if (mine === turn) body.classList.remove('is-waiting') }
  } })
  /** "$80 more than the 30 days before" */
  const compared = (now, before, say) => { const d = cents(now - before); return !before ? (now ? N.noneBefore(days) : '') : d === 0 ? N.same(days) : (d > 0 ? N.more : N.less)(say(Math.abs(d)), days) }
  const fact = (big, words, note) => h('li', {}, h('p', {}, h('b', {}, big), ' ', words), note && h('p', { class: 'hint' }, note))
  const num = (n) => n.toLocaleString(T.locale)
  const rows = (list) => h('ul', { class: 'num-rows' }, list.map(([pic, name, note, end, share]) => h('li', {}, pic, h('span', { class: 'num-text' }, name, note && h('small', {}, note), share !== undefined && bar(share)), h('span', { class: 'num-end' }, end))))
  const bar = (x) => { const i = h('i'); i.style.inlineSize = `${Math.max(2, Math.round(x * 100))}%`; return h('span', { class: 'share', 'aria-hidden': 'true' }, i) }
  const goods = (p) => (p.productId ? h('a', { href: `#/products/${p.productId}`, dir: 'auto' }, p.name) : h('span', { dir: 'auto' }, p.name))
  const photoOf = (p) => picture({ photos: p.photo ? [p.photo] : [] })
  const part = (title, text, ...kids) => h('section', {}, h('h2', {}, title), text && h('p', { class: 'lead' }, text), kids)
  function paint() {
    drawing?.stop(); drawing = null
    const { sales, orders, visits, custom } = g, stock = g.stock || {}, low = Array.isArray(stock.low) ? stock.low : [], out = Array.isArray(stock.out) ? stock.out : []
    const nLow = Array.isArray(stock.low) ? low.length : stock.low || 0, nOut = Array.isArray(stock.out) ? out.length : stock.out || 0
    if (!sales.now && !sales.before && !orders.now && !orders.before && !visits.now && !visits.before) return fill(body, empty({ title: N.none, text: N.noneText, action: h('a', { class: 'btn is-quiet', href: '#/orders/new' }, icon('pen', 20), T.orders.write) }))
    if (sales.now) drawing = chart(sales.byDay, days)
    const names = (custom?.names || []).map((x) => (typeof x === 'string' ? { name: x, count: 1 } : x)), most = Math.max(1, ...g.best.map((b) => b.qty)), mostPiece = Math.max(1, ...(custom?.pieces || []).map((b) => b.count))
    const learn = [
      g.best.length > 0 && part(N.best, '', rows(g.best.map((b) => [photoOf(b), goods(b), money(b.sum), N.sold(b.qty), b.qty / most]))),
      custom?.orders > 0 && part(N.custom, N.customText(custom.orders, money(custom.sum)), names.length > 0 && [h('h3', {}, N.names), h('ul', { class: 'names' }, names.map((x) => h('li', {}, h('bdi', {}, x.name), x.count > 1 && h('small', {}, N.times(x.count)))))], custom.pieces.length > 0 && [h('h3', {}, N.asked), rows(custom.pieces.map((p) => [partPicture(p), h('span', {}, p.name), p.colourName, String(p.count), p.count / mostPiece]))]),
      g.looked.length > 0 && part(N.looked, N.lookedText, rows(g.looked.map((p) => [photoOf(p), goods(p), p.sold ? N.soldOnly(p.sold) : N.noneSold, N.looks(p.views)]))),
      g.coupons.length > 0 && part(N.coupons, '', rows(g.coupons.map((c) => [null, h('b', { class: 'code' }, c.code), N.givenAway(money(c.off)), T.coupons.used(c.used)]))),
      nLow + nOut > 0 && part(N.stock, '', h('ul', { class: 'num-links' }, nOut > 0 && h('li', {}, h('a', { href: '#/stock?tab=products&only=out' }, N.out(nOut), icon('next', 18))), nLow > 0 && h('li', {}, h('a', { href: '#/stock?tab=products&only=low' }, N.low(nLow), icon('next', 18))))),
    ].filter(Boolean)
    fill(body, h('div', { class: 'num-first' },
      h('div', { class: 'num-say' }, h('p', { class: 'num-hero' }, h('b', {}, whole(sales.now)), ' ', N.in(days)), h('p', { class: 'num-than' }, sales.now ? compared(sales.now, sales.before, whole) : sales.before ? N.wasBefore(whole(sales.before), days) : N.noSales)),
      h('ul', { class: 'facts' }, fact(num(orders.now), N.orders(orders.now), compared(orders.now, orders.before, num)), fact(num(visits.now), N.visits(visits.now), compared(visits.now, visits.before, num)), orders.now > 0 && g.average > 0 && fact(whole(g.average), N.average)),
      drawing && drawing.el), learn.length > 0 && h('div', { class: 'num-learn' }, learn), h('p', { class: 'hint num-foot' }, N.foot))
    drawing?.start()
  }
  paint()
  return { title: N.title, node: h('div', { class: 'list-screen is-numbers' }, h('div', { class: 'head-line' }, h('h1', {}, N.title)), pick.el, body), shown: () => { drawing?.start() }, leave: () => drawing?.stop() }
}
