// The bag: its lines, the coupon, what it costs, and the order. What it shows is reckoned here at once; as soon as it is open the
// shop itself is asked (checkBag), and what the shop says counts. Three things lie in the drawer, one at a time: the bag, the form,
// and what happens next. The form is made once and never written again, so nothing typed can be lost.
import { T } from '../texts.js'
import { bySlug, shipping, pickup, money, focus, orders } from './catalogue.js'
import { baseOf, decode, nameOf } from './design.js'
import { onBag, keyOf, priceOfLine, wasOfLine, soldOut, hear, bagCount, setQty, checkBag, sendOrder, countryHere, follow as keepLink, follows, checkFollows, MAX_QTY } from './store.js'
import { flatStrand } from './flat.js'
import { auto, apart, between } from './words.js'
import { priceTag } from './sale.js'
import { SIGNS } from '../../site/signs.js'
import { $, $$, esc, say } from './shell.js'

const B = T.bag, dialog = $('#bag'), body = $('[data-bag]'), title = $('#bag-title')
const keep = (store, key) => ({ get: () => { try { return store.getItem(key) || '' } catch { return '' } }, set: (v) => { try { if (v) store.setItem(key, v); else store.removeItem(key) } catch { /* then it is kept only as long as the page */ } } })
const kept = keep(localStorage, 'ceila.coupon'), draft = keep(sessionStorage, 'ceila.form')

let lines = [], ok = true, coupon = kept.get(), quote = null, of = '', asking = 0, notes = [], couponSays = '', step = 'bag', sent = null
let fetching = false // she picks it up herself
const signature = () => JSON.stringify([lines.map(({ slug, design, qty }) => [slug, design, qty]), coupon, fetching])

