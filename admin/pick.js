// Choosing products: a sheet with a search field and the photos, for sales, the home page, news and written-down orders.
import { h, fill, icon } from './dom.js'
import { T } from './texts.js'
import { shop, load } from './api.js'
import { openDialog } from './ui.js'
import { money } from './format.js'
import { fold } from './shared/words.js'
import { picture } from './screens/products.js'

const P = T.pick
/**
 * Resolves with the chosen ids in the order they were tapped, null when it was closed. `many`: several, up to `room`.
 * `skip`: ids that are not offered. `also`: { text, id } one more line at the end ("Something else").
 */
export async function pickProducts({ title, many = false, room = Infinity, skip = [], go, also, only = () => true }) {
  if (!shop.products) await load('products')
  const all = shop.products.filter((p) => !skip.includes(p.id) && only(p))
  let chosen = []
  return openDialog('sheet picker', (close) => {
    const list = h('ul', { class: 'pick-list' }), none = h('p', { class: 'line-none', hidden: true }, P.none)
    const search = h('input', { type: 'search', class: 'search', placeholder: T.products.search, 'aria-label': T.products.search, autocomplete: 'off', enterkeyhint: 'search', dir: 'auto', oninput: () => paint() })
    const done = many && h('button', { class: 'btn', type: 'button', onclick: () => close(chosen) })
    const line = (p) => {
      const on = chosen.includes(p.id), full = many && !on && chosen.length >= room
      return h('li', {}, h('button', { type: 'button', class: 'pick-item', data: { id: p.id }, 'aria-pressed': many ? on : null, disabled: full, onclick: () => {
        if (!many) return close([p.id])
        chosen = on ? chosen.filter((x) => x !== p.id) : [...chosen, p.id]; paint(); list.querySelector(`[data-id="${p.id}"]`)?.focus({ preventScroll: true })
      } }, picture(p), h('span', { class: 'row-text' }, h('b', { dir: 'auto' }, p.name), h('span', { class: 'row-sub' }, money(p.now ?? p.price), p.hidden && T.products.hidden)), many && h('span', { class: 'tick-box', 'aria-hidden': 'true' }, icon('check', 18))))
    }
    function paint() {
      const words = fold(search.value).split(/\s+/).filter(Boolean), shown = all.filter((p) => words.every((w) => fold(p.name).includes(w)))
      fill(list, shown.map(line), also && h('li', {}, h('button', { type: 'button', class: 'pick-item is-also', onclick: () => close([also.id]) }, icon('pen', 22), h('b', {}, also.text))))
      none.hidden = shown.length > 0
      if (many) { done.textContent = go(chosen.length); done.disabled = !chosen.length }
    }
    paint()
    return [h('div', { class: 'sheet-top' }, h('h2', {}, title), h('button', { class: 'round', type: 'button', 'aria-label': T.common.close, onclick: () => close() }, icon('close'))),
      h('div', { class: 'search-box' }, icon('search', 20), search), none, list, many && h('div', { class: 'picker-do' }, room < Infinity && h('p', { class: 'hint' }, P.room(room)), done)]
  }, { label: title })
}
