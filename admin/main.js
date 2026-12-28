// The frame: where one is, the way around, signing in.
import { h, fill, icon, filled } from './dom.js'
import { T } from './texts.js'
import { api, shop, load, onSignedOut, drafts } from './api.js'
import { openDialog, field, skeleton, empty, storeLink, ask, clearToast } from './ui.js'
import { useCurrency } from './format.js'
import { WORDMARK, WORDMARK_BOX } from './shared/wordmark.js'
import { productsScreen } from './screens/products.js'
import { productScreen } from './screens/product.js'
import { tagsScreen } from './screens/tags.js'
import { shopScreen } from './screens/shop.js'
import { emailScreen } from './screens/email.js'
import { beadsScreen } from './screens/beads.js'
import { ordersScreen } from './screens/orders.js'
import { orderScreen } from './screens/order.js'
import { soldScreen } from './screens/sold.js'
import { stockScreen } from './screens/stock.js'
import { couponsScreen, couponScreen } from './screens/coupons.js'
import { newsScreen, newsItemScreen } from './screens/news.js'
import { homeScreen } from './screens/home.js'
import { numbersScreen } from './screens/numbers.js'
import { moreScreen, deletedScreen, accountScreen } from './screens/more.js'

history.scrollRestoration = 'manual'
const app = document.getElementById('app')
const logo = () => filled(WORDMARK.map(([, d]) => d), `0 0 ${WORDMARK_BOX.join(' ')}`, 'logo')

/* Signing in */
function signInForm(onDone, { user = '', again = false } = {}) {
  const name = field({ label: T.signIn.name, value: user, name: 'username', autocomplete: 'username', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'next' })
  const pass = field({ label: T.signIn.password, type: 'password', name: 'password', autocomplete: 'current-password', dir: 'ltr', enterkeyhint: 'go' })
  const show = h('button', { class: 'show', type: 'button', 'aria-label': T.signIn.showPassword, 'aria-pressed': 'false', onclick: () => {
    const on = pass.input.type === 'password'
    pass.input.type = on ? 'text' : 'password'; show.textContent = on ? T.signIn.hide : T.signIn.show; show.setAttribute('aria-pressed', on); pass.input.focus()
  } }, T.signIn.show)
  const wrap = h('div', { class: 'affix' }); pass.input.replaceWith(wrap); wrap.append(pass.input, show)
  const note = h('p', { class: 'form-note is-error', role: 'alert' }), go = h('button', { class: 'btn is-wide', type: 'submit' }, T.signIn.go)
  let busy = false
  const form = h('form', { class: 'sign-form', novalidate: true, onsubmit: async (e) => {
    e.preventDefault()
    if (busy) return
    note.replaceChildren()
    name.error(name.value.trim() ? '' : T.signIn.needName); pass.error(pass.value ? '' : T.signIn.needPassword)
    if (!name.value.trim()) return name.input.focus()
    if (!pass.value) return pass.input.focus()
    busy = true; go.textContent = T.signIn.going; go.classList.add('is-busy')
    try {
      const r = await api('POST', '/session', { username: name.value.trim(), password: pass.value }, { own: true })
      shop.user = r.user || name.value.trim()
      onDone()
    } catch (x) {
      const t = x.code === 'offline' ? T.signIn.offline : x.status === 429 ? T.signIn.many(Math.max(1, Math.ceil(x.wait / 60))) : x.status === 401 ? T.signIn.wrong : x.message
      fill(note, icon('alert', 20), h('span', {}, t))
      if (x.status === 401) { pass.input.select(); pass.input.focus() }
    }
    busy = false; go.textContent = T.signIn.go; go.classList.remove('is-busy')
  } }, name.el, pass.el, note, go)
  if (user && again) queueMicrotask(() => pass.input.focus())
  return { form, focus: () => (user ? pass : name).input.focus() }
}
function signInPage() {
  document.documentElement.classList.remove('is-form', 'is-spot')
  const { form, focus } = signInForm(start)
  document.title = T.title(T.signIn.title)
  fill(app, h('main', { class: 'sign', id: 'content' }, h('span', { class: 'sign-logo' }, logo()), h('h1', {}, T.signIn.title), form, storeLink()))
  focus()
}
onSignedOut(() => openDialog('sheet again', (close) => {
  const { form } = signInForm(() => close(true), { user: shop.user, again: true })
  return [h('h2', {}, T.signIn.again), h('p', {}, T.signIn.againText), form]
}, { label: T.signIn.again, locked: true }))
export async function signOut() {
  if (guard?.dirty() && !(await mayLeave())) return
  await api('DELETE', '/session', undefined, { own: true })
  drafts.clear(); guard = null; clearToast()
  Object.assign(shop, { products: null, deleted: null, categories: null, tags: null, settings: null })
  frame = null
  history.replaceState(null, '', location.pathname)
  signInPage()
}

