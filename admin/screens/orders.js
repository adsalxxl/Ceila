// All orders, newest first, and what waits for the owner.
import { h, fill, icon } from '../dom.js'
import { T } from '../texts.js'
import { api, shop, load } from '../api.js'
import { toast, failed, openDialog, picks, empty } from '../ui.js'
import { money } from '../format.js'
import { whenText, dayName, dayOf } from '../when.js'
import { news } from '../main.js'
import { linePicture } from '../strand.js'

const O = T.orders
const view = { state: '', q: '', scroll: 0, fresh: null }
export const freshOrder = (number) => { view.fresh = number; view.state = view.q = ''; view.scroll = 0 }
export const stateMark = (s, pickup) => h('span', { class: `state is-${s}` }, s === 'done' && icon('check', 16), s === 'sent' && pickup ? T.order.ready : O.states[s])
/** Opens orders after one question. Resolves true when they are open. */
export async function openOrders() {
  const yes = await openDialog('sheet ask', (close) => [h('h2', {}, O.openAsk), h('p', {}, O.openAskText), h('a', { class: 'link', href: '#/shop?to=orders', onclick: () => close(false) }, O.words),
    h('div', { class: 'ask-do' }, h('button', { class: 'btn is-quiet', type: 'button', autofocus: true, onclick: () => close(false) }, O.openNo), h('button', { class: 'btn', type: 'button', onclick: () => close(true) }, O.open))], { label: O.openAsk })
  if (!yes) return false
  try { shop.settings = await api('PATCH', '/settings', { orders: { ...shop.settings.orders, open: true } }) } catch (e) { failed(e); return false }
  toast(O.opened, { label: T.nav.store, href: '/' })
  return true
}

export async function ordersScreen() {
  const ask = (before) => api('GET', `/orders?${new URLSearchParams({ ...(view.state ? { state: view.state } : {}), ...(view.q ? { find: view.q } : {}), ...(before ? { before } : {}) })}`)
  let [got] = await Promise.all([ask(), load('settings')]), turn = 0, wait
  let list = got.orders
  const rows = h('ul', { class: 'rows is-orders' }), none = h('div'), closed = h('div'), older = h('button', { class: 'tool older', type: 'button', onclick: () => more() }, O.older)
  const live = h('p', { class: 'sr', role: 'status' })
  const search = h('input', { type: 'search', class: 'search', placeholder: O.find, 'aria-label': O.find, autocomplete: 'off', enterkeyhint: 'search', dir: 'auto', value: view.q, oninput: () => { clearTimeout(wait); wait = setTimeout(() => { view.q = search.value.trim(); again() }, 250) } })
  search.addEventListener('keydown', (e) => { if (e.key === 'Enter') search.blur() })
  const states = () => [['', O.all], ...['new', 'making', 'sent', 'done', 'cancelled'].map((s) => [s, O.states[s], got.counts[s]])]
  const pick = picks({ label: O.show, options: states(), value: view.state, cls: 'is-row', onchange: (s) => { view.state = s; again() } })
  const again = async () => {
    const mine = ++turn
    rows.classList.add('is-waiting')
    try { const g = await ask(); if (mine !== turn) return; got = g; list = g.orders; paint(); live.textContent = O.found(list.length) } catch (e) { if (mine === turn) failed(e) } finally { if (mine === turn) rows.classList.remove('is-waiting') }
  }
  const more = async () => { try { got = { ...await ask(list.at(-1).number) }; list = [...list, ...got.orders]; paint() } catch (e) { failed(e) } }

  const row = (o) => {
    const name = o.name || (o.source === 'owner' ? O.elsewhere : O.noName)
    return h('li', { class: `row is-order${o.state === 'cancelled' ? ' is-off' : ''}${o.number === view.fresh ? ' is-fresh' : ''}`, data: { id: o.number } },
      linePicture(o.lines?.[0]),
      h('span', { class: 'row-text' }, h('a', { class: 'row-name', href: `#/orders/${o.number}`, dir: 'auto' }, name),
        h('span', { class: 'row-sub' }, h('span', {}, O.pieces(o.pieces)), h('span', {}, o.source === 'owner' ? dayName(o.day || dayOf(o.at)) : whenText(o.at)))),
      h('span', { class: 'row-end' }, h('span', { class: 'row-price' }, money(o.total)), o.state !== 'cancelled' && h('span', { class: `pay${o.paid ? ' is-paid' : ''}` }, o.paid ? O.paid : O.notPaid)),
      h('span', { class: 'row-state' }, stateMark(o.state, o.pickup), o.short && ['new', 'making'].includes(o.state) && h('span', { class: 'mark is-short' }, icon('alert', 16), O.short)))
  }
  function paint() {
    news(got.counts.new)
    pick.set(states(), view.state)
    fill(closed, !shop.settings.orders?.open && h('div', { class: 'note is-closed' }, h('div', {}, h('b', {}, O.closed), h('p', {}, O.closedText)), h('button', { class: 'btn', type: 'button', onclick: async () => { if (await openOrders()) paint() } }, O.open)))
    const any = list.length || view.q || view.state
    fill(rows, list.map(row)); rows.hidden = !list.length; older.hidden = !got.more
    tools.hidden = !any; writeBtn.hidden = !any
    const write = () => h('a', { class: 'btn', href: '#/orders/new' }, icon('pen', 20), O.write)
    fill(none, !list.length && (view.q ? empty({ title: O.noMatch, text: O.noMatchText, action: reset() }) : view.state ? empty({ title: O.noneOf[view.state], text: '', action: reset() }) : empty({ title: O.none, text: O.noneText, action: write() })))
  }
  const reset = () => h('button', { class: 'btn is-quiet', type: 'button', onclick: () => { view.q = view.state = search.value = ''; again() } }, O.reset)
  const writeBtn = h('a', { class: 'btn add-btn', href: '#/orders/new' }, icon('pen', 20), O.write)
  const tools = h('div', { class: 'tools is-orders' }, h('div', { class: 'search-box' }, icon('search', 20), search), pick.el)
  const node = h('div', { class: 'list-screen' }, h('div', { class: 'head-line' }, h('h1', {}, O.title), writeBtn), closed, tools, rows, none, older, live)
  paint()
  const seen = view.fresh; setTimeout(() => { if (view.fresh === seen) view.fresh = null }, 2500)
  let at = view.scroll
  const onScroll = () => { at = scrollY }
  // Somebody may order while this is open.
  const onNew = () => { if (!view.q && scrollY < 200) again() }
  addEventListener('ceila-orders', onNew)
  return { title: O.title, node, scroll: view.scroll, shown: () => addEventListener('scroll', onScroll, { passive: true }), leave: () => { view.scroll = at; clearTimeout(wait); removeEventListener('scroll', onScroll); removeEventListener('ceila-orders', onNew) } }
}
