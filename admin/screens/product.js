// Add and edit a product: one form. Photos first, then the few things every product needs, the rest folded away.
import { h, fill, icon, uid } from '../dom.js'
import { T } from '../texts.js'
import { api, shop, load, keep, drafts } from '../api.js'
import { toast, field, tick, choose, saveBar, showErrors, openDialog } from '../ui.js'
import { money, readCount, withSale, readPrice, writePrice, sign, signFirst, same } from '../format.js'
import { fold } from '../shared/words.js'
import { photoField } from '../photos.js'
import { card } from '../card.js'
import { saleField, saleRuns } from '../sale.js'
import { setGuard, goBack, redraw } from '../main.js'
import { markFresh, removeProduct } from './products.js'

const P = T.product
const BLANK = { name: '', price: null, categoryId: '', brief: '', text: '', made: '', fits: '', handmade: false, customisable: false, soldOut: false, hidden: false, onHome: false, sale: null, stock: null, keptIn: '', low: 2, tagIds: [], photos: [] }
const TEXTS = ['name', 'brief', 'text', 'made', 'fits', 'keptIn'], FLAGS = ['handmade', 'customisable', 'soldOut', 'hidden', 'onHome']

/** Tags: those it has, a field to type one, and those there are to tap. The new ones are only made when the product is saved. */
function tagField(chosen, onChange) {
  let has = [...chosen]
  const id = uid('tags'), live = h('p', { class: 'sr', role: 'status' }), chips = h('ul', { class: 'chips' }), offers = h('div', { class: 'offers' })
  const input = h('input', { id, type: 'text', maxlength: 40, dir: 'auto', autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'done', placeholder: P.tagsPlaceholder, 'aria-describedby': `${id}-hint` })
  const known = (name) => shop.tags.find((t) => same(t.name, name))
  const put = (name) => {
    name = name.trim().replace(/\s+/g, ' ')
    if (!name) return
    const t = known(name)
    if (!has.some((x) => same(x.name, name))) { has.push(t ? { id: t.id, name: t.name } : { id: null, name }); live.textContent = P.tagAdded(name) }
    input.value = ''; paint(); onChange()
  }
  const off = (x) => { has = has.filter((y) => y !== x); live.textContent = P.tagRemoved(x.name); paint(); onChange(); input.focus({ preventScroll: true }) }
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); put(input.value) }
    if (e.key === 'Backspace' && !input.value && has.length) off(has[has.length - 1])
  })
  input.addEventListener('input', () => { if (/[,،]/.test(input.value)) { const parts = input.value.split(/[,،]/); const rest = parts.pop(); parts.forEach(put); input.value = rest } paint(); onChange() })
  function paint() {
    const q = fold(input.value.trim()), free = shop.tags.filter((t) => !t.auto && !has.some((x) => x.id === t.id || same(x.name, t.name)))
    fill(chips, has.map((x) => h('li', {}, h('button', { class: 'chip is-on', type: 'button', 'aria-label': P.removeTag(x.name), onclick: () => off(x) }, h('span', { dir: 'auto' }, x.name), icon('close', 16)))))
    chips.hidden = !has.length
    const fits = q ? free.filter((t) => fold(t.name).includes(q)) : [...free].sort((a, b) => b.count - a.count)
    const exact = q && (known(input.value) || has.some((x) => same(x.name, input.value)))
    fill(offers, q && !exact && h('button', { class: 'chip is-new', type: 'button', onclick: () => { put(input.value); input.focus({ preventScroll: true }) } }, icon('plus', 16), h('span', { dir: 'auto' }, shop.tags.length ? P.addNewTag(input.value.trim()) : P.addTag(input.value.trim()))),
      fits.slice(0, 12).map((t) => h('button', { class: 'chip', type: 'button', onclick: () => put(t.name) }, icon('plus', 16), h('span', { dir: 'auto' }, t.name))))
  }
  paint()
  return {
    el: h('div', { class: 'field-row' }, h('div', { class: 'label-line' }, h('label', { for: id }, P.tags)), chips, input, offers, h('p', { class: 'hint', id: `${id}-hint` }, P.tagsHint), live),
    input, value: () => has, finish: () => put(input.value), set: (list) => { has = [...list]; paint() }, error: () => {}, typed: () => input.value.trim(),
  }
}

