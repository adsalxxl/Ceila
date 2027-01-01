// The page behind the link a customer follows her order with. Written for each visit, works without scripts, and never says who she is:
// the link may have been passed on.
import { T } from '../src/texts.js'
import { money, focus } from '../src/lib/catalogue.js'
import { decode } from '../src/lib/design.js'
import { flatStrand } from '../src/lib/flat.js'
import { auto, between } from '../src/lib/words.js'
import { esc, layout, ways } from './layout.js'

const O = T.track, STEPS = Object.keys(O.steps)
const dayText = (day) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`))
const reach = (title = 'h2') => { const l = ways(); return l.length ? `<section class="track-reach"><${title}>${O.reach}</${title}><address>${l.join('')}</address></section>` : '' }

function piece(l) {
  const d = l.design && decode(l.design), im = l.photo, word = l.letters
  const picture = d ? flatStrand(d, 160, 120) : im ? `<img src="${im.small}" alt="" width="${im.width}" height="${im.height}"${focus(im)} decoding="async">` : ''
  return `<li class="track-line"><span class="shot${d ? ' is-made' : ''}">${picture}</span>
    <div><b${auto(l.name)}>${esc(l.name)}</b>${word ? `<span class="track-word">${T.bag.withName(esc(word[0] + word.slice(1).toLowerCase()))}</span>` : ''}${l.qty > 1 ? `<span class="track-word">${O.times(l.qty)}</span>` : ''}</div>
    <span class="track-price">${money(l.sum)}</span></li>`
}
const row = (what, sum, cls = '') => `<p class="sum${cls}"><span>${what}</span><span>${sum}</span></p>`
const sums = (o) => [
  row(T.bag.goods, money(o.goods)),
  o.coupon ? row(T.bag.couponOn(`<bdi>${esc(o.coupon)}</bdi>`), o.off ? `−${money(o.off)}` : T.bag.free) : '',
  o.shipping === null ? '' : row(o.pickup ? T.bag.pickup : T.bag.shipping, o.shipping ? money(o.shipping) : T.bag.free),
  row(T.bag.total, money(o.total), ' is-total'),
  o.shipping === null ? `<p class="hint">${T.bag.later}</p>` : '',
].join('')

/** order: what shop.followed says. Of one that has ended there is nothing but its state. */
export function orderPage(order, nonce) {
  const at = STEPS.indexOf(order.state), page = (body) => layout({ path: 'order', page: 'order', title: O.meta, description: O.description, styles: ['order'], nonce, body })
  if (at < 0) {
    const S = O[order.state]
    return page(`<div class="track is-ended"><h1>${S.title}</h1><p class="track-lead">${S.text}</p><p class="row"><a class="btn" href="/shop/">${S.shop}</a></p>${order.state === 'cancelled' ? reach() : ''}</div>`)
  }
  return page(`<div class="track">
  <header class="track-head"><h1>${O.title(`<span dir="ltr">${esc(order.number)}</span>`)}</h1><p>${O.came(`<time datetime="${order.day}">${dayText(order.day)}</time>`)}</p></header>
  <section class="track-far" aria-label="${O.progress}"><ol class="thread">${STEPS.map((s, n) => `<li class="${n < at ? 'is-past' : n === at ? 'is-now' : ''}"${n === at ? ' aria-current="step"' : ''}><i></i>${s === 'sent' && order.pickup ? O.ready : O.steps[s]}</li>`).join('')}</ol><p class="track-lead">${order.pickup && order.state === 'sent' ? O.isReady : O.says[order.state]}</p>${order.pickup ? `<div class="track-pickup"><p>${O.pickup(between(order.pickup))}</p>${order.pickup.where ? `<p class="order-says" dir="auto">${esc(order.pickup.where)}</p>` : ''}</div>` : ''}</section>
  <section class="track-pieces"><h2>${O.pieces}</h2><ul>${order.lines.map(piece).join('')}</ul></section>
  <section class="track-sums"><h2>${O.sums}</h2>${sums(order)}</section>
  ${reach()}
  <p class="hint track-keep">${O.keep}</p>
</div>`)
}
