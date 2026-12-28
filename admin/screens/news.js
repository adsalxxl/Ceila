// News: a bar at the top of the store or a card that comes up once. What runs now, and the real thing in a small window beside the form.
import { h, fill, icon } from '../dom.js'
import { T } from '../texts.js'
import { api, shop, load, sendPhoto } from '../api.js'
import { toast, failed, ask, menu, empty, field, tick, picks, choose, dayField, openDialog } from '../ui.js'
import { itemForm } from '../form.js'
import { today, daysFrom, dayText } from '../when.js'
import { bar as barHtml, popup as popupHtml } from '../shared/news.js'
import { couponWords, runMark } from './coupons.js'

const N = T.news
const LOOKS = ['cherry', 'blush']
const daysOf = (n) => { const from = n.from && daysFrom(today(), n.from) > 0; return [from && N.fromDay(dayText(n.from)), n.until && N.untilDay(dayText(n.until))].filter(Boolean).join(', ') || N.always }
const wordsOf = (n) => n.title || n.text

/* A page of the store in a small window, without its scripts; the news is put into it by the store's own code. */
const SIZES = { phone: [390, 700], computer: [1280, 760] }
function preview() {
  let size = matchMedia('(min-width: 1120px)').matches ? 'computer' : 'phone', now = null, drawn = ''
  const frame = h('iframe', { src: '/shop/', title: N.preview, sandbox: 'allow-same-origin', tabindex: '-1', inert: true, scrolling: 'no', loading: 'eager' }), box = h('div', { class: 'glass' }, frame)
  const pick = picks({ label: N.preview, options: [['phone', N.phone], ['computer', N.computer]], value: size, onchange: (s) => { size = s; fit() } })
  const fit = () => {
    const [w, hi] = SIZES[size], room = box.parentElement?.clientWidth || 320, scale = Math.min(size === 'phone' ? 0.82 : 1, room / w)
    Object.assign(frame.style, { width: `${w}px`, height: `${hi}px`, transform: `scale(${scale})` }); Object.assign(box.style, { width: `${w * scale}px`, height: `${hi * scale}px` })
  }
  function draw() {
    const d = frame.contentDocument
    if (!d?.body || !now || !d.querySelector('main')) return
    if (!d.getElementById('news-css')) d.head.append(Object.assign(d.createElement('link'), { id: 'news-css', rel: 'stylesheet', href: '/admin/shared/news.css' }))
    const isBar = now.kind === 'bar', html = isBar ? barHtml(now) : popupHtml(now)
    let card = d.querySelector('dialog.gift')
    if (html === drawn && (isBar ? d.querySelector('[data-news-bar]') : card)) return
    drawn = html
    d.querySelectorAll(isBar ? '[data-news-bar], dialog' : '[data-news-bar], dialog:not(.gift)').forEach((e) => e.remove())
    if (isBar) { const t = d.createElement('template'); t.innerHTML = html; return d.body.prepend(t.content) }
    // The card stays open and only its words change: a dialog that opens takes the cursor out of the field she is typing in.
    const at = document.activeElement
    if (!card) { card = d.createElement('dialog'); card.className = 'gift'; d.body.append(card) }
    card.innerHTML = html
    const photo = card.querySelector('.gift-photo')
    if (photo) photo.style.objectPosition = `${photo.dataset.x}% ${photo.dataset.y}%`
    if (!card.open) { card.showModal(); if (document.activeElement !== at) at?.focus({ preventScroll: true }) }
  }
  frame.addEventListener('load', () => { drawn = ''; draw() })
  const seen = new ResizeObserver(fit); requestAnimationFrame(() => { fit(); if (box.parentElement) seen.observe(box.parentElement) })
  return { el: h('div', { class: 'glass-box' }, pick.el, h('div', { class: 'glass-room' }, box)), show: (n) => { now = n; draw() }, fit, stop: () => seen.disconnect() }
}

