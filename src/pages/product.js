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

// Pictures: swiped on a phone, looked at closely on a click
const strip = $('[data-gallery]', root)
const dots = $$('.gallery-at i', root)
if (dots.length) strip.addEventListener('scroll', () => { const at = Math.round(Math.abs(strip.scrollLeft) / strip.clientWidth); dots.forEach((d, i) => d.classList.toggle('is-on', i === at)) }, { passive: true })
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