/** One line as it stands: the shop's word where there is one, otherwise what this page knows. */
function lineNow(l) {
  const q = quote && (quote.lines.find((x) => (x.slug || '') === (l.slug || '') && (x.design || '') === (l.design || '')) || (l.design && quote.lines.find((x) => x.design === l.design)))
  if (q) return { was: q.gone ? 0 : q.was, price: q.price, out: q.soldOut, gone: q.gone, left: q.left }
  return { was: wasOfLine(l), price: priceOfLine(l), out: soldOut(l), gone: false, left: bySlug[l.slug]?.left ?? null }
}
const cents = (n) => Math.round(n * 100)
/** { before, sale, coupon, off, shipping, total, known } */
function sums() {
  const counted = lines.map((l) => ({ ...lineNow(l), qty: l.qty })).filter((l) => !l.out)
  const before = counted.reduce((n, l) => n + cents(l.was) * l.qty, 0) / 100, goods = counted.reduce((n, l) => n + cents(l.price) * l.qty, 0) / 100
  if (quote) return { before, sale: cents(before - goods) / 100, coupon: quote.coupon, shipping: quote.shipping, total: quote.total }
  const ship = counted.length ? (fetching ? pickup : shipping).price : null
  return { before, sale: cents(before - goods) / 100, coupon: null, shipping: ship, total: cents(goods + (ship || 0)) / 100 }
}
const row = (what, sum, cls = '') => `<p class="bag-sum sum${cls}"><span>${what}</span><span>${sum}</span></p>`
const minus = (n) => `−${money(n)}`
/** The lines above the total, the total, and what the shop says about shipping. */
function sumsHtml() {
  const s = sums(), some = bagCount() > 0, plain = s.shipping === null && !s.sale && !s.coupon
  return [`${plain || !some ? '' : row(B.goods, money(s.before)) + (s.sale ? row(B.sale, minus(s.sale)) : '')}${s.coupon ? row(`${esc(s.coupon.code)} <small>${esc(s.coupon.says)}</small>`, minus(s.coupon.off)) : ''}${some && s.shipping !== null ? row(fetching ? B.pickup : B.shipping, s.shipping ? money(s.shipping) : B.free) : ''}`,
    `<p class="bag-total sum is-total"><span>${B.total}</span><span data-sum>${money(s.total)}</span></p>`,
    `${s.shipping === null && some ? `<p class="hint">${B.later}</p>` : ''}${shipping.note && !fetching ? `<p class="hint"${auto(shipping.note)}>${esc(shipping.note)}</p>` : ''}`]
}
const thumb = (p) => { const im = p.photos[0]; return im ? `<img src="${im.small}" alt="" width="${im.width}" height="${im.height}"${focus(im)} loading="lazy">` : '' }
function lineHtml(l) {
  const p = bySlug[l.slug], d = l.design ? decode(l.design) : null, n = lineNow(l), word = d ? nameOf(d) : ''
  const name = p ? p.name : T.make.yours(baseOf(d.base).name, word)
  const href = d ? `/make/?${p ? `from=${p.slug}&` : ''}d=${l.design}` : `/product/${p.slug}/`
  const sum = money((cents(n.price) * l.qty) / 100), out = n.out
  return `<li class="bag-line${out ? ' is-gone' : ''}" data-key="${esc(keyOf(l))}">
    <a class="shot${d ? ' is-made' : ''}" href="${href}" tabindex="-1" aria-hidden="true">${d ? (l.pic ? `<img src="${esc(l.pic)}" alt="">` : flatStrand(d, 160, 200)) : thumb(p)}</a>
    <div class="bag-text"><a href="${href}"${auto(name)}>${esc(name)}</a>${p && word ? `<span class="bag-word">${B.withName(word[0] + word.slice(1).toLowerCase())}</span>` : ''}
      <span class="bag-price">${out ? '' : n.price < n.was ? priceTag({ was: money((cents(n.was) * l.qty) / 100), now: sum }) : sum}</span></div>
    <div class="bag-do">${out ? `<span class="gone">${n.gone ? B.gone : B.soldOut}</span>` : `<div class="qty" role="group" aria-label="${T.product.qty}"><button type="button" data-do="less" aria-label="${T.product.less}"${l.qty < 2 ? ' disabled' : ''}>−</button><output>${l.qty}</output><button type="button" data-do="more" aria-label="${T.product.more}"${l.qty >= Math.min(MAX_QTY, n.left ?? MAX_QTY) ? ' disabled' : ''}>+</button></div>`}
    <button type="button" class="link is-light" data-do="remove" aria-label="${B.remove} ${esc(apart(name))}">${B.remove}</button></div></li>`
}
const couponHtml = () => {
  const on = quote?.coupon
  return `<div class="bag-coupon field-box">${on ? `<p class="bag-code"><span>${B.couponOn(esc(on.code))}</span><button type="button" class="link is-light" data-coupon-off>${B.remove}</button></p>`
    : `<label class="field-label" for="coupon">${B.coupon}</label><div class="coupon-in"><input class="field" id="coupon" type="text" maxlength="24" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="done" value="${esc(coupon)}"${couponSays ? ' aria-invalid="true"' : ''} aria-describedby="coupon-says"><button type="button" class="btn is-quiet" data-coupon-use>${B.couponUse}</button></div>`}
    <p class="field-wrong" id="coupon-says" role="status">${esc(couponSays)}</p></div>`
}