/* The frame */
// On a phone the first five at the lower edge, the rest under More; on a computer everything at the side, in groups.
const PLACES = [['orders', 'orders'], ['products', 'products'], ['stock', 'stock'], ['numbers', 'numbers']]
export const GROUPS = [['onStore', [['news', 'news'], ['coupons', 'coupon'], ['home', 'house'], ['tags', 'tag']]], ['settings', [['shop', 'shop'], ['email', 'mail'], ['beads', 'bead'], ['deleted', 'bin'], ['account', 'person']]]]
let frame = null
function buildFrame() {
  const place = ([id, i]) => h('li', {}, h('a', { href: `#/${id}`, data: { place: id } }, icon(i), h('span', {}, T.nav[id]), id === 'orders' && h('span', { class: 'badge', hidden: true })))
  const nav = h('nav', { class: 'nav', 'aria-label': T.nav.label }, h('a', { class: 'nav-logo', href: '#/orders', 'aria-label': `Ceila, ${T.nav.orders}` }, logo()),
    h('ul', { class: 'nav-main' }, PLACES.map(place), h('li', { class: 'nav-more' }, place(['more', 'more']).firstChild)),
    h('div', { class: 'nav-rest' }, GROUPS.map(([g, list]) => h('div', {}, h('h2', { id: `nav-${g}` }, T.nav[g]), h('ul', { 'aria-labelledby': `nav-${g}` }, list.map(place))))), storeLink('/', T.nav.store, 'nav-store'))
  const top = h('header', { class: 'top' }), main = h('main', { class: 'main', id: 'content', tabindex: '-1' })
  fill(app, h('button', { class: 'skip', type: 'button', onclick: () => main.focus() }, T.nav.skip), nav, h('div', { class: 'page' }, top, main))
  return { nav, top, main }
}

/* New orders: the number beside Orders, looked for now and then. */
let waiting = 0
export function news(n) {
  if (n === null) return look()
  waiting = n
  const b = frame?.nav.querySelector('.badge')
  if (b) { b.hidden = !n; fill(b, n > 99 ? '99+' : String(n), h('span', { class: 'sr' }, T.nav.newOnes)) }
}
async function look() {
  const { counts } = await api('GET', '/orders?state=new', undefined, { own: true }).catch(() => ({}))
  if (!counts) return
  const more = counts.new > waiting
  news(counts.new)
  if (more) dispatchEvent(new Event('ceila-orders'))
}
setInterval(() => { if (frame && document.visibilityState === 'visible' && navigator.onLine) look() }, 60000)
document.addEventListener('visibilitychange', () => { if (frame && document.visibilityState === 'visible') look() })

const SCREENS = [
  [/^\/orders$/, ordersScreen, 'orders'], [/^\/orders\/new$/, soldScreen, 'orders'], [/^\/orders\/([\w-]+)$/, orderScreen, 'orders'], [/^\/stock$/, stockScreen, 'stock'], [/^\/numbers$/, numbersScreen, 'numbers'],
  [/^\/products$/, productsScreen, 'products'], [/^\/products\/(new|\d+|[\w-]+)$/, productScreen, 'products'], [/^\/more$/, moreScreen, 'more'],
  [/^\/news$/, newsScreen, 'news'], [/^\/news\/(new|\d+)$/, newsItemScreen, 'news'], [/^\/coupons$/, couponsScreen, 'coupons'], [/^\/coupons\/(new|\d+)$/, couponScreen, 'coupons'],
  [/^\/home$/, homeScreen, 'home'], [/^\/tags$/, tagsScreen, 'tags'], [/^\/shop$/, shopScreen, 'shop'], [/^\/email$/, emailScreen, 'email'], [/^\/beads$/, beadsScreen, 'beads'], [/^\/deleted$/, deletedScreen, 'deleted'], [/^\/account$/, accountScreen, 'account'],
]
const isRest = (place) => GROUPS.some(([, l]) => l.some(([id]) => id === place))
let here = '', before = '', guard = null, turn = 0, cleanup = null
/** A screen that holds typed things registers { dirty(), drop() }. */
export const setGuard = (g) => { guard = g }
async function mayLeave() {
  const yes = await ask({ title: T.product.leave, text: T.product.leaveText, yes: T.product.leaveYes, no: T.product.leaveNo })
  if (yes) { guard?.drop?.(); guard = null }
  return yes
}
/** After saving: back to where one came from, without a second copy of it in the history. */
export function goBack(to) {
  guard = null
  if (before === to) history.back(); else location.replace(to)
}
export const go = (to) => { location.hash = to }

