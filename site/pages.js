import { T } from '../src/texts.js'
import { products, tags, money, focus, bySlug, featured, ready as readySlugs, parts, today } from '../src/lib/catalogue.js'
import { PIECES, BASES } from '../src/lib/pieces.js'
import { fromProduct, starter } from '../src/lib/design.js'
import { flatStrand } from '../src/lib/flat.js'
import { pieceFigure } from '../src/lib/figure.js'
import { auto, apart, until } from '../src/lib/words.js'
import { priceTag, ribbon, sash, saleWords } from '../src/lib/sale.js'
import { layout, kinds, esc, icon } from './layout.js'
import { heroSection, heroPreload } from './hero.js'
import { system } from './system.js'

const LEAF = icon.leaf.replace('width="20" height="20"', 'width="17" height="17"')
const mark = (p) => (p.handmade ? `<span class="made">${LEAF}${T.product.handmade}</span>` : '')
/** The price, or while a sale runs the paper tag with both prices. */
const price = (p, more = {}) => (p.onSale ? priceTag({ was: money(p.price), now: money(p.now), from: p.customisable ? T.shop.fromWord : '', ...more }) : p.customisable ? T.shop.from(money(p.price)) : money(p.price))
/** Sold out wins over sale. */
const satin = (p, make = ribbon) => (p.out ? make('gone', T.shop.soldOut) : p.onSale ? make('sale', saleWords(p.sale)) : '')
// A very wide photograph loses its sides in the 4:3 frame: only what is left counts for the browser's choice between the two files.
const usable = (w, im) => Math.round(Math.min(w, im.width) * Math.min(1, (4 * im.height) / (3 * im.width))) || 1
const img = (im, alt = '', { eager = false, cls = '', sizes = '' } = {}) => (im ? `<img${cls ? ` class="${cls}"` : ''} src="${im.url}" width="${im.width}" height="${im.height}" alt="${esc(alt)}"${focus(im)}${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async"${sizes && im.width > 600 ? ` srcset="${im.small} ${usable(600, im)}w, ${im.url} ${usable(im.width, im)}w" sizes="${sizes}"` : ''}>` : '')
const BAG = icon.bag ? icon.bag.replace(/width="\d+" height="\d+"/, 'width="19" height="19"') : ''
const COLUMN = '(min-width: 1366px) 400px, (min-width: 700px) 31vw, (min-width: 560px) 47vw, 94vw', QUARTER = '(min-width: 1366px) 300px, (min-width: 700px) 23vw, 47vw', LARGE = '(min-width: 1366px) 830px, (min-width: 700px) 62vw, 94vw', HALF = '(min-width: 1366px) 640px, (min-width: 700px) 46vw, 94vw'

const unbroken = (s) => esc(s).replace(/gold-tone/gi, '<span class="whole">$&</span>')
/** The one thing to do with a piece: into the bag, or to where she puts her name on it. */
const buy = (p) => (p.out ? `<button class="item-add btn is-small" type="button" disabled>${T.shop.soldOut}</button>` : p.customisable
  ? `<a class="item-add btn is-small" href="/product/${p.slug}/#your-name" aria-label="${esc(T.product.makeThis(apart(p.name)))}">${T.product.make}</a>`
  : `<button class="item-add btn is-small" type="button" data-add-slug="${p.slug}" aria-label="${esc(T.product.addThis(apart(p.name)))}">${BAG}<span>${T.product.add}</span></button>`)

/** One piece in the grid: see .goods in site.css. */
const item = (p, { eager = false, lead = false, sizes = lead ? LARGE : COLUMN } = {}) => {
  // The large card has room for all her words.
  const [a, b] = p.photos, words = lead && p.text.length > p.brief.length && p.text.length <= 240 ? p.text : p.brief
  return `<li class="item card" data-slug="${p.slug}" data-kind="${p.kind}" data-tags="${p.tagIds.join(' ')}" data-price="${p.now}"${p.handmade ? ' data-handmade' : ''}${p.customisable ? ' data-customisable' : ''}>
  <div class="card-top"><span class="shot">${img(a, T.product.view(apart(p.name), 0), { eager, sizes })}${img(b, '', { cls: 'is-second', sizes })}</span>${mark(p)}</div>
  <div class="item-words"><span class="item-name"${auto(p.name)}><a href="/product/${p.slug}/">${esc(p.name)}</a></span>${words ? `<p class="item-text"${auto(words)}>${unbroken(words)}</p>` : ''}</div>
  <div class="item-row"><span class="item-price">${price(p)}</span>${buy(p)}</div>
  ${satin(p)}
</li>`
}

