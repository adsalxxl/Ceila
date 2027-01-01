// One order: who, what to make with which beads, what it costs, and the one next step.
import { h, fill, icon, uid } from '../dom.js'
import { T } from '../texts.js'
import { api, shop, load, drafts } from '../api.js'
import { toast, failed, ask, menu, openDialog, tick } from '../ui.js'
import { money, chatNumber } from '../format.js'
import { whenText, dayName, dayOf } from '../when.js'
import { news, redraw } from '../main.js'
import { between } from '../shared/words.js'
import { strandPicture, partPicture, linePicture } from '../strand.js'

const O = T.order, STEPS = ['new', 'making', 'sent', 'done']
const many = (n) => (n > 1 ? h('span', { class: 'times' }, O.times(n)) : null)
export const partName = (p) => (p.letter ? `${O.letters.slice(0, -1)} ${p.letter}` : p.name)

/** The letters as they stand in the name, large. */
const lettersOf = (l) => { const w = typeof l.letters === 'string' ? l.letters : (l.letters || []).join(''); return w && h('p', { class: 'letters', 'aria-label': `${O.letters}: ${w}` }, [...w].map((c) => h('span', { 'aria-hidden': 'true' }, c))) }

function look(line) {
  openDialog('sheet look', (close) => [h('div', { class: 'sheet-top' }, h('h2', { dir: 'auto' }, line.name), h('button', { class: 'round', type: 'button', autofocus: true, 'aria-label': T.common.close, onclick: () => close() }, icon('close'))), h('div', { class: 'strand-large' }, strandPicture(line.design, line.name)), lettersOf(line)], { label: line.name })
}
function piece(l, on) {
  const drawn = l.design && strandPicture(l.design, l.name)
  const pic = drawn ? h('button', { class: 'line-look', type: 'button', 'aria-label': `${O.larger}: ${l.name}`, onclick: () => look(l) }, drawn, h('span', { class: 'line-zoom' }, icon('search', 18)))
    : linePicture(l)
  const parts = l.parts || []
  return h('li', { class: `order-line${drawn ? ' is-made' : ''}` }, pic,
    h('div', { class: 'line-text' },
      h('div', { class: 'line-name' }, l.productId && on ? h('a', { href: `#/products/${l.productId}`, dir: 'auto' }, l.name) : h('b', { dir: 'auto' }, l.name), h('span', { class: 'line-sum' }, l.was > l.price && h('s', {}, money(l.was * l.qty)), ' ', money(l.sum))),
      many(l.qty), lettersOf(l),
      parts.length > 0 && h('div', { class: 'parts-list' }, h('h3', {}, O.parts, l.qty > 1 && h('small', {}, O.eachOf(l.qty))),
        h('ul', {}, parts.map((p) => h('li', {}, partPicture(p), h('span', { class: 'part-count' }, String(p.count)), h('span', {}, partName(p), ' ', h('small', {}, p.colourName))))))))
}

