// What every page shares: bag, search, dialogs.
import { T } from '../texts.js'
import { products, bySlug, categories, tags, shipping, money, focus } from './catalogue.js'
import { baseOf, decode, nameOf } from './design.js'
import { savedDesign, onBag, keyOf, priceOfLine, soldOut, bagCount, bagTotal, setQty, addLine, MAX_QTY } from './store.js'
import { flatStrand } from './flat.js'
import { auto, apart, fold } from './words.js'
import { beadRow } from './figure.js'

export const $ = (s, el = document) => el.querySelector(s)
export const $$ = (s, el = document) => [...el.querySelectorAll(s)]
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const live = $('[data-live]')
export const say = (text) => { live.textContent = ''; requestAnimationFrame(() => { live.textContent = text }) }

export function openDialog(id) {
  const d = document.getElementById(id)
  if (!d.open) d.showModal()
}
document.addEventListener('click', (e) => {
  const open = e.target.closest('[data-open]')
  if (open) openDialog(open.dataset.open)
  if (e.target.closest('[data-close]')) e.target.closest('dialog').close()
  if (e.target instanceof HTMLDialogElement) e.target.close() // the area beside the panel
})

const thumb = (p) => { const im = p.photos[0]; return im ? `<img src="${im.small}" alt="" width="${im.width}" height="${im.height}"${focus(im)} loading="lazy">` : '' }

// The second pictures of a grid are fetched when a pointer or the keyboard first gets there.
for (const e of ['pointerover', 'focusin']) document.addEventListener(e, (x) => { if (x.target.closest?.('.goods')) document.documentElement.classList.add('is-pointing') }, { passive: true })

// Once she has typed a name, the pieces that can carry it do.
const hers = nameOf(savedDesign() || { pieces: [] }).toLowerCase()
if (hers) for (const e of $$('[data-beads]')) e.innerHTML = beadRow(hers)

// Straight from a grid into the bag, without leaving the grid
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-add-slug]')
  if (!b) return
  addLine({ slug: b.dataset.addSlug })
  const t = $('span', b) || b
  t.textContent = T.product.inBag
  b.classList.add('is-in')
  say(`${apart(bySlug[b.dataset.addSlug].name)}. ${T.product.added}`)
  clearTimeout(b.timer)
  b.timer = setTimeout(() => { t.textContent = T.product.add; b.classList.remove('is-in') }, 2400)
})