/** A picture of ours: the four kinds of strand are not products. */
const kindShot = (id) => ({ url: `/studio/products/kind-${id}.webp`, small: `/studio/small/kind-${id}.webp`, width: 1600, height: 1200, x: 50, y: 50 })
const newest = (list) => [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
const isSmall = (im) => im.width < 1000 // never shown as large as the others

/** The charm strand: what the owner put forward, each in an oval gold frame on a string of pearls (src/lib/charm-strand.js). A plain
    list of products for a screen reader, and without scripts a row that scrolls. */
const charmStrand = (list) => (list.length ? `<section class="strand" data-charms data-n="${list.length}" aria-labelledby="strand-title">
  <script>document.currentScript.parentNode.classList.add("is-strung")</script>
  <h2 id="strand-title">${T.home.featured.title}</h2>
  <div class="strand-view" data-view>
    <ul class="strand-list">${list.map((p, i) => `<li class="pend${i ? '' : ' is-here'}" data-slug="${p.slug}">
      <a class="pend-hang" href="/product/${p.slug}/" tabindex="-1" aria-hidden="true" draggable="false"><span class="pend-photo">${img(p.photos[0], '', { sizes: '(min-width: 900px) 240px, 190px' }).replace('<img', '<img draggable="false"') || `<span class="pend-initial">${esc([...p.name.trim()][0] || '')}</span>`}</span><span class="pend-frame"></span>${satin(p, sash)}</a>
      <div class="pend-text"><h3${auto(p.name)}><a href="/product/${p.slug}/">${esc(p.name)}</a></h3>${p.brief ? `<p${auto(p.brief)}>${unbroken(p.brief)}</p>` : ''}<div class="pend-row"><span class="item-price">${price(p, { large: true })}</span>${buy(p)}</div></div>
    </li>`).join('')}</ul>
  </div>${list.length > 2 ? `
  <div class="strand-go"><button type="button" data-turn="-1" aria-label="${T.home.featured.back}">${icon.back}</button><button type="button" data-turn="1" aria-label="${T.home.featured.on}">${icon.on}</button></div>` : ''}
</section>
` : '')

function home() {
  const H = T.home
  const ready = readySlugs.map((slug) => bySlug[slug]).filter(Boolean)
  // By hand: the newest piece on a card, and beside it, large, the next one with a photograph that can take it.
  const hand = newest(products.filter((p) => p.handmade && p.photos.length)), card = hand[0]
  const large = hand.slice(1).find((p) => !isSmall(p.photos[0])) || hand[1] || card
  const words = card && (card.text.length > 160 ? card.brief : card.text)
  // Below the hero the owner decides what comes when, and what not (Home page in the admin). A part with nothing in it is left out.
  const sections = {
    featured: charmStrand(featured.map((slug) => bySlug[slug]).filter(Boolean)),
    ready: ready.length ? `
<section class="part" aria-labelledby="ready-title">
  <div class="part-top"><h2 id="ready-title">${H.ready.title}</h2><p>${H.ready.text}</p><a class="link" href="/shop/">${H.ready.link}</a></div>
  <ul class="goods has-lead" data-n="${ready.length}">${ready.map((p, i) => item(p, { lead: !i })).join('')}</ul>
</section>
` : '',
    handmade: card ? `
<section class="part hand" aria-labelledby="hand-title">
  <a class="shot hand-large" href="/product/${large.slug}/" tabindex="-1" aria-hidden="true">${img(large.photos[1] || large.photos[0], '', { sizes: HALF })}</a>
  <div class="hand-text">
    <h2 id="hand-title">${H.handmade.title}</h2>
    <p>${H.handmade.text}</p>
    <a class="link" href="/shop/?handmade=1">${H.handmade.link}</a>
  </div>
  <div class="hand-lily item card${card.photos[0].height > card.photos[0].width ? ' is-tall' : ''}">
    <div class="card-top"><span class="shot">${img(card.photos[0], '', { sizes: COLUMN })}</span>${mark(card)}</div>
    <div class="hand-info"><span class="item-name"${auto(card.name)}><a href="/product/${card.slug}/">${esc(card.name)}</a></span><p class="item-text"${auto(words)}>${esc(words)}</p><div class="item-row"><span class="item-price">${price(card)}</span>${buy(card)}</div></div>
    ${satin(card)}
  </div>
</section>
` : '',
    make: `
<section class="part" aria-labelledby="make-title">
  <div class="part-top"><h2 id="make-title">${H.bases.title}</h2><p>${H.bases.text}</p></div>
  <ul class="kinds-of">${['necklace', 'bracelet', 'bag-charm', 'phone-strap'].map((id) => `<li class="card"><a href="/make/?base=${id}"><span class="shot">${img(kindShot(id), '', { sizes: QUARTER })}</span><b>${BASES.find((b) => b.id === id).name}</b><span>${T.bases[id]}</span></a></li>`).join('')}</ul>
</section>
`,
  }
  const shown = parts.filter((id) => sections[id])
  return layout({
    path: '',
    page: 'home',
    title: H.title,
    description: H.description,
    preload: heroPreload(),
    styles: ['hero', 'home', ...(shown.includes('featured') ? ['strand'] : [])],
    body: heroSection() + shown.map((id) => sections[id]).join(''),
  })
}

/** The last card of the shelf fills its row: whoever found nothing strings it herself. */
const ownCard = (n) => `<li class="own card" data-own style="${[3, 2].map((c) => `--s${c}:${c - (n % c)}`).join(';')}"><div class="own-in">
  <img class="own-ribbon" src="/studio/props/ribbon-1.webp" alt="" loading="lazy"><img class="own-dish" src="/studio/props/dish.webp" alt="" loading="lazy">
  <div class="own-text"><h2>${T.shop.own.title}</h2><p>${T.shop.own.text}</p><a class="btn" href="/make/">${T.shop.own.go}</a></div>
</div></li>`

function shop() {
  const list = [{ id: '', name: T.shop.all }, ...kinds()]
  const used = tags.filter((t) => products.some((p) => p.tagIds.includes(t.id)))
  return layout({
    path: 'shop',
    page: 'shop',
    title: T.shop.metaTitle,
    description: T.shop.description,
    styles: ['shop'],
    body: `<section class="shop">
  <div class="shop-top"><h1>${T.shop.title}</h1><p class="count" role="status" data-count>${T.shop.count(products.length)}</p></div>
  <form class="filters" data-filters${products.length ? '' : ' hidden'}>
    <div class="filters-in">
      <fieldset class="kinds"><legend class="sr">${T.shop.kindLabel}</legend>${list.map((c, i) => `<label class="kind"><input type="radio" name="kind" value="${c.id}"${i ? '' : ' checked'}><span${auto(c.name)}>${esc(c.name)}</span></label>`).join('')}</fieldset>${used.length ? `
      <span class="select select-tag"><select name="tag" aria-label="${T.shop.tag}"><option value="">${T.shop.anyTag}</option>${used.map((t) => `<option value="${t.id}"${auto(t.name)}>${esc(t.name)}</option>`).join('')}</select></span>` : ''}
      <fieldset class="only"><legend class="sr">${T.shop.onlyLabel}</legend>
        <label class="check"><input type="checkbox" name="handmade" value="1"><span>${T.shop.handmade}</span></label>
        <label class="check"><input type="checkbox" name="customisable" value="1"><span>${T.shop.customisable}</span></label>
      </fieldset>
    </div>
    <span class="select"><select name="sort" aria-label="${T.shop.sort}"><option value="">${T.shop.sorts.chosen}</option><option value="low">${T.shop.sorts.low}</option><option value="high">${T.shop.sorts.high}</option></select></span>
  </form>
  <script>if (location.search) document.documentElement.classList.add("is-filtering")</script>
  <ul class="goods" data-shelf>${products.map((p, i) => item(p, { eager: i < 4 })).join('')}${ownCard(products.length)}</ul>
  <div class="empty" data-empty hidden><h2>${T.shop.empty.title}</h2><p>${T.shop.empty.text}</p><p class="row"><button class="btn" type="button" data-reset>${T.shop.empty.reset}</button><a class="link" href="/make/">${T.shop.empty.make}</a></p></div>
</section>`,
  })
}

function related(p) {
  const about = (o) => ['cherry', 'pearl', 'bow', 'heart', 'glass'].filter((w) => (o.slug + o.text).includes(w))
  const score = (o) => (o.kind !== p.kind ? 1 : 0) + (o.handmade === p.handmade ? 0.5 : 0) + about(o).filter((w) => about(p).includes(w)).length - (o.kind === 'home' ? 1 : 0) - (o.out ? 1 : 0)
  // At most two of one kind: a set, not four of the same.
  const out = []
  for (const o of products.filter((o) => o !== p).sort((a, b) => score(b) - score(a))) if (out.length < 4 && out.filter((x) => x.kind === o.kind).length < 2) out.push(o)
  return out
}

const choice = (name, legend, list, on) => `<fieldset class="choice"><legend>${legend}</legend><div class="choice-in">${list.map(([v, text, dot]) => `<label class="opt"><input type="radio" name="${name}" value="${v}"${v === on ? ' checked' : ''}><span class="chip">${dot ? `<i class="dot" style="background:${dot}"></i>` : ''}${text}</span></label>`).join('')}</div></fieldset>`
const METALS = Object.entries(T.make.metals).map(([k, n]) => [k, n.replace('-tone', ''), k === 'gold' ? 'linear-gradient(135deg,#f3dfa4,#b98a36)' : 'linear-gradient(135deg,#f4f5f7,#a3a7ae)'])
const LETTERS = PIECES.find((p) => p.id === 'letter').colours.map((c) => [c.id, c.name.replace('Pearl white', 'White'), c.hex])

function product(p) {
  const pics = p.photos, many = pics.length > 1
  const start = p.customisable && fromProduct(p.slug, p.kind)
  const facts = [...(p.made ? [[T.product.made, p.made]] : []), ...(p.fits ? [[T.product.fits, p.fits]] : []), ...(p.handmade ? [[T.product.how, T.product.byHand]] : [])]
  const own = tags.filter((t) => p.tagIds.includes(t.id)), others = related(p)
  return layout({
    path: `product/${p.slug}`,
    page: 'product',
    title: `${apart(p.name)}, ${T.siteName}`,
    description: T.product.description({ ...p, name: apart(p.name), text: apart(p.text), brief: apart(p.brief) }),
    styles: ['product'],
    body: `<article class="prod${pics[0] && isSmall(pics[0]) ? ' is-small' : ''}${p.customisable ? '' : ' is-plain'}${many ? '' : ' is-single'}" data-product="${p.slug}">
  <div class="gallery" data-pictures>${satin(p)}
    <div class="gallery-in" data-gallery${many ? ` tabindex="0" role="group" aria-label="${T.product.pictures}"` : ''}>${(pics.length ? pics : [null]).map((im, i) => (im ? `<button class="shot" id="picture-${i + 1}" type="button" data-closer="${i}" aria-label="${esc(T.product.closer(T.product.view(apart(p.name), i)))}">${img(im, '', { eager: !i, sizes: '(min-width: 1366px) 800px, (min-width: 800px) 60vw, 100vw' })}</button>` : '<span class="shot"></span>')).join('')}</div>${many ? `
    <ul class="thumbs" data-thumbs aria-label="${T.product.pictures}">${pics.map((im, i) => `<li><a class="shot" href="#picture-${i + 1}"${i ? '' : ' aria-current="true"'} aria-label="${T.product.pictureN(i + 1, pics.length)}">${img({ ...im, url: im.small, width: Math.min(600, im.width), height: Math.round(im.height * Math.min(1, 600 / im.width)) })}</a></li>`).join('')}</ul>` : ''}
  </div>
  <form class="buy" data-buy novalidate>
    <h1${auto(p.name)}>${esc(p.name)}</h1>
    <div class="buy-price">${p.onSale ? priceTag({ was: money(p.price), now: money(p.now), until: p.sale.until ? until(p.sale.until, today) : '', large: true }) : `<span data-now>${money(p.price)}</span>`}${mark(p)}${!p.out && p.left ? `<span class="gone">${T.product.left(p.left)}</span>` : ''}</div>
    ${p.text ? `<p class="buy-text"${auto(p.text)}>${esc(p.text)}</p>` : ''}
    ${p.customisable ? `<div class="buy-yours" id="your-name">
      <div class="buy-strand" data-strand aria-hidden="true"></div>
      <label class="sr" for="piece-name">${T.product.yourName}</label>
      <input class="field is-pill name-field" id="piece-name" type="text" maxlength="40" placeholder="${T.product.namePlaceholder}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-describedby="piece-name-hint">
      <p class="hint" id="piece-name-hint" role="status" data-hint="${esc(T.product.nameHint)}">${T.product.nameHint}</p>
      <div class="choices">${choice('letters', T.product.letters, LETTERS, 'white')}${start.base === 'bag-charm' || start.pieces.some((x) => x.colour === 'gold') ? choice('metal', T.make.steps.metal, METALS, 'gold') : ''}</div>
      <a class="link" href="/make/?from=${p.slug}" data-more>${T.product.more_}</a>
    </div>` : ''}
    ${p.out ? `<div class="buy-go"><button class="btn" type="submit" data-add disabled>${T.shop.soldOut}</button></div>` : `<div class="buy-go"><div class="qty" role="group" aria-label="${T.product.qty}"><button type="button" data-step="-1" aria-label="${T.product.less}" disabled>−</button><output data-qty>1</output><button type="button" data-step="1" aria-label="${T.product.more}">+</button></div><button class="btn" type="submit" data-add>${T.product.add}</button></div>`}
    ${facts.length ? `<dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd${auto(v)}>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
    ${own.length ? `<ul class="buy-tags" aria-label="${T.product.tags}">${own.map((t) => `<li><a class="chip" href="/shop/?tag=${t.id}"${auto(t.name)}>${esc(t.name)}</a></li>`).join('')}</ul>` : ''}
    ${!p.customisable && BASES.some((b) => b.id === p.kind) ? `<p>${T.product.own} <a class="link" href="/make/?base=${p.kind}">${T.nav.make}</a></p>` : ''}
  </form>
</article>
${others.length ? `<section class="also" aria-labelledby="also-title"><h2 id="also-title">${T.product.related}</h2><ul class="goods">${others.map((o) => item(o)).join('')}</ul></section>` : '<div class="also"></div>'}
${pics.length ? `<dialog class="closer" data-closer-view aria-label="${esc(p.name)}"><button class="head-btn" type="button" data-close aria-label="${T.nav.close}">${icon.close}</button><div class="closer-in" tabindex="0"></div></dialog>` : ''}`,
  })
}

function make() {
  const M = T.make
  const step = (k, body, tag = 'fieldset') => `<${tag} class="step step-${k}" id="step-${k}" data-step="${k}"${tag === 'fieldset' ? '' : ` role="group" aria-label="${M.asks[k]}"`}>${tag === 'fieldset' ? `<legend>${M.asks[k]}</legend>` : ''}${body}</${tag}>`
  const tiles = (kind) => `<div class="tiles">${PIECES.filter((p) => p.kind === kind).flatMap((p) => {
    const metal = p.colours[0].id === 'gold'
    return (metal ? [p.colours[0]] : p.colours).map((c) => `<button type="button" class="tile" data-piece="${p.id}" data-colour="${metal ? '' : c.id}" aria-label="${esc(M.addPiece(p.name, metal ? '' : c.name, money(p.price)))}" title="${esc(metal ? p.name : `${p.name}, ${c.name.toLowerCase()}`)}">${pieceFigure(p.id, c.id)}<span>${money(p.price)}</span></button>`)
  }).join('')}</div>`
  return layout({
    path: 'make',
    page: 'make',
    styles: ['make'],
    footer: false,
    title: M.metaTitle,
    description: M.description,
    body: `<div class="maker" data-maker data-at="base">
  <div class="table" aria-hidden="true"><img class="table-dish" src="/studio/props/dish.webp" width="586" height="586" alt="" decoding="async"><img class="table-beads" src="/studio/props/beads-1.webp" width="312" height="283" alt="" decoding="async"></div>
  <div class="bench">
    <h1>${M.title}</h1>
    <div class="bench-piece" data-stage></div>
    <ol class="bench-list" data-strip aria-label="${M.strand}"></ol>
    <div class="bench-row"><button type="button" class="tool" data-undo disabled>${M.undo}</button><p class="note" data-note>${M.tapHint}</p><button type="button" class="tool" data-over>${M.over}</button></div>
    <div class="edit" data-edit hidden></div>
  </div>
  <form class="steps" data-panel>
    <div class="tabs" data-tabs>${Object.entries(M.steps).map(([k, n], i) => `<button type="button" data-tab="${k}" aria-pressed="${!i}">${n}</button>`).join('')}</div>
    <div class="steps-in">
    ${step('base', `<div class="kinds4">${['necklace', 'bracelet', 'bag-charm', 'phone-strap'].map((id) => { const b = BASES.find((x) => x.id === id); return `<label class="kind4"><input type="radio" name="base" value="${id}"><span>${flatStrand(starter(id), 120, 132)}<b>${b.name}</b></span></label>` }).join('')}</div>`)}
    ${step('metal', `<div class="opts">${METALS.map(([v, n, dot]) => `<label class="opt"><input type="radio" name="metal" value="${v}"><span class="chip"><i class="dot" style="background:${dot}"></i>${T.make.metals[v]}</span></label>`).join('')}</div>`)}
    ${step('name', `<label class="ask" for="make-name">${M.asks.name}</label><input class="field is-pill name-field" id="make-name" type="text" maxlength="40" placeholder="${T.home.namePlaceholder}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-describedby="make-name-hint">
      <p class="hint" id="make-name-hint" role="status" data-hint="${esc(M.nameHint)}">${M.nameHint}</p>
      <div class="opts" role="group" aria-label="${T.product.letters}">${LETTERS.map(([v, n, dot]) => `<label class="opt"><input type="radio" name="letters" value="${v}"${v === 'white' ? ' checked' : ''}><span class="chip"><i class="dot" style="background:${dot}"></i>${M.lettersIn(n)}</span></label>`).join('')}</div>`, 'div')}
    ${step('bead', tiles('bead'))}
    ${step('charm', tiles('charm'))}
    </div>
    <div class="pay"><p class="pay-price"><span class="sr">${M.total}</span><span data-total></span></p><p class="pay-count" data-count></p><button type="button" class="btn" data-add>${T.product.add}</button></div>
  </form>
</div>`,
  })
}

function notFound() {
  // Four letters on a strand, and the last one came off.
  const word = { base: 'necklace', metal: 'gold', pieces: [...'OOPS'].map((letter) => ({ id: 'letter', letter, colour: 'white' })) }
  const strand = flatStrand(word, 1200, 400, { shape: 'arc', endless: 'plain' }).replace(/data-i="3"/g, 'class="is-off"').replace(/ width="1200" height="400"/, '')
  return layout({
    path: '404', page: 'lost', title: T.notFound.meta, description: T.notFound.text, styles: ['lost'],
    body: `<section class="lost"><div class="lost-strand" aria-hidden="true">${strand}</div><h1>${T.notFound.title}</h1><p>${T.notFound.text}</p><p class="row"><a class="btn" href="/shop/">${T.notFound.shop}</a><a class="link" href="/make/">${T.notFound.make}</a></p></section>`,
  })
}

/** The page at an address like "shop/", or undefined. catalogue.js and about() in layout.js have been filled before. */
export function pageAt(path) {
  const fixed = { 'design-system/': () => system({ item, products }), '': home, 'shop/': shop, 'make/': make, 404: notFound }
  if (Object.hasOwn(fixed, path)) return fixed[path]()
  const p = products.find((x) => path === `product/${x.slug}/`)
  return p && product(p)
}