// The three views
// name, type of the input ('': several lines), what the browser may fill in, how long, and what is special about it
const FORM = [['name', 'text', 'name', 80], ['email', 'email', 'email', 254, ' inputmode="email" autocapitalize="none" autocorrect="off" spellcheck="false" dir="ltr"'], ['phone', 'tel', 'tel', 40, ' inputmode="tel" dir="ltr"'], ['address', '', 'street-address', 300], ['note', '', 'off', 500]]
const FIELDS = FORM.map(([k]) => k), HINTS = ['phone', 'address'] // these have a line of help below them
function fieldHtml([k, type, fill, max, more = ' dir="auto"']) {
  const all = `class="field" id="order-${k}" name="${k}" maxlength="${max}" autocomplete="${fill}"${more}${k === 'note' ? '' : ' required'} aria-describedby="${HINTS.includes(k) ? `order-${k}-hint ` : ''}order-${k}-wrong"`
  const input = type ? `<input type="${type}" ${all}>` : `<textarea rows="${k === 'address' ? 3 : 2}" ${all}></textarea>`
  return `<div class="field-box" data-field="${k}"><label class="field-label" for="order-${k}">${B.form[k]}${k === 'note' ? ` <small>${B.form.optional}</small>` : ''}</label>${
    // The list of countries is long: it comes when the form opens (countries below).
    k === 'phone' ? `<div class="field-join"><span class="select is-code" data-says="${B.form.countryNone}"><select class="field" name="country" aria-label="${B.form.country}" autocomplete="off" aria-describedby="order-phone-wrong"><option value="">${B.form.countryNone}</option></select></span>${input}</div>` : input
  }${HINTS.includes(k) ? `<p class="hint" id="order-${k}-hint">${B.form[`${k}Hint`]}</p>` : ''}<p class="field-wrong" id="order-${k}-wrong"></p></div>`
}
/** Shipping or local pickup, only while the shop offers both. */
const wayHtml = () => {
  if (!pickup) return ''
  const one = (v, name, price, on) => `<label class="opt"><input type="radio" name="way" value="${v}"${on ? ' checked' : ''}><span class="chip">${name}${price === null ? '' : ` <small>${price ? money(price) : B.free}</small>`}</span></label>`
  return `<fieldset class="order-way"><legend class="field-label">${B.form.way}</legend><div>${one('shipping', B.shipping, shipping.price, true)}${one('pickup', B.pickup, pickup.price)}</div>
    <dl class="pickup-says" data-pickup-says hidden>${pickup.where ? `<div><dt>${B.form.pickupWhere}</dt><dd class="order-says"${auto(pickup.where)}>${esc(pickup.where)}</dd></div>` : ''}<div><dt>${B.form.pickupWhen}</dt><dd>${between(pickup).replace(/^b/, 'B')}</dd></div></dl></fieldset>`
}
body.innerHTML = `<div class="bag-view" data-view="bag"></div>${orders.open ? `<form class="bag-view order" data-view="order" novalidate hidden>
  <div class="order-in">
    <button type="button" class="link is-light order-back" data-back>${B.back}</button>
    ${FORM.map(fieldHtml).join('')}
    <div class="order-trap" aria-hidden="true"><label for="order-website">Website</label><input id="order-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>
    ${orders.says ? `<p class="order-says"${auto(orders.says)}>${esc(orders.says)}</p>` : ''}
    ${wayHtml()}
    <div class="order-parts" data-form-parts></div>
  </div>
  <div class="bag-end"><div data-form-total></div><p class="field-wrong" data-order-says role="alert"></p><button class="btn" type="submit">${B.send}</button></div>
</form>` : ''}<div class="bag-view" data-view="done" hidden></div>`
const view = Object.fromEntries($$('[data-view]', body).map((v) => [v.dataset.view, v])), form = view.order

const followHtml = () => { const l = follows(); return l.length ? `<ul class="bag-follow">${l.map((o) => `<li><a class="link is-light" href="${esc(o.link)}">${B.follow(esc(o.number))}</a></li>`).join('')}</ul>` : '' }
function draw() {
  const typing = document.activeElement?.id === 'coupon' ? $('#coupon') : null, had = typing && [typing.value, typing.selectionStart]
  const focus = view.bag.contains(document.activeElement) ? [document.activeElement.closest('[data-key]')?.dataset.key, document.activeElement.dataset.do] : null
  const at = $('.bag-lines', view.bag)?.scrollTop
  view.bag.innerHTML = lines.length
    ? `${notes.length ? `<div class="bag-news notice" role="status">${notes.map((t) => `<p>${esc(t)}</p>`).join('')}</div>` : ''}<ul class="bag-lines">${lines.map(lineHtml).join('')}</ul>${followHtml()}
      <div class="bag-end">${orders.open && bagCount() ? couponHtml() : ''}<div class="bag-sums">${sumsHtml().join('')}</div>
      ${orders.open ? `<button class="btn" type="button" data-order${bagCount() ? '' : ' disabled'}>${B.order}</button>${ok ? '' : `<p class="hint">${B.full}</p>`}` : `<button class="btn" type="button" disabled>${B.checkout}</button><p class="hint">${ok ? B.note : B.full}</p>`}</div>`
    : `${notes.length ? `<div class="bag-news notice" role="status">${notes.map((t) => `<p>${esc(t)}</p>`).join('')}</div>` : ''}<div class="bag-empty empty"><p class="empty-title">${B.empty}</p><p>${B.emptyText}</p><p class="row"><a class="btn" href="/shop/">${B.shop}</a><a class="link" href="/make/">${B.make}</a></p></div>${followHtml()}`
  if (at) $('.bag-lines', view.bag).scrollTop = at
  if (form) { const [parts, total, says] = sumsHtml(); $('[data-form-parts]', form).innerHTML = parts + says; $('[data-form-total]', form).innerHTML = total }
  if (had) { const c = $('#coupon'); if (c) { c.value = had[0]; c.focus({ preventScroll: true }); c.setSelectionRange(had[1], had[1]) } } else if (focus) {
    const row = $$('[data-key]', view.bag).find((r) => r.dataset.key === focus[0]), same = row && $(`[data-do="${focus[1]}"]:not(:disabled)`, row)
    ;(same || (row && $('[data-do="more"]:not(:disabled), [data-do="less"]:not(:disabled)', row)) || $('a.btn, [data-do], [data-order]', view.bag))?.focus({ preventScroll: true })
  }
}
function go(to) {
  step = to
  for (const [k, v] of Object.entries(view)) v.hidden = k !== to
  title.textContent = { bag: B.title, order: B.form.title, done: B.done.title }[to]
}

