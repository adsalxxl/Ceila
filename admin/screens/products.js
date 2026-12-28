// The first screen: everything that is sold, and what is done with it most.
import { h, fill, icon, wide } from '../dom.js'
import { T } from '../texts.js'
import { api, shop, load, keep } from '../api.js'
import { toast, failed, ask, menu, choose, empty, sortable } from '../ui.js'
import { money } from '../format.js'
import { fold } from '../shared/words.js'
import { go } from '../main.js'
import { askSale, saleRuns, saleWords } from '../sale.js'

const P = T.products
const view = { q: '', category: '', tag: '', scroll: 0, fresh: null }
/** The next time the list opens, this one is shown to be new. */
export const markFresh = (id, top) => { view.fresh = id; if (top) { view.scroll = 0; view.q = view.category = view.tag = '' } }
export const showOnly = (what) => { Object.assign(view, { q: '', category: '', tag: '', scroll: 0 }, what); go('#/products') }

export const categoryName = (id) => shop.categories?.find((c) => c.id === id)?.name || ''
export const picture = (p, size = 'small') => { const a = p.photos[0], im = a && h('img', { src: a[size], alt: '', loading: 'lazy', decoding: 'async' }); if (im) im.style.objectPosition = `${a.x}% ${a.y}%`; return h('span', { class: `pic${im ? '' : ' is-none'}` }, im || icon('photo', 22)) }
const priceOf = (p) => { return p.onSale ? [p.customisable && `${T.product.fromWord} `, h('s', {}, money(p.price)), ' ', money(p.now)] : p.customisable ? P.from(money(p.price)) : money(p.price) }

/** Deletes after one question, then offers to take it back, to the same place and as it was. */
export async function removeProduct(p, after) {
  if (!(await ask({ title: P.ask(p.name), text: P.askText, yes: P.askYes, danger: true }))) return false
  try { await api('DELETE', `/products/${p.id}`) } catch (e) { failed(e); return false }
  const order = shop.products?.map((x) => x.id) || []
  if (shop.products) shop.products = shop.products.filter((x) => x.id !== p.id)
  after?.()
  toast(P.isDeleted(p.name), { label: T.common.undo, action: async () => {
    try {
      let back = await api('POST', `/products/${p.id}/restore`)
      if (!p.hidden) back = await api('PATCH', `/products/${p.id}`, { hidden: false })
      keep(back)
      if (order.length) shop.products.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
      after?.(); toast(P.isRestored(p.name))
    } catch (e) { failed(e) }
  } })
  return true
}