// Bag
const bag = $('[data-bag]')
const row = (what, sum) => `<p class="bag-sum"><span>${what}</span><span>${sum}</span></p>`
/** Goods, shipping once per order, total. */
function sums() {
  const goods = bagTotal(), { price, note } = shipping, known = price !== null && bagCount() > 0
  return `<div>${known ? row(T.bag.goods, money(goods)) + row(T.bag.shipping, price ? money(price) : T.bag.free) : ''}
    <p class="bag-total"><span>${T.bag.total}</span><span>${money(goods + (known ? price : 0))}</span></p>
    ${price === null ? `<p class="hint">${T.bag.later}</p>` : ''}${note ? `<p class="hint"${auto(note)}>${esc(note)}</p>` : ''}</div>`
}
onBag((lines, ok = true) => {
  const n = bagCount()
  const count = $('[data-bag-count]')
  count.hidden = !n
  count.textContent = n
  $('[data-open="bag"]').setAttribute('aria-label', T.bag.open(n))
  const focus = bag.contains(document.activeElement) ? [document.activeElement.closest('[data-key]')?.dataset.key, document.activeElement.dataset.do] : null
  bag.innerHTML = lines.length
    ? `<ul class="bag-lines">${lines.map((l) => {
        const p = bySlug[l.slug]
        const d = p ? null : decode(l.design)
        const name = p ? p.name : T.make.yours(baseOf(d.base).name, nameOf(d))
        const href = p ? `/product/${p.slug}/` : `/make/?d=${l.design}`
        return `<li class="bag-line${soldOut(l) ? ' is-gone' : ''}" data-key="${esc(keyOf(l))}">
          <a class="shot${d ? ' is-made' : ''}" href="${href}" tabindex="-1" aria-hidden="true">${p ? thumb(p) : l.pic ? `<img src="${esc(l.pic)}" alt="">` : flatStrand(d, 160, 200)}</a>
          <div class="bag-text"><a href="${href}"${auto(name)}>${esc(name)}</a><span>${money(priceOfLine(l) * l.qty)}</span></div>
          <div class="bag-do">${soldOut(l) ? `<span class="gone">${T.bag.soldOut}</span>` : `<div class="qty" role="group" aria-label="${T.product.qty}"><button type="button" data-do="less" aria-label="${T.product.less}"${l.qty < 2 ? ' disabled' : ''}>−</button><output>${l.qty}</output><button type="button" data-do="more" aria-label="${T.product.more}"${l.qty >= MAX_QTY ? ' disabled' : ''}>+</button></div>`}
          <button type="button" class="link" data-do="remove" aria-label="${T.bag.remove} ${esc(apart(name))}">${T.bag.remove}</button></div></li>`
      }).join('')}</ul>
      <div class="bag-end">${sums()}
      <button class="btn" type="button" disabled>${T.bag.checkout}</button><p class="hint">${ok ? T.bag.note : T.bag.full}</p></div>`
    : `<div class="bag-empty"><p class="bag-none">${T.bag.empty}</p><p>${T.bag.emptyText}</p><p class="row"><a class="btn" href="/shop/">${T.bag.shop}</a><a class="link" href="/make/">${T.bag.make}</a></p></div>`
  if (focus) {
    const row = $$('[data-key]', bag).find((r) => r.dataset.key === focus[0])
    const same = row && $(`[data-do="${focus[1]}"]:not(:disabled)`, row)
    ;(same || (row && $('[data-do="more"]', row)) || $('a.btn, [data-do]', bag))?.focus()
  }
})
bag.addEventListener('click', (e) => {
  const what = e.target.closest('[data-do]')?.dataset.do
  if (!what) return
  const row = e.target.closest('[data-key]')
  const qty = +$('output', row)?.textContent || 0
  setQty(row.dataset.key, what === 'remove' ? 0 : qty + (what === 'more' ? 1 : -1))
})

// Search
const q = $('#q')
const list = $('[data-search-list]')
const named = (list, ids) => list.filter((x) => ids.includes(x.id)).map((x) => x.name).join(' ')
const words = (p) => fold(`${p.name} ${p.text} ${named(categories, [p.kind])} ${named(tags, p.tagIds)} ${p.handmade ? T.shop.handmade : ''} ${p.customisable ? T.shop.customisable : ''}`)
const search = () => {
  const terms = fold(q.value).split(/\s+/).filter(Boolean)
  const score = (p) => terms.filter((t) => fold(p.name).includes(t)).length
  const found = products.filter((p) => terms.every((t) => words(p).includes(t.length > 4 ? t.replace(/(ies|y|s)$/, '') : t))).sort((a, b) => score(b) - score(a))
  $('[data-search-count]').textContent = !terms.length ? '' : found.length ? T.search.count(found.length) : T.search.none(apart(q.value.trim()))
  list.innerHTML = (terms.length ? found : products.slice(0, 4)).map((p) => `<li><a href="/product/${p.slug}/"><span class="shot">${thumb(p)}</span><span><b${auto(p.name)}>${esc(p.name)}</b>${p.customisable ? T.shop.from(money(p.price)) : money(p.price)}${p.soldOut ? `<span class="gone">${T.shop.soldOut}</span>` : ''}</span></a></li>`).join('')
}
q.addEventListener('input', search)
q.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('a', list)?.click() })
$('[data-open="search"]').addEventListener('click', search)
