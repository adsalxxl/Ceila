// The home page: the order of its parts, which pieces hang on the charm strand, which are "Ready to go as they are", and in what order. Saved with every tap.
import { h, fill, icon } from '../dom.js'
import { T } from '../texts.js'
import { api, shop, load } from '../api.js'
import { toast, failed, menu, sortable } from '../ui.js'
import { pickProducts } from '../pick.js'
import { picture } from './products.js'

const H = T.home, ROOM = { featured: 12, ready: 6 }

export async function homeScreen() {
  const ids = (l) => (l || []).map((x) => x.id ?? x), take = (g) => ({ featured: ids(g.featured), ready: ids(g.ready), parts: g.parts })
  let [now] = await Promise.all([api('GET', '/home').then(take), load('products')])
  const lists = { featured: h('ul', { class: 'lines' }), ready: h('ul', { class: 'lines' }) }, heads = { featured: h('span', { class: 'count' }), ready: h('span', { class: 'count' }) }, adds = {}
  const live = h('p', { class: 'sr', role: 'status' })
  const nameOf = (id) => shop.products.find((p) => p.id === id)?.name || ''
  let last = Promise.resolve()
  async function save(next, said) {
    const was = now
    now = next; paint()
    // One after the other, so that the last tap is what stays.
    last = last.then(() => api('PUT', '/home', next)).then(() => { shop.products = shop.products && [...shop.products]; toast(said, { label: T.common.undo, action: () => save(was, T.common.undone) }) }, (e) => { now = was; paint(); failed(e) })
    return last
  }
  const set = (k, list, said) => save({ ...now, [k]: list }, said)
  const shift = (k, id, by) => { const l = [...now[k]], i = l.indexOf(id); l.splice(i + by, 0, ...l.splice(i, 1)); set(k, l, H.saved); live.textContent = T.common.movedTo(nameOf(id), i + by + 1, l.length); const b = lists[k].querySelector(`[data-id="${id}"] [data-by="${by}"]`), o = lists[k].querySelector(`[data-id="${id}"] [data-by="${-by}"]`), m = lists[k].querySelector(`[data-id="${id}"] .do-more`); (!b.checkVisibility() ? m : b.disabled ? o : b).focus({ preventScroll: true }) }
  const off = (k, id) => set(k, now[k].filter((x) => x !== id), H.isOff(nameOf(id)))
  async function more(k, p, i, near) {
    const did = await menu(T.tags.moreFor(p.name), h('div', { class: 'menu-head' }, picture(p), h('b', { dir: 'auto' }, p.name)), [i > 0 && { id: 'up', icon: 'up', text: T.tags.up }, i < now[k].length - 1 && { id: 'down', icon: 'down', text: T.tags.down }, { id: 'off', icon: 'close', text: H.takeOff }], near)
    if (did === 'up') shift(k, p.id, -1)
    if (did === 'down') shift(k, p.id, 1)
    if (did === 'off') off(k, p.id)
  }
  // The parts of the page, below the hero: their order, and whether they are there at all.
  const partList = h('ul', { class: 'lines is-parts' }), partName = (id) => H.parts[id]
  const setParts = (parts, said) => save({ ...now, parts }, said)
  function shiftPart(id, by) {
    const l = [...now.parts], i = l.findIndex((p) => p.id === id); l.splice(i + by, 0, ...l.splice(i, 1)); setParts(l, H.saved)
    live.textContent = T.common.movedTo(partName(id), i + by + 1, l.length)
    const b = partList.querySelector(`[data-id="${id}"] [data-by="${by}"]`); (b.disabled ? partList.querySelector(`[data-id="${id}"] [data-by="${-by}"]`) : b).focus({ preventScroll: true })
  }
  function showPart(id, on) { setParts(now.parts.map((p) => (p.id === id ? { ...p, on } : p)), (on ? H.partOn : H.partOff)(partName(id))); partList.querySelector(`[data-id="${id}"] input`).focus({ preventScroll: true }) }
  /** Why a part that is switched on is still not on the page. */
  const lacks = (id) => {
    const seen = (l) => l.some((x) => shop.products.some((p) => p.id === x && !p.hidden))
    if (id === 'make' || (id === 'handmade' ? shop.products.some((p) => p.handmade && !p.hidden && p.photos.length) : seen(now[id]))) return ''
    return id === 'handmade' ? H.noHand : H.noPieces
  }
  function paintParts() {
    fill(partList, h('li', { class: 'line is-part is-fixed' }, h('span', { class: 'part-pin' }, icon('lock', 20)), h('span', { class: 'line-text' }, h('b', {}, H.hero), h('span', { class: 'line-count' }, H.heroText))),
      now.parts.map(({ id, on }, i, l) => {
        const name = partName(id), why = on ? lacks(id) : H.partHidden
        return h('li', { class: `line is-part${on ? '' : ' is-off'}`, data: { id } }, h('span', { class: 'grip' }, icon('grip')), h('span', { class: 'line-text' }, h('b', {}, name), why && h('span', { class: 'line-count' }, why)),
          h('span', { class: 'updown' }, h('button', { class: 'round', type: 'button', data: { by: -1 }, disabled: !i, 'aria-label': T.common.up(name), onclick: () => shiftPart(id, -1) }, icon('up', 22)), h('button', { class: 'round', type: 'button', data: { by: 1 }, disabled: i === l.length - 1, 'aria-label': T.common.down(name), onclick: () => shiftPart(id, 1) }, icon('down', 22))),
          h('label', { class: 'tick is-alone' }, h('input', { class: 'switch', type: 'checkbox', role: 'switch', checked: on, 'aria-label': H.showPart(name), onchange: (e) => showPart(id, e.currentTarget.checked) })))
      }))
  }
  sortable(partList, { item: '.is-part[data-id]', handle: '.grip', onDrop: (l) => setParts(l.map((id) => now.parts.find((p) => p.id === id)), H.saved) })
  const add = async (k) => { const got = await pickProducts({ title: H[k], many: true, room: ROOM[k] - now[k].length, skip: now[k], only: (p) => !p.hidden, go: (n) => (n ? H.addN(n) : H.add) }); if (got?.length) set(k, [...now[k], ...got], H.added(got.length)) }
  function paint() {
    paintParts()
    for (const k of ['featured', 'ready']) {
      const l = now[k]
      heads[k].textContent = l.length ? H.of(l.length, ROOM[k]) : ''
      adds[k].disabled = l.length >= ROOM[k]
      fill(lists[k], l.length ? l.map((id, i) => {
        const p = shop.products.find((x) => x.id === id) || { id, name: H.gone, photos: [], hidden: true }
        const why = p.hidden ? H.hidden : p.out || p.soldOut ? H.out : ''
        return h('li', { class: 'line is-home', data: { id } }, h('span', { class: 'grip' }, icon('grip')), picture(p), h('span', { class: 'line-text' }, h('b', { dir: 'auto' }, p.name), why && h('span', { class: 'line-count' }, why)),
          h('span', { class: 'line-do' }, h('button', { class: 'round do-more', type: 'button', 'aria-label': T.tags.moreFor(p.name), 'aria-haspopup': 'dialog', onclick: (e) => more(k, p, i, e.currentTarget) }, icon('more')),
            h('span', { class: 'updown' }, h('button', { class: 'round', type: 'button', data: { by: -1 }, disabled: !i, 'aria-label': T.common.up(p.name), onclick: () => shift(k, id, -1) }, icon('up', 22)), h('button', { class: 'round', type: 'button', data: { by: 1 }, disabled: i === l.length - 1, 'aria-label': T.common.down(p.name), onclick: () => shift(k, id, 1) }, icon('down', 22))),
            h('button', { class: 'round do-off', type: 'button', 'aria-label': H.takeOffThis(p.name), onclick: () => off(k, id) }, icon('close', 22))))
      }) : h('li', { class: 'line-none' }, H.empty[k]))
    }
  }
  for (const k of ['featured', 'ready']) {
    adds[k] = h('button', { class: 'btn is-quiet', type: 'button', onclick: () => add(k) }, icon('plus', 20), H.add)
    sortable(lists[k], { item: '.is-home', handle: '.grip', onDrop: (l) => { set(k, l.map(Number), H.saved) } })
  }
  paint()
  const part = (k) => h('section', {}, h('h2', {}, H[k], ' ', heads[k]), h('p', { class: 'lead' }, H[`${k}Text`]), h('div', { class: 'home-add' }, adds[k]), lists[k])
  return { title: H.title, back: '#/more', backText: T.nav.more, node: h('div', { class: 'two is-home-screen' }, h('h1', {}, H.title), h('section', { class: 'home-order' }, h('h2', {}, H.order), h('p', { class: 'lead' }, H.orderText), partList), part('featured'), part('ready'), live) }
}