export async function newsScreen() {
  let all = (await api('GET', '/news')).news
  const running = h('div', { class: 'running' }), list = h('ul', { class: 'rows' }), none = h('div'), add = h('a', { class: 'btn add-btn', href: '#/news/new' }, icon('plus', 22), N.add)
  const again = async () => { all = (await api('GET', '/news')).news; paint() }
  const change = async (n, body, said, undo) => { try { await api('PATCH', `/news/${n.id}`, body); await again(); toast(said, undo && { label: T.common.undo, action: () => change(n, undo, T.common.undone) }) } catch (e) { failed(e) } }
  async function more(n, near) {
    const did = await menu(N.menu, h('div', { class: 'menu-head' }, h('b', { dir: 'auto' }, wordsOf(n))), [{ href: `#/news/${n.id}`, icon: 'pen', text: N.edit }, { id: 'on', icon: n.on ? 'hidden' : 'eye', text: n.on ? N.switchOff : N.switchOn }, { id: 'delete', icon: 'bin', text: T.common.delete, danger: true }], near)
    if (did === 'on') change(n, { on: !n.on }, n.on ? N.isOff : N.isOn, { on: n.on })
    if (did === 'delete') removeNews(n, again)
  }
  /** Of each kind the newest that runs is the one on the store. */
  const shown = (kind) => all.filter((n) => n.kind === kind && n.state === 'runs').sort((a, b) => b.id - a.id)[0]
  function paint() {
    fill(running, h('h2', {}, N.now), h('ul', {}, ['bar', 'popup'].map((k) => { const n = shown(k); return h('li', { class: n ? 'is-there' : '' }, h('span', { class: 'run-kind' }, N.kinds[k]), n ? h('a', { href: `#/news/${n.id}`, dir: 'auto' }, wordsOf(n)) : h('span', { class: 'hint' }, N.nothing)) })))
    fill(list, all.map((n) => { const btn = h('button', { class: 'round row-more', type: 'button', 'aria-label': `${N.menu}: ${wordsOf(n)}`, 'aria-haspopup': 'dialog', onclick: () => more(n, btn) }, icon('more'))
      const behind = n.state === 'runs' && shown(n.kind) !== n
      return h('li', { class: `row is-news${['runs', 'waits'].includes(n.state) ? '' : ' is-off'}` }, h('span', { class: 'news-kind', 'aria-hidden': 'true' }, h('i', { class: `mini is-${n.kind}` })), h('span', { class: 'row-text' }, h('a', { class: 'row-name', href: `#/news/${n.id}`, dir: 'auto' }, wordsOf(n)), h('span', { class: 'row-sub' }, runMark(n.state, N.states), h('span', {}, N.kinds[n.kind]), h('span', {}, daysOf(n))), behind && h('span', { class: 'row-sub' }, N.behind)), btn) }))
    list.hidden = add.hidden = running.hidden = !all.length
    fill(none, !all.length && empty({ title: N.none, text: N.noneText, action: h('a', { class: 'btn', href: '#/news/new' }, icon('plus', 22), N.add) }))
  }
  paint()
  return { title: N.title, back: '#/more', backText: T.nav.more, node: h('div', { class: 'list-screen is-narrow' }, h('div', { class: 'head-line' }, h('h1', {}, N.title), add), running, list, none) }
}
async function removeNews(n, after) {
  if (!await ask({ title: N.ask, text: N.askText, yes: N.askYes, danger: true })) return false
  try { await api('DELETE', `/news/${n.id}`) } catch (e) { failed(e); return false }
  await after?.(); toast(N.isDeleted); return true
}

/** One picture: choose, see, take off. */
function pictureField(photo, onChange) {
  let now = photo || null, job = null
  const box = h('div', { class: 'one-photo' }), wrong = h('p', { class: 'wrong', role: 'alert' })
  const input = h('input', { type: 'file', accept: 'image/*', class: 'sr', id: 'news-photo', onchange: async () => {
    const f = input.files[0]; input.value = ''
    if (!f) return
    wrong.replaceChildren(); job = sendPhoto(f, (p) => { const b = box.querySelector('progress'); if (b) b.value = p }); paint()
    try { now = await job.done } catch (e) { fill(wrong, icon('alert', 18), h('span', {}, e.code === 'heic' ? T.product.heic(f.name) : e.status === 415 ? T.product.notPhoto(f.name) : e.status === 413 ? T.product.tooLarge(f.name) : e.message)) }
    job = null; paint(); onChange()
  } })
  const paint = () => fill(box, now && h('span', { class: 'pic' }, h('img', { src: now.small, alt: '' })), job ? h('progress', { max: 100, value: 0, 'aria-label': T.product.waiting }) : [input, h('label', { class: 'tool', for: 'news-photo' }, icon('photo', 20), now ? N.otherPicture : N.addPicture), now && h('button', { class: 'tool', type: 'button', onclick: () => { now = null; paint(); onChange() } }, T.common.remove)])
  paint()
  return { el: h('div', { class: 'field-row' }, h('span', { class: 'label' }, N.picture), box, wrong), input, error: () => {}, busy: () => !!job, get value() { return now }, set value(v) { now = v; paint() } }
}