async function newCategory() {
  return openDialog('sheet ask', (close) => {
    const f = field({ label: P.newCategoryName, max: 40, autocomplete: 'off', enterkeyhint: 'done', autofocus: true })
    return h('form', { novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); e.stopPropagation()
      if (!f.value.trim()) { f.error(T.tags.need); return f.input.focus() }
      try { const c = await api('POST', '/categories', { name: f.value.trim() }); await load('categories'); close(c.id) } catch (x) { f.error(x.code === 'offline' ? T.errors.offlineAction : x.fields?.name || x.message) }
    } }, h('h2', {}, P.newCategoryTitle), f.el, h('div', { class: 'ask-do' }, h('button', { class: 'btn is-quiet', type: 'button', onclick: () => close() }, T.common.cancel), h('button', { class: 'btn', type: 'submit' }, P.newCategoryGo)))
  }, { label: P.newCategoryTitle })
}

export async function productScreen({ id }) {
  const isNew = id === 'new', key = `product-${id}`
  const [p] = await Promise.all([isNew ? { ...BLANK } : api('GET', `/products/${id}`), load('categories', 'tags', ...(shop.products ? [] : ['products']))])
  p.tagIds = p.tagIds.filter((t) => t !== 'on-sale') // looks after itself
  if (p.deletedAt) throw Object.assign(new Error(P.gone), { code: 'not_found', status: 404 })
  const tagsOf = (ids) => ids.map((t) => shop.tags.find((x) => x.id === t)).filter(Boolean).map(({ id, name }) => ({ id, name }))
  let ready = false, saved = false

  /* The fields */
  const photos = photoField({ photos: p.photos, onChange: () => changed() })
  const name = field({ label: P.name, value: p.name, max: 80, autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'next' })
  const price = field({ label: P.price, value: writePrice(p.price), latin: true, inputmode: 'decimal', autocomplete: 'off', enterkeyhint: 'next', cls: 'is-price', ...(signFirst() ? { before: sign() } : { after: sign() }) })
  const category = choose({ label: P.category, options: [], onchange: async () => {
    if (category.select.value === '+') { const c = await newCategory(); categories(c || lastCategory) }
    lastCategory = category.select.value; category.error(''); strands(); changed()
  } })
  let lastCategory = p.categoryId
  const categories = (v) => category.set([['', P.choose], ...shop.categories.map((c) => [c.id, c.name]), ['+', `${P.newCategory}…`]], v)
  categories(p.categoryId)
  const tags = tagField(tagsOf(p.tagIds), () => changed())
  const brief = field({ label: P.brief, hint: P.briefHint, value: p.brief || '', rows: 2, max: 90, counter: true, enterkeyhint: 'next' })
  brief.input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); text.input.focus() } })
  const text = field({ label: P.text, hint: P.textHint, value: p.text || '', rows: 4, max: 1200 })
  const made = field({ label: P.made, hint: P.madeHint, value: p.made || '', max: 160, autocomplete: 'off' }), fits = field({ label: P.fits, hint: P.fitsHint, value: p.fits || '', max: 160, autocomplete: 'off' })
  const flag = (k, hint) => tick({ label: P[k], hint, checked: p[k], onchange: () => { if (k === 'customisable') strands(); changed() } })
  const home = shop.products.filter((x) => x.onHome && !x.hidden && x.id !== p.id).length
  const flags = { handmade: flag('handmade', P.handmadeHint), customisable: flag('customisable', P.customisableHint), soldOut: flag('soldOut', P.soldOutHint), hidden: flag('hidden', P.hiddenHint), onHome: flag('onHome', home >= 6 ? P.onHomeFull : P.onHomeHint) }
  const keptIn = field({ label: T.stock.kept, hint: T.stock.keptHint, value: p.keptIn || '', max: 60, autocomplete: 'off' })
  const texts = { name, brief, text, made, fits, keptIn }
  const stock = field({ label: T.stock.left, hint: T.stock.leftHint, value: p.stock === null || p.stock === undefined ? '' : String(p.stock), latin: true, inputmode: 'numeric', max: 5, autocomplete: 'off', cls: 'is-count' })
  const low = field({ label: T.stock.warn, value: String(p.low ?? 2), latin: true, inputmode: 'numeric', max: 5, autocomplete: 'off', cls: 'is-count' })
  const stockNow = h('span', { class: 'more-now' }), sayStock = () => { const n = readCount(stock.value); stockNow.textContent = [n === null || Number.isNaN(n) ? P.notCounted : P.leftNow(n), keptIn.value.trim()].filter(Boolean).join(', ') }
  const stockBox = h('details', { class: 'more' }, h('summary', {}, h('span', { class: 'more-title' }, P.stock, stockNow), icon('down', 22)), h('div', { class: 'more-in' }, h('div', { class: 'stock-pair' }, stock.el, low.el), keptIn.el))

  /* On sale */
  const saleNow = saleRuns(p.sale) ? p.sale : null
  const sale = saleField({ sale: saleNow, price: () => (flags.customisable.input.checked ? strandPrice() : readPrice(price.value)), strand: () => flags.customisable.input.checked, onChange: () => changed() })
  const saleTick = tick({ label: T.sale.on, hint: T.sale.onHint, checked: !!saleNow, onchange: () => { sale.el.hidden = !saleTick.input.checked; if (saleTick.input.checked) sale.fields['sale.value'].input.focus(); changed() } })
  sale.el.hidden = !saleNow
  const saleValue = () => (saleTick.input.checked ? sale.value() : null)

  /* A price that is worked out */
  const strand = h('p', { class: 'strand-price' }), strandLink = h('a', { class: 'link', href: '#/beads' }, P.strandLink)
  const priceBox = price.el.querySelector('.affix'), strandBox = h('div', { class: 'strand-box', hidden: true }, strand, strandLink)
  priceBox.after(strandBox)
  const locked = () => shop.categories.find((c) => c.id === category.select.value)?.locked
  const strandPrice = () => { const c = shop.categories.find((x) => x.id === category.select.value); return p.customisable && p.categoryId === c?.id ? p.price : c?.strandPrice ?? null }
  function strands() {
    const can = locked(), box = flags.customisable
    if (!can) box.input.checked = false
    box.input.disabled = !can
    box.tip.textContent = can ? P.customisableHint : P.customisableNot(shop.categories.filter((c) => c.locked).map((c) => c.name).join(', '))
    const on = box.input.checked, n = on ? strandPrice() : null
    priceBox.hidden = on; strandBox.hidden = !on
    strand.textContent = n === null ? P.strandPriceSoon : P.strandPrice(money(n))
    if (on) price.error('')
  }
  const priceNow = () => (flags.customisable.input.checked ? strandPrice() : readPrice(price.value))

  /* Folded away, but it says what is set in there */
  const moreNow = h('span', { class: 'more-now' })
  const more = h('details', { class: 'more' }, h('summary', {}, h('span', { class: 'more-title' }, P.more, moreNow), icon('down', 22)),
    h('div', { class: 'more-in' }, made.el, fits.el, h('div', { class: 'ticks' }, flags.handmade.el, flags.customisable.el, flags.soldOut.el, flags.hidden.el, flags.onHome.el)))

  /* The card beside it */
  const stage = h('div', { class: 'stage' })
  const draw = () => fill(stage, card({ name: name.value.trim(), brief: brief.value.trim(), price: priceNow(), photo: photos.first(), handmade: flags.handmade.input.checked, customisable: flags.customisable.input.checked, soldOut: flags.soldOut.input.checked || readCount(stock.value) === 0, sale: saleValue() }))
  const aside = h('aside', { class: 'preview', 'aria-label': P.previewTitle }, h('h2', {}, P.previewTitle), stage)
  const showCard = h('button', { class: 'btn is-quiet preview-btn', type: 'button', onclick: async () => {
    await openDialog('sheet show-card', (close) => [h('div', { class: 'sheet-top' }, h('h2', {}, P.previewTitle), h('button', { class: 'btn is-quiet', type: 'button', autofocus: true, onclick: () => close() }, T.common.close)), stage], { label: P.previewTitle })
    aside.append(stage)
  } }, icon('eye', 22), P.preview)

  /* What is in the form right now, and whether it differs from what is saved */
  const now = () => ({ ...Object.fromEntries(TEXTS.map((k) => [k, texts[k].value.trim()])), categoryId: category.select.value, ...Object.fromEntries(FLAGS.map((k) => [k, flags[k].input.checked])), tags: tags.value(), photos: photos.value(), price: priceNow(), sale: saleValue(), stock: readCount(stock.value), low: readCount(low.value) })
  const shape = (v) => JSON.stringify([...TEXTS.map((k) => v[k] || ''), v.categoryId, ...FLAGS.map((k) => !!v[k]), v.customisable ? null : v.price, v.tags.map((t) => t.name).sort(), v.photos.map((x) => [x.id, x.x, x.y]), v.sale && [v.sale.kind, v.sale.value, v.sale.until || null], v.stock ?? null, v.low ?? 2])
  const was = shape({ ...p, sale: saleNow, tags: tagsOf(p.tagIds) })
  const dirty = () => !saved && (shape(now()) !== was || (saleTick.input.checked && !saleNow) || !!tags.typed() || photos.busy() || photos.failed())
  let wait
  const store = () => { clearTimeout(wait); if (saved) return; if (dirty()) drafts.set(key, { ...now(), price: price.value, saleOn: saleTick.input.checked, saleRaw: sale.raw(), stock: stock.value, low: low.value, typed: tags.typed(), photos: photos.keep(), at: p.updatedAt || null }); else drafts.drop(key) }
  function changed() {
    if (!ready) return
    sale.paint(); draw(); bar.say(''); sayStock()
    moreNow.textContent = summary()
    clearTimeout(wait); wait = setTimeout(store, 250)
  }
  const summary = () => FLAGS.filter((k) => flags[k].input.checked).map((k) => (k === 'customisable' ? P.make : P[k])).join(', ') || P.moreHint

  /* Saving */
  const bar = saveBar({ extra: showCard })
  let unsure = null // names of products there were before a save whose answer never came
  async function save(e) {
    e.preventDefault()
    if (bar.busy) return
    bar.say(''); tags.finish()
    const v = now(), wrong = {}
    if (!v.name) wrong.name = P.needName
    if (!v.customisable && !v.price) wrong.price = P.needPrice
    if (!v.categoryId) wrong.categoryId = P.needCategory
    if (saleTick.input.checked) Object.assign(wrong, sale.check())
    if (Number.isNaN(v.stock)) wrong.stock = T.stock.wrong
    if (v.low === null || Number.isNaN(v.low)) wrong.low = T.stock.wrong
    if (photos.failed()) { bar.say(P.failedPhotos); photos.el.scrollIntoView({ block: 'center' }); if (!Object.keys(wrong).length) return }
    if (Object.keys(wrong).length) { showErrors(wrong, fields); return bar.say(T.errors.fix(Object.keys(wrong).length)) }
    bar.work(true)
    try {
      if (photos.busy()) {
        bar.work(true, P.waitPhotos); await photos.settled(); bar.work(true)
        if (photos.failed()) { bar.work(false); return bar.say(P.failedPhotos) }
      }
      for (const t of tags.value()) if (!t.id) { const made = await api('POST', '/tags', { name: t.name }); t.id = made.id; if (!shop.tags.some((x) => x.id === made.id)) shop.tags.push({ count: 0, ...made }) }
      const all = { ...now(), tagIds: tags.value().map((t) => t.id) }; delete all.tags
      if (all.customisable) delete all.price
      let done
      if (isNew) {
        // The line broke during an earlier try: perhaps the product arrived and only the answer did not.
        if (unsure) { await load('products'); done = shop.products.find((x) => !unsure.includes(x.id) && x.name === all.name && JSON.stringify(x.photos.map((y) => y.id)) === JSON.stringify(all.photos.map((y) => y.id))); if (done) done = await api('PATCH', `/products/${done.id}`, all) }
        if (!done) try { done = await api('POST', '/products', all) } catch (x) { if (x.code === 'offline' || x.status >= 500) unsure ||= shop.products.map((y) => y.id); throw x }
      } else {
        const change = {}
        for (const k of [...TEXTS, ...FLAGS, 'categoryId', 'low']) if (all[k] !== (p[k] ?? '')) change[k] = all[k]
        if (!all.customisable && (all.price !== p.price || p.customisable)) change.price = all.price
        if (JSON.stringify([...all.tagIds].sort()) !== JSON.stringify([...p.tagIds].sort())) change.tagIds = all.tagIds
        if (JSON.stringify(all.photos) !== JSON.stringify(p.photos.map(({ id, x, y }) => ({ id, x, y })))) change.photos = all.photos
        if (JSON.stringify(all.sale) !== JSON.stringify(saleNow && { kind: saleNow.kind, value: saleNow.value, until: saleNow.until || null })) change.sale = all.sale
        done = Object.keys(change).length ? await api('PATCH', `/products/${p.id}`, change) : p
        if (all.stock !== (p.stock ?? null)) { await api('POST', '/stock', { productId: p.id, count: all.stock, why: 'counted' }); done = await api('GET', `/products/${p.id}`) }
      }
      saved = true; clearTimeout(wait); drafts.drop(key); keep(done)
      markFresh(done.id, isNew)
      goBack('#/products')
      toast(done.hidden ? P.savedHidden : isNew ? P.added : P.saved, done.hidden ? { label: T.products.show, action: async () => { try { keep(await api('PATCH', `/products/${done.id}`, { hidden: false })); toast(T.products.isShown(done.name), { label: P.see, href: done.url }); redraw() } catch (x) { toast(x.message, { error: true }) } } } : { label: P.see, href: done.url })
    } catch (x) {
      if (x.code === undefined) console.error(x)
      bar.work(false)
      const errors = x.fields || {}, rest = showErrors(errors, fields), n = Object.keys(errors).length
      bar.say(n ? [T.errors.fix(n), ...rest].join(' ') : x.status === 404 ? P.gone : x.code ? x.message : T.errors.server)
    }
  }
  const fields = { photos, name, price, categoryId: category, brief, text, made, fits, tagIds: tags, ...sale.fields, stock, low, keptIn }
  const heading = h('h1', {}, isNew ? P.newTitle : P.editTitle)
  const draftNote = h('div')
  const form = h('form', { class: 'form', novalidate: true, onsubmit: save, oninput: changed },
    h('div', { class: 'form-main' }, heading, draftNote,
      h('section', { 'aria-label': P.photos }, h('h2', { class: 'label' }, P.photos), photos.el),
      name.el, h('div', { class: 'pair' }, price.el, category.el), h('div', { class: 'sale-box' }, saleTick.el, sale.el), tags.el, brief.el, text.el, stockBox, more,
      !isNew && h('div', { class: 'danger-line' }, h('button', { class: 'tool is-danger', type: 'button', onclick: async () => { const gone = await removeProduct(p, () => { if (location.hash === '#/products') redraw() }); if (gone) { saved = true; drafts.drop(key); goBack('#/products') } } }, icon('bin', 20), T.products.askYes))),
    aside, bar.el)
  // Enter in a line goes on to the next field instead of saving half a product.
  form.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || e.defaultPrevented || !e.target.matches('input:not([type=checkbox], [type=file])')) return
    e.preventDefault()
    const all = [...form.querySelectorAll('input:not([type=file]), select, textarea')].filter((x) => x.checkVisibility() && !x.disabled); all[all.indexOf(e.target) + 1]?.focus()
  })

  /* Photos can be dropped anywhere on the page */
  let over = 0
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files')
  const drop = { dragenter: (e) => { if (hasFiles(e)) { e.preventDefault(); over++; form.classList.add('is-drop') } }, dragleave: (e) => { if (hasFiles(e) && --over <= 0) { over = 0; form.classList.remove('is-drop') } }, dragover: (e) => { if (hasFiles(e)) e.preventDefault() }, drop: (e) => { if (!hasFiles(e)) return; e.preventDefault(); over = 0; form.classList.remove('is-drop'); photos.take([...e.dataTransfer.files]) } }
  for (const [t, f] of Object.entries(drop)) addEventListener(t, f)
  addEventListener('pagehide', store)

  /* What was typed last time and never saved */
  const d = drafts.get(key)
  if (d && (isNew || d.at === p.updatedAt)) {
    for (const k of TEXTS) texts[k].value = d[k] || ''
    price.value = d.price || ''; categories(shop.categories.some((c) => c.id === d.categoryId) ? d.categoryId : p.categoryId); lastCategory = category.select.value
    for (const k of FLAGS) flags[k].input.checked = !!d[k]
    tags.set((d.tags || []).map((t) => shop.tags.find((x) => same(x.name, t.name)) || { id: null, name: t.name })); tags.input.value = d.typed || ''
    photos.set(d.photos || [])
    if (d.saleRaw) { saleTick.input.checked = !!d.saleOn; sale.el.hidden = !d.saleOn; sale.set(d.saleRaw) }
    stock.value = d.stock ?? stock.value; low.value = d.low ?? low.value
    fill(draftNote, h('div', { class: 'note' }, h('p', {}, P.draft), h('button', { class: 'link', type: 'button', onclick: () => { drafts.drop(key); saved = true; redraw() } }, P.draftNew)))
  } else if (d) drafts.drop(key)

  strands(); ready = true; sale.paint(); sayStock(); draw(); moreNow.textContent = summary()
  setGuard({ dirty, drop: () => { saved = true; clearTimeout(wait); drafts.drop(key) } })
  return {
    title: isNew ? P.newTitle : p.name, node: form, back: '#/products', backText: T.nav.products, form: true, store: !isNew && !p.hidden ? p.url : '/', storeText: !isNew && !p.hidden ? T.products.see : T.nav.store,
    leave: () => { store(); for (const [t, f] of Object.entries(drop)) removeEventListener(t, f); removeEventListener('pagehide', store) },
  }
}