/** What the shop says about the bag: numbers are put right, and what is different from before is said in words. */
function take(q, tell = true) {
  const news = []
  for (const l of [...lines]) {
    const x = q.lines.find((y) => (y.slug || '') === (l.slug || '') && (y.design || '') === (l.design || '')) || (l.design && q.lines.find((y) => y.design === l.design)), known = bySlug[l.slug], name = known?.name || (l.design ? T.make.yours(baseOf(decode(l.design).base).name, nameOf(decode(l.design))) : '')
    if (!x) continue
    const before = lineNow(l)
    if (x.soldOut && !before.out) news.push(x.gone ? B.news.gone(apart(name)) : B.news.soldOut(apart(name)))
    else if (!x.soldOut && x.qty < l.qty) news.push(B.news.fewer(apart(name), x.qty))
    if (!x.soldOut && cents(x.price) !== cents(before.price)) news.push(B.news.price(apart(name), money(before.price), money(x.price)))
  }
  if (q.couponError && coupon && couponSays !== q.couponError) { couponSays = q.couponError; if (quote?.coupon) news.push(q.couponError) } else if (!q.couponError) couponSays = ''
  const fewer = lines.filter((l) => { const x = q.lines.find((y) => (y.slug || '') === (l.slug || '') && (y.design || '') === (l.design || '')); return x && !x.soldOut && x.qty < l.qty }).map((l) => [keyOf(l), q.lines.find((y) => (y.slug || '') === (l.slug || '') && (y.design || '') === (l.design || '')).qty])
  if (fetching && q.pickup === false) noPickup()
  quote = q
  if (tell && news.length) notes = [...new Set([...notes, ...news])].slice(-4)
  mute = true
  hear(q)
  for (const [key, qty] of fewer) setQty(key, qty)
  mute = false
  of = signature()
  draw()
  return news.length > 0
}
let mute = false, timer
/** Asks the shop, a moment after the last change. */
function ask(soon = 250) {
  clearTimeout(timer)
  if (!orders.open || !lines.length || !dialog.open || step === 'done') return
  timer = setTimeout(async () => {
    const now = signature(), n = ++asking
    if (now === of) return
    try { const q = await checkBag(coupon, fetching); if (n === asking && signature() === now) take(q) } catch { /* the page's own numbers stay; the order itself is checked again */ }
  }, soon)
}

onBag((list, fine = true) => {
  lines = list; ok = fine
  const n = bagCount(), count = $('[data-bag-count]')
  count.hidden = !n
  count.textContent = n
  $('[data-open="bag"]').setAttribute('aria-label', B.open(n))
  if (mute) return
  if (signature() !== of) { quote = quote && quote.lines && { ...quote, stale: true }; quote = null }
  if (step === 'order' && !n) go('bag')
  draw()
  ask()
})
dialog.addEventListener('close', () => { if (step === 'done') { go('bag'); notes = []; draw() } })
new MutationObserver(() => { if (dialog.open) { of = ''; ask(0); checkFollows().then((ended) => { if (ended) draw() }, () => { /* asked again the next time */ }) } }).observe(dialog, { attributes: true, attributeFilter: ['open'] })