export async function orderScreen({ id }) {
  let [o] = await Promise.all([api('GET', `/orders/${id}`), shop.settings ? null : load('settings'), shop.products ? null : load('products')])
  const top = h('div', { class: 'order-top' }), stage = h('div', { class: 'order-stage' }), who = h('section', { class: 'order-who' }), them = h('section', { class: 'order-them' }), what = h('section', { class: 'order-what' }), cost = h('section', { class: 'order-cost' }), past = h('details', { class: 'more order-past' }), bar = h('div', { class: 'save-bar order-bar' })
  const living = new Set((shop.products || []).map((p) => p.id))

  const change = async (body, said, undo) => {
    const was = o
    try { o = await api('PATCH', `/orders/${o.number}`, body) } catch (e) { failed(e); return paint() }
    paint()
    if (was.state !== o.state) news(null)
    toast(said, undo && { label: T.common.undo, action: () => change(undo, T.common.undone) })
  }
  /** Looks a few times what became of an email that is just going out. */
  let looking
  function watch(times = 6) {
    clearTimeout(looking)
    if (o.mail?.state !== 'waiting' || !times) return
    looking = setTimeout(async () => { const x = await api('GET', `/orders/${o.number}`).catch(() => null); if (x) { const news = x.mail?.state !== o.mail.state || x.mail?.why !== o.mail.why; o = { ...o, mail: x.mail }; if (news) paint() } watch(times - 1) }, 2500)
  }
  async function mailAgain() { try { o = await api('POST', `/orders/${o.number}/mail`); paint(); toast(O.isSending); watch() } catch (e) { failed(e) } }
  const to = (state) => change({ state }, state === 'sent' && o.pickup ? O.readySaid : O.said[state], { state: o.state })
  async function more(near) {
    const i = STEPS.indexOf(o.state), off = o.state === 'cancelled'
    const did = await menu(O.menu, h('div', { class: 'menu-head' }, h('b', {}, O.title(o.number))), [
      { id: 'print', icon: 'print', text: O.print },
      i > 0 && { id: 'back', icon: 'back', text: o.state === 'done' && o.pickup ? O.backReady : O.back[o.state] },
      i >= 0 && i < 2 && { id: 'done', icon: 'check', text: O.straight },
      off && { id: 'again', icon: 'again', text: O.again },
      (o.phone || o.address || o.name || o.email) && { id: 'wipe', icon: 'person', text: O.wipe, danger: true },
      !off && { id: 'cancel', icon: 'bin', text: O.cancel, danger: true },
    ], near)
    if (did === 'print') print()
    if (did === 'back') to(STEPS[i - 1])
    if (did === 'done') to('done')
    if (did === 'again') to('new')
    if (did === 'cancel' && await ask({ title: O.askCancel, text: O.askCancelText, yes: O.cancelYes, no: O.cancelNo, danger: true })) to('cancelled')
    if (did === 'wipe' && await ask({ title: O.askWipe, text: O.askWipeText, yes: O.wipeYes, danger: true })) {
      try { await api('DELETE', `/orders/${o.number}/details`); o = await api('GET', `/orders/${o.number}`); paint(); toast(O.wiped) } catch (e) { failed(e) }
    }
  }

  function paint() {
    const own = o.source === 'owner', off = o.state === 'cancelled', i = STEPS.indexOf(o.state)
    fill(top, h('h1', { dir: 'auto', tabindex: '-1' }, o.name || (own ? T.orders.elsewhere : O.title(o.number))), h('p', { class: 'lead' }, h('span', { class: 'order-no', dir: 'ltr' }, o.number), ' ', own ? dayName(dayOf(o.at)) : whenText(o.at)))
    // The four stages as pearls on a thread.
    fill(stage, off ? h('p', { class: 'stage-off' }, O.isCancelled) : h('ol', { class: 'thread', 'aria-label': O.progress }, STEPS.map((s, n) => h('li', { class: n < i ? 'is-past' : n === i ? 'is-now' : '', 'aria-current': n === i ? 'step' : null }, h('i'), s === 'sent' && o.pickup ? O.ready : O.steps[s]))))
    const chat = chatNumber(o.phone, shop.settings.contact.whatsapp || shop.settings.contact.phone)
    const hello = encodeURIComponent(O.hello(o.name, o.number))
    fill(who, h('h2', {}, O.customer),
      o.name || o.phone || o.address || o.email ? [
        o.phone && h('p', { class: 'who-phone' }, h('bdi', { dir: 'ltr' }, o.phoneText || o.phone)),
        o.phone && h('div', { class: 'who-do' }, h('a', { class: 'btn is-quiet', href: `tel:${o.phone.replace(/[^\d+]/g, '')}` }, icon('phone', 20), O.call),
          chat && h('a', { class: 'btn is-quiet', href: `https://wa.me/${chat}?text=${hello}`, target: '_blank', rel: 'noopener noreferrer', 'aria-label': O.writeLabel }, icon('whatsapp', 22), O.write)),
        o.phone && !chat && h('p', { class: 'hint' }, O.noCountry),
        o.email && h('p', { class: 'who-mail' }, h('a', { class: 'link', href: `mailto:${encodeURIComponent(o.email).replace('%40', '@')}?subject=${encodeURIComponent(O.mailSubject(o.number))}`, 'aria-label': O.mailTo(o.email) }, icon('mail', 20), h('bdi', { dir: 'ltr' }, o.email))),
        o.pickup && h('div', { class: 'who-says' }, h('h3', {}, O.pickup), h('p', {}, between(o.pickup).replace(/^b/, 'B'))),
        o.address && h('div', { class: 'who-address' }, h('p', { dir: 'auto' }, o.address), h('button', { class: 'round', type: 'button', 'aria-label': O.copyAddress, onclick: () => navigator.clipboard.writeText(o.address).then(() => toast(O.copied), failed) }, icon('copy', 20))),
      ] : h('p', { class: 'hint' }, O.noCustomer),
      o.note && h('div', { class: 'who-says' }, h('h3', {}, O.says), h('p', { dir: 'auto' }, o.note)))
    // The link they follow it with, and what became of the email.
    them.hidden = own || (!o.link && !o.mail?.at)
    const m = o.mail
    fill(them, h('h2', {}, O.forThem),
      o.link && [h('button', { class: 'btn is-quiet', type: 'button', onclick: () => navigator.clipboard.writeText(o.link).then(() => toast(O.linkCopied), failed) }, icon('link', 20), O.copyLink), h('p', { class: 'hint' }, O.linkHint)],
      m && h('div', { class: `them-mail${m.state === 'failed' ? ' is-wrong' : ''}` }, h('p', { role: 'status' }, icon(m.state === 'sent' ? 'check' : m.state === 'failed' ? 'alert' : m.state === 'waiting' ? 'clock' : 'mail', 20), h('span', {}, m.state === 'sent' ? O.mail.sent(whenText(m.at)) : O.mail[m.state], m.why && ` ${m.why}`)),
        m.state === 'off' ? h('a', { class: 'link', href: '#/email' }, O.setUp) : m.again && h('button', { class: 'link', type: 'button', onclick: () => mailAgain() }, m.state === 'none' ? O.sendNow : O.sendAgain)))
    const open = ['new', 'making'].includes(o.state), short = open ? o.short || [] : []
    fill(what, h('h2', {}, open && !own ? O.pieces : O.piecesSold),
      short.length > 0 && h('div', { class: 'note is-short' }, h('div', {}, h('b', {}, icon('alert', 20), O.short), h('ul', {}, short.map((p) => h('li', {}, h('span', { dir: 'auto' }, [partName(p), p.colourName].filter(Boolean).join(', ')), h('span', {}, O.missing(p.count)))))), h('a', { class: 'link', href: '#/stock?tab=parts&only=out' }, O.stock)),
      h('ul', { class: 'order-lines' }, o.lines.map((l) => piece(l, living.has(l.productId)))))
    const line = (a, b, cls) => h('div', { class: cls }, h('dt', {}, a), h('dd', {}, b))
    const code = o.coupon?.code || o.coupon
    const paid = tick({ label: O.paid, checked: o.paid, onchange: () => { const p = paid.input.checked; change({ paid: p }, p ? O.isPaid : O.isUnpaid, { paid: !p }) } })
    const plain = !code && o.shipping === null && own
    fill(cost, h('h2', {}, O.money), h('dl', { class: 'bag' }, !plain && line(O.goods, money(o.goods)), code && line(O.coupon(code), o.off ? `−${money(o.off)}` : O.free), !plain && line(o.pickup ? O.pickup : O.shipping, o.shipping === null || o.shipping === undefined ? O.openShipping : o.shipping === 0 ? O.free : money(o.shipping)), line(O.total, money(o.total), 'is-total')), !off && paid.el)
    fill(past, h('summary', {}, h('span', { class: 'more-title' }, O.history), icon('down', 22)), h('ol', { class: 'past' }, (o.history || []).map((x) => h('li', {}, h('span', {}, x.what), h('span', { class: 'hint' }, whenText(x.at))))))
    const next = off ? null : o.state === 'making' && o.pickup ? O.readyNext : O.next[o.state], dots = h('button', { class: 'btn is-quiet bar-more', type: 'button', 'aria-label': O.menu, 'aria-haspopup': 'dialog', onclick: () => more(dots) }, icon('more'))
    fill(bar, h('div', { class: 'save-do' }, dots, next ? h('button', { class: 'btn', type: 'button', onclick: () => to(STEPS[i + 1]) }, icon(i === 0 ? 'spark' : i === 1 ? 'out' : 'check', 20), next) : off ? h('button', { class: 'btn is-quiet', type: 'button', onclick: () => to('new') }, O.again) : h('p', { class: 'bar-done' }, icon('check', 22), O.isDone)))
  }

  /* Her own note saves itself, and waits on this device while there is no line. */
  const key = `order-${id}`, nid = uid('note'), state = h('span', { class: 'left', role: 'status' })
  const note = h('textarea', { id: nid, rows: 3, dir: 'auto', maxlength: 1000, 'aria-describedby': `${nid}-h`, oninput: () => { state.textContent = ''; drafts.set(key, note.value); clearTimeout(wait); wait = setTimeout(keep, 900) }, onblur: () => keep() })
  let wait, saving = null
  note.value = drafts.get(key) ?? o.ownNote ?? ''
  async function keep() {
    clearTimeout(wait)
    if (saving) await saving
    const v = note.value.trim()
    if (v === (o.ownNote || '')) return drafts.drop(key)
    saving = api('PATCH', `/orders/${o.number}`, { ownNote: v }).then((x) => { o = { ...o, ownNote: x.ownNote, history: x.history }; state.textContent = O.noteSaved; if (note.value.trim() === v) drafts.drop(key) }, (e) => { state.textContent = O.noteWaits; if (e.code !== 'offline') failed(e) }).finally(() => { saving = null })
    return saving
  }
  if (drafts.get(key) !== null) keep()
  const online = () => { if (drafts.get(key) !== null) keep() }
  addEventListener('online', online)
  const mine = h('section', { class: 'order-note' }, h('div', { class: 'label-line' }, h('label', { for: nid }, O.note), state), note, h('p', { class: 'hint', id: `${nid}-h` }, O.noteHint))

  paint(); watch()
  const node = h('div', { class: 'order' }, h('div', { class: 'order-head' }, top, stage), h('div', { class: 'order-side' }, who, them, cost, mine, past), what, bar)
  return { title: O.title(o.number), node, back: '#/orders', backText: T.nav.orders, form: true, leave: () => { clearTimeout(looking); keep(); removeEventListener('online', online) } }
}