export async function newsItemScreen({ id }) {
  const isNew = id === 'new'
  const [got, coupons] = await Promise.all([isNew ? null : api('GET', '/news'), api('GET', '/coupons'), load('settings', 'products', 'categories')])
  const n = isNew ? { kind: 'bar', title: '', text: '', button: null, coupon: '', photo: null, from: null, until: null, on: true, look: 'cherry' } : got.news.find((x) => String(x.id) === id)
  if (!n) throw Object.assign(new Error(), { code: 'not_found', status: 404 })
  if (n.kind === 'bar' && n.title) Object.assign(n, { text: [n.title, n.text].filter(Boolean).join('. '), title: '' }) // one line is one text
  const kind = h('div', { class: 'kinds', role: 'group', 'aria-label': N.kind }); let kindNow = n.kind
  const paintKind = () => fill(kind, ['bar', 'popup'].map((k) => h('button', { class: 'kind', type: 'button', 'aria-pressed': k === kindNow, onclick: () => { kindNow = k; paintKind(); kind.querySelector('[aria-pressed=true]').focus({ preventScroll: true }); form.changed() } }, h('i', { class: `mini is-${k}` }), h('span', {}, h('b', {}, N.kinds[k]), h('small', {}, N.kindText[k])))))
  paintKind()
  const title = field({ label: N.head, value: n.title || '', max: 60, autocomplete: 'off', autocapitalize: 'sentences', counter: true })
  const text = field({ label: N.text, value: n.text || '', rows: 2, max: 300, autocapitalize: 'sentences' })
  const places = [['/shop/', N.toShop], ['/shop/?tag=on-sale', N.toSale], ['/make/', N.toMake]]
  const categories = (shop.categories || []).filter((c) => c.count).map((c) => [`/shop/?kind=${encodeURIComponent(c.id)}`, c.name]), goods = shop.products.filter((p) => !p.hidden).map((p) => [p.url, p.name])
  const known = [...places, ...categories, ...goods].map(([k]) => k), link0 = n.button?.link || ''
  const to = choose({ label: N.link, value: link0 ? (known.includes(link0) ? link0 : 'own') : '', options: [['', N.noButton], ...places, ...(categories.length ? [{ group: T.tags.categories, options: categories }] : []), ...(goods.length ? [{ group: T.products.title, options: goods }] : []), ['own', N.toOther]], onchange: () => { if (to.select.value && !button.value) button.value = N.look }})
  const own = field({ label: N.address, hint: N.addressHint, value: link0 && !known.includes(link0) ? link0 : '', type: 'text', inputmode: 'url', autocapitalize: 'none', autocomplete: 'off', max: 300, dir: 'ltr' })
  const button = field({ label: N.button, value: n.button?.text || '', max: 30, autocomplete: 'off' })
  const live = coupons.coupons.filter((c) => ['runs', 'waits'].includes(c.state) || c.code === n.coupon)
  const coupon = choose({ label: N.coupon, value: n.coupon || '', options: [['', N.noCoupon], ...live.map((c) => [c.code, `${c.code}: ${couponWords(c)}`])] })
  const photo = pictureField(n.photo, () => form.changed())
  const from = dayField({ label: T.coupons.fromLabel, value: n.from }), until = dayField({ label: T.coupons.untilLabel, value: n.until })
  const look = picks({ label: N.colour, options: LOOKS.map((l) => [l, N.looks[l]]), value: n.look || 'cherry', onchange: () => form.changed() })
  const on = tick({ label: N.on, hint: N.onHint, checked: n.on })
  const read = () => ({ kind: kindNow, title: title.value, text: text.value, to: to.select.value, own: own.value, button: button.value, coupon: coupon.select.value, photo: photo.value, from: from.value, until: until.value, look: look.value, on: on.input.checked })
  const values = (v) => { const link = v.to === 'own' ? v.own.trim() : v.to; return { kind: v.kind, title: v.kind === 'popup' ? v.title.trim() : '', text: v.text.trim(), button: link ? { text: v.button.trim() || N.look, link } : null, coupon: v.coupon || null, photoId: v.kind === 'popup' ? v.photo?.id || null : null, from: v.from || null, until: v.until || null, look: v.look, on: v.on } }
  const show = preview(), aside = h('aside', { class: 'preview is-news', 'aria-label': N.preview }, h('h2', {}, N.preview), show.el)
  const showBtn = h('button', { class: 'btn is-quiet preview-btn', type: 'button', onclick: async () => {
    const d = openDialog('sheet show-news', (close) => [h('div', { class: 'sheet-top' }, h('h2', {}, N.preview), h('button', { class: 'btn is-quiet', type: 'button', autofocus: true, onclick: () => close() }, T.common.close)), show.el], { label: N.preview })
    show.fit(); await d; aside.append(show.el)
  } }, icon('eye', 22), T.product.preview)
  const form = itemForm({
    key: `news-${id}`, cls: 'is-news-form', title: isNew ? N.newTitle : N.editTitle, back: '#/news', label: isNew ? N.go : T.common.save, extra: showBtn, aside,
    fields: { kind: { el: kind, input: kind, error() {} }, title, text, 'button.link': own, 'button.text': button, button: own, coupon, photoId: photo, from, until, look },
    body: [kind, title.el, text.el, h('div', { class: 'button-pair' }, to.el, button.el, own.el), coupon.el, photo.el, h('div', { class: 'field-row' }, h('span', { class: 'label' }, N.colour), look.el), h('div', { class: 'days-pair' }, from.el, until.el), on.el],
    danger: !isNew && h('div', { class: 'danger-line' }, h('button', { class: 'tool is-danger', type: 'button', onclick: () => removeNews(n, () => form.gone()) }, icon('bin', 20), N.askYes)),
    read, write: (v) => { kindNow = v.kind; paintKind(); title.value = v.title; text.value = v.text; to.select.value = v.to; own.value = v.own; button.value = v.button; coupon.select.value = v.coupon; photo.value = v.photo; from.value = v.from; until.value = v.until; look.value = v.look; on.input.checked = v.on },
    onChange: () => {
      const v = read(), all = values(v)
      title.el.hidden = photo.el.hidden = v.kind !== 'popup'; button.el.hidden = !v.to; own.el.hidden = v.to !== 'own'
      show.show({ ...all, id: n.id || 0, title: all.title || (v.kind === 'popup' ? N.head : ''), text: all.text || N.sample, photo: v.kind === 'popup' ? v.photo : null })
    },
    check: (raw) => { const v = values(raw), w = {}
      if (photo.busy()) w.photoId = T.product.waitPhotos
      if (v.kind === 'popup' ? !v.title : !v.text) w[v.kind === 'popup' ? 'title' : 'text'] = N.need
      if (raw.to === 'own' && !/^(https:\/\/[^\s.]+\.\S+|\/\S*)$/.test(raw.own.trim())) w['button.link'] = N.wrongAddress
      if (v.from && v.until && v.until < v.from) w.until = T.coupons.order
      return w },
    send: (raw) => (isNew ? api('POST', '/news', values(raw)) : api('PATCH', `/news/${n.id}`, values(raw))),
    done: (r) => toast(r.state === 'runs' ? N.isRunning : T.common.saved, r.state === 'runs' ? { label: T.nav.store, href: '/' } : undefined),
  })
  return { title: isNew ? N.newTitle : N.editTitle, node: form.el, back: '#/news', backText: N.title, form: true, leave: () => { show.stop(); form.leave() } }
}