const useCoupon = () => {
  const code = $('#coupon').value.trim().toUpperCase()
  if (!code) { couponSays = B.couponNone; $('#coupon-says').textContent = couponSays; return }
  coupon = code; couponSays = ''; of = ''
  const b = $('[data-coupon-use]'); b.disabled = true
  checkBag(coupon, fetching).then((q) => { take(q); if (q.coupon) { kept.set(coupon); say(`${B.couponOn(q.coupon.code)}. ${q.coupon.says}`) } else { $('#coupon')?.focus(); say(q.couponError || '') } if (q.couponError) coupon = '' }, (e) => { couponSays = e.message; coupon = ''; draw() })
}
view.bag.addEventListener('click', (e) => {
  if (e.target.closest('[data-order]')) { notes = []; go('order'); countries(); form.scrollTop = 0; const first = $$('[required]', form).find((f) => !f.value.trim()); if (matchMedia('(pointer: fine)').matches) (first || form.elements.note).focus(); else title.focus?.(); return }
  if (e.target.closest('[data-coupon-use]')) return useCoupon()
  if (e.target.closest('[data-coupon-off]')) { coupon = ''; couponSays = ''; kept.set(''); of = ''; quote = null; draw(); $('#coupon')?.focus(); return ask(0) }
  const what = e.target.closest('[data-do]')?.dataset.do
  if (!what) return
  const row = e.target.closest('[data-key]'), qty = +$('output', row)?.textContent || 0
  notes = []
  setQty(row.dataset.key, what === 'remove' ? 0 : qty + (what === 'more' ? 1 : -1))
})
view.bag.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'coupon') { e.preventDefault(); useCoupon() } })