export async function productsScreen() {
  const had = shop.products && shop.categories && shop.tags
  const fresh = load('products', 'categories', 'tags')
  if (!had) await fresh
  let ordering = false

  const list = h('ul', { class: 'rows' }), none = h('div'), count = h('p', { class: 'count', role: 'status' })
  const search = h('input', { type: 'search', class: 'search', placeholder: P.search, 'aria-label': P.search, autocomplete: 'off', enterkeyhint: 'search', dir: 'auto', value: view.q, oninput: () => { view.q = search.value; paint() } })
  search.addEventListener('keydown', (e) => { if (e.key === 'Enter') search.blur() })
  const byCategory = choose({ label: P.category, hideLabel: true, options: [], onchange: () => { view.category = byCategory.select.value; paint() } })
  const byTag = choose({ label: P.tag, hideLabel: true, options: [], onchange: () => { view.tag = byTag.select.value; paint() } })
  const filters = () => {
    if (!shop.categories.some((c) => c.id === view.category)) view.category = ''
    if (!shop.tags.some((t) => String(t.id) === view.tag)) view.tag = ''
    byCategory.set([['', P.allCategories], ...shop.categories.map((c) => [c.id, c.name])], view.category)
    byTag.set([['', P.allTags], ...shop.tags.map((t) => [String(t.id), t.name])], view.tag)
    byTag.el.hidden = !shop.tags.length
  }
  const orderBtn = h('button', { class: 'tool', type: 'button', onclick: () => setOrdering(true) }, icon('order', 20), h('span', {}, P.order))
  const chooseBtn = h('button', { class: 'tool', type: 'button', onclick: () => setChoosing(true) }, icon('sale', 20), h('span', {}, P.several))
  const addBtn = h('a', { class: 'btn add-btn', href: '#/products/new' }, icon('plus', 22), P.add)
  const tools = h('div', { class: 'tools' }, h('div', { class: 'search-box' }, icon('search', 20), search), byCategory.el, byTag.el)
  const orderHead = h('div', { class: 'order-head', hidden: true }, h('p', {}, P.orderText), h('button', { class: 'btn', type: 'button', onclick: () => setOrdering(false) }, P.orderDone))
  const heads = h('div', { class: 'heads', 'aria-hidden': 'true' }, h('span', {}, T.product.name), h('span', {}, P.category), h('span', {}, T.product.price), h('span', {}, P.onStore), h('span', {}, P.soldOut))
  const title = h('h1', {}, P.title)

  const update = async (p, change, said) => {
    const old = shop.products.find((x) => x.id === p.id)
    keep({ ...old, ...change }); paintOne(p.id)
    try { keep(await api('PATCH', `/products/${p.id}`, change)); paintOne(p.id); toast(said(p.name), { label: T.common.undo, action: () => update(p, Object.fromEntries(Object.keys(change).map((k) => [k, old[k]])), () => T.common.undone) }) } catch (e) { keep(old); paintOne(p.id); failed(e) }
  }
  const saveOrder = async (ids, said) => {
    const old = shop.products
    shop.products = ids.map((id) => old.find((p) => String(p.id) === String(id)))
    if (said) toast(said)
    try { await api('PUT', '/products/order', { ids: shop.products.map((p) => p.id) }) } catch (e) {
      if (e.code === 'changed') { await load('products').catch(() => {}); toast(T.errors.changed, { error: true }) } else { shop.products = old; failed(e) }
      paint()
    }
  }
  const toTop = (p) => { saveOrder([p.id, ...shop.products.filter((x) => x.id !== p.id).map((x) => x.id)], P.isTop(p.name)); paint() }

  /* Sales: one at a time, or several that were chosen */
  const saleOne = async (p) => { const sale = await askSale({ title: T.sale.title, head: h('p', { class: 'menu-head' }, picture(p), h('b', { dir: 'auto' }, p.name)), sale: saleRuns(p.sale) ? p.sale : null, price: () => p.price, strand: () => p.customisable }); if (sale) update(p, { sale }, T.sale.isOn) }
  async function saleMany(end) {
    const some = shop.products.filter((p) => chosen.has(p.id) && (!end || p.sale))
    const sale = end ? null : await askSale({ title: T.sale.several(some.length), many: some.length })
    if (!end && !sale) return
    const was = some.map((p) => [p.id, p.sale]), put = async (list) => { for (const [id, sale] of list) keep(await api('PATCH', `/products/${id}`, { sale })) }
    try { await put(some.map((p) => [p.id, sale])); setChoosing(false); toast(end ? T.sale.manyOff(some.length) : T.sale.manyOn(some.length), { label: T.common.undo, action: async () => { try { await put(was); paint(); toast(T.common.undone) } catch (e) { failed(e); paint() } } }) } catch (e) { paint(); failed(e) }
  }
  const chosen = new Set()
  let choosing = false
  const chosenText = h('p', { role: 'status' }), saleBtn = h('button', { class: 'btn', type: 'button', onclick: () => saleMany(false) }, T.sale.put), endBtn = h('button', { class: 'btn is-quiet', type: 'button', onclick: () => saleMany(true) }, T.sale.end)
  const chooseBar = h('div', { class: 'choose-bar', hidden: true }, chosenText, h('div', { class: 'choose-do' }, h('button', { class: 'btn is-quiet', type: 'button', onclick: () => setChoosing(false) }, T.common.cancel), endBtn, saleBtn))
  const paintChosen = () => { const l = shop.products.filter((p) => chosen.has(p.id)); chosenText.textContent = l.length ? P.chosen(l.length) : P.chooseText; saleBtn.disabled = !l.length; endBtn.hidden = !l.some((p) => p.sale) }
  function setChoosing(on, id) { choosing = on; chosen.clear(); if (id) chosen.add(id); chooseBar.hidden = !on; paint(); paintChosen(); if (!on) chooseBtn.focus({ preventScroll: true }) }

  async function more(p, near) {
    const did = await menu(P.menu(p.name), h('div', { class: 'menu-head' }, picture(p), h('b', { dir: 'auto' }, p.name)), [
      { href: `#/products/${p.id}`, icon: 'pen', text: P.edit },
      { id: 'hide', icon: p.hidden ? 'eye' : 'hidden', text: p.hidden ? P.show : P.hide },
      { id: 'sold', icon: p.soldOut ? 'check' : 'sold', text: p.soldOut ? P.markBack : P.markSold },
      { id: 'sale', icon: 'sale', text: saleRuns(p.sale) ? T.sale.change : T.sale.put },
      p.sale && { id: 'end', icon: 'close', text: T.sale.end },
      { id: 'copy', icon: 'copy', text: P.copy },
      shop.products[0].id !== p.id && { id: 'top', icon: 'top', text: P.toTop },
      { id: 'order', icon: 'order', text: P.order },
      !p.hidden && { href: p.url, out: true, icon: 'out', text: P.see },
      { id: 'delete', icon: 'bin', text: P.delete, danger: true },
    ], near)
    if (did === 'hide') update(p, { hidden: !p.hidden }, p.hidden ? P.isShown : P.isHidden)
    if (did === 'sold') update(p, { soldOut: !p.soldOut }, p.soldOut ? P.isBack : P.isSold)
    if (did === 'sale') saleOne(p)
    if (did === 'end') update(p, { sale: null }, T.sale.isOff)
    if (did === 'top') toTop(p)
    if (did === 'order') setOrdering(true, p.id)
    if (did === 'delete') removeProduct(p, paint)
    if (did === 'copy') try { const c = await api('POST', `/products/${p.id}/copy`); await load('products'); view.fresh = c.id; paint(); toast(P.isCopied(c.name)); list.querySelector(`[data-id="${c.id}"]`)?.scrollIntoView({ block: 'nearest' }) } catch (e) { failed(e) }
  }

  const flag = (p, key, on, label, change, said) => h('button', { class: 'flag', type: 'button', role: 'switch', 'aria-checked': on, 'aria-label': `${label}: ${p.name}`, data: { key }, onclick: () => update(p, change, said) }, h('i', { class: 'switch' }))
  const shift = (p, by) => {
    const ids = shop.products.map((x) => x.id), i = ids.indexOf(p.id), to = i + by
    if (to < 0 || to >= ids.length) return
    ids.splice(to, 0, ...ids.splice(i, 1))
    saveOrder(ids); paint()
    const btn = list.querySelector(`[data-id="${p.id}"] [data-by="${by}"]`), other = list.querySelector(`[data-id="${p.id}"] [data-by="${-by}"]`)
    ;(btn.disabled ? other : btn).focus({ preventScroll: true })
    list.querySelector(`[data-id="${p.id}"]`).scrollIntoView({ block: 'nearest' })
    count.textContent = T.common.movedTo(p.name, to + 1, ids.length)
  }
  const row = (p, i) => {
    const marks = [p.hidden && h('span', { class: 'mark is-hidden' }, icon('hidden', 16), P.hidden), (p.soldOut || p.out) && h('span', { class: 'mark is-sold' }, P.soldOut), p.onSale && p.sale && h('span', { class: 'mark is-sale' }, saleWords(p.sale)), !p.out && p.stock > 0 && p.stock <= p.low && h('span', { class: 'mark is-low' }, P.left(p.stock))].filter(Boolean)
    const cls = `row${p.hidden ? ' is-off' : ''}${p.id === view.fresh ? ' is-fresh' : ''}`
    if (ordering) return h('li', { class: cls + ' is-ordering', data: { id: p.id } },
      h('span', { class: 'grip' }, icon('grip')), picture(p), h('span', { class: 'row-text' }, h('b', { dir: 'auto' }, p.name)),
      h('span', { class: 'updown' }, h('button', { class: 'round', type: 'button', data: { by: -1 }, disabled: !i, 'aria-label': T.common.up(p.name), onclick: () => shift(p, -1) }, icon('up')), h('button', { class: 'round', type: 'button', data: { by: 1 }, disabled: i === shop.products.length - 1, 'aria-label': T.common.down(p.name), onclick: () => shift(p, 1) }, icon('down'))))
    if (choosing) return h('li', { class: cls + ' is-choosing', data: { id: p.id } }, h('button', { class: 'choose-one', type: 'button', role: 'checkbox', 'aria-checked': chosen.has(p.id), 'aria-label': p.name, data: { key: 'one' }, onclick: () => { if (chosen.has(p.id)) chosen.delete(p.id); else chosen.add(p.id); paintOne(p.id); paintChosen() } }, h('span', { class: 'tick-box' }, icon('check', 18))), picture(p),
      h('span', { class: 'row-text' }, h('b', { dir: 'auto' }, p.name), h('span', { class: 'row-sub' }, marks)), h('span', { class: 'row-price' }, priceOf(p)))
    const btn = h('button', { class: 'round row-more', type: 'button', 'aria-label': P.menu(p.name), 'aria-haspopup': 'dialog', onclick: () => more(shop.products.find((x) => x.id === p.id), btn) }, icon('more'))
    return h('li', { class: cls, data: { id: p.id } },
      picture(p),
      h('span', { class: 'row-text' }, h('a', { class: 'row-name', href: `#/products/${p.id}`, dir: 'auto' }, p.name), h('span', { class: 'row-sub' }, h('span', { class: 'row-cat', dir: 'auto' }, categoryName(p.categoryId)), marks)),
      h('span', { class: 'row-cat2', dir: 'auto' }, categoryName(p.categoryId)),
      h('span', { class: 'row-price' }, priceOf(p)),
      flag(p, 'store', !p.hidden, P.onStore, { hidden: !p.hidden }, p.hidden ? P.isShown : P.isHidden),
      flag(p, 'sold', p.soldOut, P.soldOut, { soldOut: !p.soldOut }, p.soldOut ? P.isBack : P.isSold), btn)
  }
  function paintOne(id) {
    const old = list.querySelector(`[data-id="${id}"]`), i = shop.products.findIndex((p) => p.id === id)
    if (!old || i < 0) return paint()
    const key = old.contains(document.activeElement) && (document.activeElement.dataset.key ? `[data-key="${document.activeElement.dataset.key}"]` : '.row-more')
    const el = row(shop.products[i], i); old.replaceWith(el)
    if (key) el.querySelector(key)?.focus({ preventScroll: true })
  }
  function paint() {
    const all = shop.products, words = fold(view.q).split(/\s+/).filter(Boolean)
    const shown = ordering ? all : all.filter((p) => (!view.category || p.categoryId === view.category) && (!view.tag || p.tagIds.map(String).includes(view.tag)) && words.every((w) => fold(p.name).includes(w)))
    fill(list, shown.map(row))
    count.textContent = shown.length === all.length ? P.count(all.length) : P.found(shown.length, all.length)
    count.hidden = !all.length
    tools.hidden = ordering || !all.length; heads.hidden = ordering || choosing || !shown.length || !wide(); orderHead.hidden = !ordering
    orderBtn.hidden = ordering || choosing || all.length < 2; chooseBtn.hidden = ordering || choosing || all.length < 2
    addBtn.hidden = ordering || choosing || !all.length
    title.textContent = ordering ? P.orderTitle : P.title
    fill(none, all.length ? !shown.length && empty({ title: P.noMatch, text: P.noMatchText, action: h('button', { class: 'btn is-quiet', type: 'button', onclick: () => { view.q = view.category = view.tag = search.value = ''; filters(); paint() } }, P.reset) })
      : empty({ title: P.none, text: P.noneText, action: h('a', { class: 'btn', href: '#/products/new' }, icon('plus', 22), P.add) }))
    list.hidden = !shown.length
  }
  function setOrdering(on, id) {
    ordering = on; choosing = false; chooseBar.hidden = true; paint()
    const el = id && list.querySelector(`[data-id="${id}"]`)
    if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('is-fresh') } else scrollTo(0, 0)
    ;(on ? orderHead.querySelector('button') : orderBtn).focus({ preventScroll: true })
  }
  sortable(list, { item: '.is-ordering', handle: '.grip', onDrop: (ids, el) => { saveOrder(ids); paint(); const n = ids.indexOf(el.dataset.id); count.textContent = T.common.movedTo(shop.products[n].name, n + 1, ids.length) } })

  filters(); paint()
  if (had) { const was = JSON.stringify([shop.products, shop.categories, shop.tags]); fresh.then(() => { if (!ordering && !choosing && node.isConnected && JSON.stringify([shop.products, shop.categories, shop.tags]) !== was) { filters(); paint() } }).catch(() => {}) }
  const seen = view.fresh; setTimeout(() => { if (view.fresh === seen) view.fresh = null }, 2500)
  const node = h('div', { class: 'list-screen' }, h('div', { class: 'head-line' }, title, count, h('span', { class: 'head-tools' }, chooseBtn, orderBtn), addBtn), orderHead, tools, heads, list, none, chooseBar)
  const media = matchMedia('(min-width: 900px)'), onMedia = () => paint(); media.addEventListener('change', onMedia)
  return { title: P.title, node, scroll: view.scroll, leave: () => { view.scroll = scrollAt; media.removeEventListener('change', onMedia); removeEventListener('scroll', onScroll) }, shown: () => { scrollAt = scrollY; addEventListener('scroll', onScroll, { passive: true }) } }
}
let scrollAt = 0
const onScroll = () => { scrollAt = scrollY }
