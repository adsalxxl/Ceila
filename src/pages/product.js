import { T } from '../texts.js'
import { $, $$, openDialog, say } from '../lib/shell.js'
import { addLine, todayFor, MAX_QTY } from '../lib/store.js'
import { money, bySlug } from '../lib/catalogue.js'

const root = $('[data-product]')
const slug = root.dataset.product
const form = $('[data-buy]', root)
const out = $('[data-qty]', form)
const add = $('[data-add]', form)
const now = $('[data-now]', form), was = $('[data-was]', form)
const most = Math.min(MAX_QTY, bySlug[slug]?.left ?? MAX_QTY)
let line = () => ({ slug })
let ready = () => true
let picture = async () => null

const qty = () => +out.textContent
form.addEventListener('click', (e) => {
  const step = e.target.closest('[data-step]')
  if (!step) return
  out.textContent = qty() + +step.dataset.step
  $('[data-step="-1"]', form).disabled = qty() <= 1
  $('[data-step="1"]', form).disabled = qty() >= most
})
if (most < 2) { const b = $('[data-step="1"]', form); if (b) b.disabled = true }
let timer
form.addEventListener('submit', async (e) => {
  e.preventDefault()
  if (!ready()) return
  const l = { ...line(), qty: qty() }
  if (l.design) { const pic = await Promise.race([picture(), new Promise((r) => setTimeout(r, 1500, null))]); if (pic) l.pic = pic }
  addLine(l)
  add.textContent = T.product.added
  say(T.product.added)
  clearTimeout(timer)
  timer = setTimeout(() => { add.textContent = T.product.add }, 2400)
  openDialog('bag')
})

// Pictures: one large, chosen by its thumbnail, the arrow keys or a swipe; looked at closely on a click. The strip moves by itself,
// never the page.
const pictures = $('[data-pictures]', root), strip = $('[data-gallery]', pictures), row = $('[data-thumbs]', pictures)
if (row) {
  const thumbs = $$('a', row), slides = $$('.shot', strip), calm = matchMedia('(prefers-reduced-motion: reduce)')
  let at = 0, goal = null, wait
  const mark = (i) => {
    at = i
    thumbs.forEach((a, n) => { if (n === i) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current') })
    slides.forEach((b, n) => { b.tabIndex = n === i ? 0 : -1 })
    const li = thumbs[i].parentNode, left = li.offsetLeft - (row.clientWidth - li.offsetWidth) / 2
    row.scrollTo({ left, behavior: calm.matches ? 'instant' : 'smooth' })
  }
  const go = (i) => {
    const far = Math.abs(i - at) > 1
    goal = i; mark(i)
    strip.scrollTo({ left: i * strip.clientWidth, behavior: far || calm.matches ? 'instant' : 'smooth' })
    clearTimeout(wait); wait = setTimeout(() => { goal = null }, 900)
  }
  // Her own swipe says which one it is; on the way to a chosen one the ones between are not marked.
  strip.addEventListener('scroll', () => { const i = Math.round(strip.scrollLeft / strip.clientWidth); if (i === goal) goal = null; if (goal === null && i !== at) mark(i) }, { passive: true })
  new ResizeObserver(() => strip.scrollTo({ left: at * strip.clientWidth, behavior: 'instant' })).observe(strip)
  row.addEventListener('click', (e) => { const a = e.target.closest('a'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); go(thumbs.indexOf(a)) })
  pictures.addEventListener('keydown', (e) => {
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: thumbs.length - 1 }[e.key]
    if (to === undefined || e.altKey || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    if (!thumbs[to]) return
    const inRow = row.contains(document.activeElement), onSlide = slides.includes(document.activeElement)
    go(to)
    if (inRow || onSlide) (inRow ? thumbs : slides)[to].focus({ preventScroll: true })
  })
  // The others are fetched when she comes near, so that none arrives late.
  const fetchAll = () => { for (const im of $$('img', strip)) im.loading = 'eager' }
  for (const t of ['pointerover', 'touchstart', 'focusin']) pictures.addEventListener(t, fetchAll, { once: true, passive: true })
  mark(0)
  const named = /^#picture-(\d+)$/.exec(location.hash)
  if (named && slides[named[1] - 1]) go(named[1] - 1)
}
const closer = $('[data-closer-view]')
strip.addEventListener('click', (e) => {
  const b = e.target.closest('[data-closer]')
  if (!b) return
  const im = $('img', b), box = b.getBoundingClientRect(), view = $('.closer-in', closer)
  const big = im.cloneNode()
  for (const a of ['loading', 'srcset', 'sizes']) big.removeAttribute(a) // the full picture
  view.replaceChildren(big)
  closer.showModal()
  // Open at the spot she pointed at.
  const x = e.detail ? (e.clientX - box.left) / box.width : 0.5, y = e.detail ? (e.clientY - box.top) / box.height : 0.5
  view.scrollTo(x * view.scrollWidth - view.clientWidth / 2, y * view.scrollHeight - view.clientHeight / 2)
  view.focus()
})
closer && $('.closer-in', closer).addEventListener('click', () => closer.close())

// Her name on it: the strand and the price follow every letter.
const stage = $('[data-strand]', root)
if (stage) {
  const [{ mountNecklace }, D, { wireName }, { keepsake }] = await Promise.all([import('../necklace/index.js'), import('../lib/design.js'), import('../lib/name-input.js'), import('../lib/keepsake.js')])
  const input = $('#piece-name')
  const plain = D.fromProduct(slug)
  let design = plain, name = ''
  const neck = mountNecklace(stage, { design, shape: 'arc' })
  const { tell } = wireName(input, () => plain, (d) => { name = D.nameOf(d); update() })
  const update = () => {
    design = D.withMetal(D.withName(plain, name).design, form.metal?.value || 'gold')
    const n = design.pieces.findIndex(D.isLetter)
    if (n >= 0) design = D.recoloured(design, n, form.letters.value)
    neck.setDesign(design)
    // The sale of the product goes along while she builds.
    const full = D.priceOf(design)
    now.textContent = money(todayFor(slug, full))
    if (was) was.textContent = money(full)
    $('[data-more]', form).href = `/make/?from=${slug}&d=${D.encode(design)}`
  }
  form.addEventListener('change', (e) => { if (e.target.type === 'radio') update() })
  if (input.value) input.dispatchEvent(new Event('input'))
  else update()
  if (location.hash === '#your-name') input.focus()
  line = () => ({ slug, design: D.encode(design) })
  ready = () => {
    if (name || !slug.startsWith('name-')) return true
    input.focus()
    tell(T.product.nameFirst)
    return false
  }
  picture = () => keepsake(design)
}