/** Fills the list of countries, and once it is there chooses where she probably is. Called when the form opens. */
let countries = () => {}, noPickup = () => {}
if (form) {
  const select = form.elements.country
  let phones = null, asked = null, country = '', chosen = false // chosen: by her, or by a number that says its country
  /** The list shows the country, whether it was there already or has just come. */
  const show = () => { if (!phones) return; select.value = country; const c = phones.countries.find((x) => x.id === country); select.parentNode.dataset.says = c ? `${c.id} +${c.code}` : B.form.countryNone }
  /** A number that begins with + or 00 says its country itself. */
  const follow = () => { const c = phones?.countryOf(field('phone').value, country); if (c) { country = c; chosen = true; show() } }
  countries = () => (asked ??= import('./phone.js').then(async (m) => {
    phones = m
    select.insertAdjacentHTML('beforeend', m.countries.map((c) => `<option value="${c.id}">${esc(c.name)} +${c.code}</option>`).join(''))
    show(); follow()
    if (chosen) return
    const here = await countryHere().catch(() => null)
    // A late answer changes nothing she has touched, nor the list while it is open in front of her.
    if (here && !chosen && document.activeElement !== select) { country = here; show() }
  }).catch(() => { asked = null /* the number can still be written with its code; the next opening asks again */ }))
  const says = $('[data-order-says]', form), send = $('[type="submit"]', form), field = (k) => form.elements[k]
  // What she has typed stays in this tab until the order is sent, also through a reload.
  try { const d = JSON.parse(draft.get() || '{}'); for (const k of FIELDS) if (typeof d[k] === 'string') field(k).value = d[k]; if (/^[A-Z]{2}$/.test(d.country)) { country = d.country; chosen = true } if (pickup && d.fetching) setTimeout(() => { choose(true); draw() }) } catch { /* then she starts with an empty form */ }
  const choose = (on) => { // shipping or pickup: what is asked, and what it costs
    fetching = on; form.elements.way.value = on ? 'pickup' : 'shipping'
    $('[data-pickup-says]', form).hidden = !on
  }
  // The shop does not offer it any more while this page is still open.
  noPickup = () => { choose(false); $('.order-way', form).remove() }
  const wrong = (k, text) => { const f = field(k); $(`#order-${k}-wrong`).textContent = text; if (text) f.setAttribute('aria-invalid', 'true'); else f.removeAttribute('aria-invalid') }
  form.addEventListener('input', (e) => {
    if (e.target === select) { country = select.value; chosen = true; show(); const n = phones?.without(field('phone').value, country); if (n !== undefined) field('phone').value = n; wrong('phone', '') }
    if (e.target === field('phone')) follow()
    if (e.target.name === 'way') { choose(e.target.value === 'pickup'); quote = null; draw(); ask(0); if (fetching) $('[data-pickup-says]', form).scrollIntoView({ block: 'nearest' }) }
    // Which country only a guess of ours chose is not kept as hers.
    draft.set(JSON.stringify({ ...Object.fromEntries(FIELDS.map((k) => [k, field(k).value])), ...(chosen && country ? { country } : {}), ...(fetching ? { fetching } : {}) })); if (FIELDS.includes(e.target.name)) wrong(e.target.name, ''); says.textContent = ''
  })
  $('[data-back]', form).addEventListener('click', () => { go('bag'); $('[data-order]', view.bag)?.focus() })
  let busy = false
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    if (busy) return
    says.textContent = ''
    const v = Object.fromEntries(FIELDS.map((k) => [k, field(k).value.trim()]))
    const missing = { name: v.name ? '' : B.form.needName, email: !v.email ? B.form.needEmail : field('email').validity.typeMismatch || !/@.+\../.test(v.email) ? B.form.wrongEmail : '', phone: !/\p{Nd}/u.test(v.phone) ? B.form.needPhone : phones?.wrongWith(v.phone, country, B.form) || '', address: v.address ? '' : B.form.needAddress, note: '' }
    for (const k of FIELDS) wrong(k, missing[k])
    const first = FIELDS.find((k) => missing[k])
    if (first) return (first === 'phone' && missing.phone === B.form.needCountry ? select : field(first)).focus()
    busy = true; send.setAttribute('aria-disabled', 'true'); send.textContent = B.sending
    const pieces = bagCount()
    try {
      const answer = await sendOrder({ ...v, pickup: fetching, country, coupon: quote?.coupon ? coupon : '', total: sums().total, website: field('website').value })
      sent = { ...answer, name: v.name, pieces, pickup: fetching }; keepLink(answer)
      form.reset(); if (fetching) choose(false); show(); draft.set(''); kept.set(''); coupon = ''; couponSays = ''; quote = null; of = ''; notes = []
      done()
    } catch (err) {
      if (err.quote) { notes = []; const told = take(err.quote); if (!told) notes = [B.news.changed]; go('bag'); draw(); view.bag.scrollTop = 0; $('.bag-lines', view.bag)?.scrollTo(0, 0); say(notes.join(' ')) } else {
        let spot = null
        for (const k of FIELDS) if (err.fields?.[k]) { wrong(k, err.fields[k]); spot ??= k }
        says.textContent = err.message
        if (spot) field(spot).focus()
      }
    } finally { busy = false; send.removeAttribute('aria-disabled'); send.textContent = B.send }
  })
}
/** The order is there: its number on a tag, and what happens next. */
function done() {
  const D = B.done
  view.done.innerHTML = `<div class="done"><p class="bag-none" tabindex="-1">${D.thanks(esc(apart(sent.name)))}</p>
    <p class="done-tag"><span class="ptag is-large"><span class="ptag-paper"><span class="ptag-now"><small>${D.number}</small> <b>${esc(sent.number)}</b></span></span><i class="ptag-thread"></i></span></p>
    <p>${orders.says ? D.here : D.next(sent.pickup)}</p>${orders.says ? `<p class="order-says"${auto(orders.says)}>${esc(orders.says)}</p>` : ''}${sent.link ? `<div class="done-link field-box"><label class="field-label" for="done-link">${D.follow}</label><div class="coupon-in"><input class="field" id="done-link" type="text" readonly dir="ltr" value="${esc(sent.link)}" aria-describedby="done-keep"><button type="button" class="btn is-quiet" data-copy-link>${D.copy}</button></div><p class="hint" id="done-keep">${D.keep}</p><a class="link" href="${esc(new URL(sent.link).pathname)}">${D.see}</a></div>` : `<p>${D.keepNumber}</p>`}
    ${sent.whatsapp ? `<a class="btn done-chat" href="${esc(sent.whatsapp)}" target="_blank" rel="noopener" aria-label="${D.chatOn}">${SIGNS.whatsapp}<span>${D.chat}</span></a>` : ''}
    <button type="button" class="link" data-close>${D.on}</button></div>`
  go('done')
  $('.ptag', view.done).classList.add('is-swinging')
  $('.bag-none', view.done).focus()
  say(`${D.title}. ${D.number} ${sent.number}`)
}
view.done.addEventListener('focusin', (e) => { if (e.target.id === 'done-link') e.target.select() })
view.done.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-copy-link]')
  if (!b) return
  const f = $('#done-link', view.done)
  try { await navigator.clipboard.writeText(f.value) } catch { f.focus(); f.select(); return } // marked, ready to be copied by hand
  b.textContent = B.done.copied; say(B.done.copied)
  setTimeout(() => { b.textContent = B.done.copy }, 2400)
})
