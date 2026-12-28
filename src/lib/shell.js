// What every page shares: bag, search, dialogs.
import { T } from '../texts.js'
import { products, bySlug, categories, tags, money, focus } from './catalogue.js'
import { addLine, seen } from './store.js'
import { auto, apart, fold } from './words.js'
import { priceTag } from './sale.js'
import { WORDS } from './news.js'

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
  list.innerHTML = (terms.length ? found : products.slice(0, 4)).map((p) => `<li><a href="/product/${p.slug}/"><span class="shot">${thumb(p)}</span><span><b${auto(p.name)}>${esc(p.name)}</b><span class="search-price">${p.onSale ? priceTag({ was: money(p.price), now: money(p.now), from: p.customisable ? T.shop.fromWord : '' }) : p.customisable ? T.shop.from(money(p.price)) : money(p.price)}</span>${p.out ? `<span class="gone">${T.shop.soldOut}</span>` : ''}</span></a></li>`).join('')
}
q.addEventListener('input', search)
q.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('a', list)?.click() })
$('[data-open="search"]').addEventListener('click', search)

// A price tag swings once, when it comes into view.
const swing = new IntersectionObserver((list) => { for (const e of list) if (e.isIntersecting) { swing.unobserve(e.target); e.target.classList.add('is-swinging') } }, { threshold: 1, rootMargin: '0px 0px -6% 0px' })
for (const t of $$('main [data-tag]')) swing.observe(t)

// The owner's news: a bar that stays closed once it is closed, a card that is laid on the table once.
const bar = $('[data-news-bar]'), root = document.documentElement
const recall = (key) => { try { return localStorage.getItem(key) } catch { return null } }, note = (key, v) => { try { localStorage.setItem(key, v) } catch { /* then it comes again next time */ } }
if (bar) {
  const room = new ResizeObserver(() => root.style.setProperty('--bar', `${bar.offsetHeight}px`))
  room.observe(bar)
  $('[data-news-close]', bar).addEventListener('click', () => {
    note('ceila.bar', bar.dataset.newsBar)
    room.disconnect(); bar.remove(); root.style.setProperty('--bar', '0px')
    $('.head a, .head button')?.focus({ preventScroll: true })
  })
}
const gift = $('[data-popup]')
if (gift && recall('ceila.popup') !== gift.dataset.popup) {
  const im = $('.gift-photo', gift)
  if (im) im.style.objectPosition = `${im.dataset.x}% ${im.dataset.y}%`
  // Never over something she is doing: another drawer, a word she types, a strand she holds.
  const busy = () => document.hidden || $('dialog[open]') || document.activeElement?.matches('input, textarea, select') || $('.is-held')
  let calm = 0
  const wait = setInterval(() => {
    calm = busy() ? 0 : calm + 1
    if (calm < 6) return
    clearInterval(wait)
    note('ceila.popup', gift.dataset.popup)
    gift.showModal()
  }, 1000)
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-copy]')
  if (!b) return
  const t = $('[data-copy-says]', b)
  try { await navigator.clipboard.writeText(b.dataset.copy) } catch {
    // Without the right to the clipboard the code is marked, ready to be copied by hand.
    getSelection().selectAllChildren($('b', b)); return
  }
  t.textContent = WORDS.copied
  say(`${b.dataset.copy}. ${WORDS.copied}`)
  setTimeout(() => { t.textContent = WORDS.copy }, 2400)
})

// The page of an order is nobody's business, and its address is a key: it is neither counted nor sent anywhere.
if (document.body.dataset.page !== 'order') seen()
// The bag comes after everything else: nothing on the page waits for it.
import('./bag.js')