async function route() {
  const to = location.hash || '#/products'
  if (to === here) return
  if (guard?.dirty()) {
    history.pushState(null, '', here)
    if (!(await mayLeave())) return
    return location.replace(to)
  }
  guard = null
  before = here; here = to
  await draw()
}
async function draw() {
  const path = here.slice(1).split('?')[0], mine = ++turn
  const found = SCREENS.map(([re, screen, place]) => ({ m: path.match(re), screen, place })).find((x) => x.m)
  if (!found) { here = ''; return location.replace('#/products') }
  if (!frame) { frame = buildFrame(); news(waiting) }
  for (const a of frame.nav.querySelectorAll('[data-place]')) { if (a.dataset.place === found.place || (a.dataset.place === 'more' && isRest(found.place))) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current') }
  cleanup?.(); cleanup = null
  document.querySelectorAll('dialog[open]').forEach((d) => d.close())
  // Bones only when it takes long enough to be noticed.
  const slow = setTimeout(() => { if (mine === turn) { fill(frame.main, skeleton()); scrollTo(0, 0) } }, 180)
  let s
  try {
    if (!shop.settings) { await load('settings'); useCurrency(shop.settings.currency) }
    s = await found.screen({ id: found.m[1], query: new URLSearchParams(here.split('?')[1] || '') })
  } catch (e) {
    if (e.code === undefined) console.error(e)
    s = { title: T.errors.load.title, node: empty({ title: T.errors.load.title, text: e.status === 404 ? T.product.gone : T.errors.load[e.code === 'offline' ? 'offline' : 'server'], action: h('button', { class: 'btn', type: 'button', onclick: draw }, icon('again', 20), T.common.again) }), back: found.m[1] ? '#/products' : null }
  }
  clearTimeout(slow)
  if (mine !== turn) return s.leave?.()
  cleanup = s.leave || null
  document.title = T.title(s.title)
  document.documentElement.classList.toggle('is-form', !!s.form); document.documentElement.classList.toggle('is-spot', s.back === '#/more')
  fill(frame.top, s.back ? h('a', { class: 'top-back', href: s.back, onclick: (e) => { if (before === s.back) { e.preventDefault(); history.back() } } }, icon('back'), h('span', {}, s.backText || T.nav.back)) : h('span', { class: 'top-logo' }, logo()), storeLink(s.store || '/', s.storeText || T.nav.store))
  fill(frame.main, s.node)
  scrollTo(0, s.scroll || 0)
  if (moved) (s.focus || frame.main).focus({ preventScroll: true })
  moved = true
  s.shown?.()
}
export const redraw = draw
let moved = false

/* Start */
function strip() { const o = document.getElementById('offline'); if (navigator.onLine) o.replaceChildren(); else fill(o, h('p', {}, T.errors.offlineStrip)) }
addEventListener('online', strip); addEventListener('offline', strip); strip()
addEventListener('hashchange', route)
// While the keyboard of a phone is open the bars at the lower edge would only take its room.
addEventListener('focusin', (e) => document.documentElement.classList.toggle('is-typing', e.target.matches?.('input:not([type=checkbox], [type=radio], [type=range], [type=file]), textarea') || false))
addEventListener('focusout', () => document.documentElement.classList.remove('is-typing'))

async function start() {
  here = ''; before = ''
  if (!location.hash) history.replaceState(null, '', await first())
  await route()
  look()
}
/** Right after signing in: where something waits for her. */
async function first() {
  const { counts } = await api('GET', '/orders?state=new').catch(() => ({}))
  waiting = counts?.new || 0
  return waiting ? '#/orders' : '#/products'
}
async function boot() {
  try {
    const s = await api('GET', '/session')
    shop.user = s.user || ''
    if (s.signedIn) await start(); else signInPage()
  } catch (e) {
    fill(app, h('main', { class: 'sign', id: 'content' }, h('span', { class: 'sign-logo' }, logo()), empty({ title: T.errors.load.title, text: T.errors.load[e.code === 'offline' ? 'offline' : 'server'], action: h('button', { class: 'btn', type: 'button', onclick: boot }, T.common.again) })))
  }
}
boot()
