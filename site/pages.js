import { T } from '../src/texts.js'
import { products, pictures, shot, money, bySlug } from '../src/lib/catalogue.js'
import { PIECES, BASES } from '../src/lib/pieces.js'
import { fromProduct, starter } from '../src/lib/design.js'
import { flatStrand } from '../src/lib/flat.js'
import { pieceFigure } from '../src/lib/figure.js'
import { layout, esc, icon } from './layout.js'
import { heroSection, heroPreload } from './hero.js'
import { nameBeads } from '../src/lib/figure.js'

const LEAF = icon.leaf.replace('width="20" height="20"', 'width="17" height="17"')
const mark = (p) => (p.handmade ? `<span class="made">${LEAF}${T.product.handmade}</span>` : '')
const price = (p) => (p.customisable ? T.shop.from(money(p.price)) : money(p.price))
const img = (im, alt = '', { eager = false, cls = '', sizes = '' } = {}) => (im ? `<img${cls ? ` class="${cls}"` : ''} src="${im.src}" width="${im.width}" height="${im.height}" alt="${esc(alt)}"${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async"${sizes ? ` srcset="${im.small} 600w, ${im.src} ${im.width}w" sizes="${sizes}"` : ''}>` : '')
const BAG = icon.bag ? icon.bag.replace(/width="\d+" height="\d+"/, 'width="19" height="19"') : ''
const COLUMN = '(min-width: 1100px) 23vw, (min-width: 700px) 31vw, 47vw', HALF = '(min-width: 700px) 46vw, 94vw'

const unbroken = (s) => esc(s).replace(/gold-tone/gi, '<span class="whole">$&</span>')
/** The one thing to do with a piece: into the bag, or to where she puts her name on it. */
const buy = (p) => (p.customisable
  ? `<a class="item-add btn" href="/product/${p.slug}/#your-name" aria-label="${esc(T.product.makeThis(p.name))}">${T.product.make}</a>`
  : `<button class="item-add btn" type="button" data-add-slug="${p.slug}" aria-label="${esc(T.product.addThis(p.name))}">${BAG}<span>${T.product.add}</span></button>`)

/** One piece in the grid: see .goods in site.css. */
const item = (p, { eager = false, sizes = COLUMN } = {}) => {
  const [a, b] = pictures(p)
  return `<li class="item card" data-slug="${p.slug}" data-kind="${p.kind}" data-price="${p.price}"${p.handmade ? ' data-handmade' : ''}${p.customisable ? ' data-customisable' : ''}>
  <div class="card-top"><span class="shot">${img(a, T.product.view(p.name, 0), { eager, sizes })}${img(b, '', { cls: 'is-second', sizes })}</span>${mark(p)}</div>
  <span class="item-name"><a href="/product/${p.slug}/">${esc(p.name)}</a></span>
  ${p.customisable ? `<p class="item-text has-beads"><span class="sr">${esc(p.brief)}</span>${nameBeads(T.product.yours)}</p>` : `<p class="item-text">${unbroken(p.brief)}</p>`}
  <div class="item-row"><span class="item-price">${price(p)}</span>${buy(p)}</div>
</li>`
}

function home() {
  const lead = bySlug['cherry-bag-charm']
  const ready = ['heart-necklace', 'pearl-bow-earrings', 'glass-bead-bracelet', 'bow-bag-charm', 'cherry-earrings']
  const lily = bySlug['lily-bag-charm']
  const H = T.home
  const close = ['name-bracelet-2', 'pearl-cherry-necklace-2', 'glass-bead-bracelet-1'].find((n) => shot(n)) || 'name-bracelet-2'
  return layout({
    path: '',
    page: 'home',
    title: H.title,
    description: H.description,
    preload: heroPreload(),
    styles: ['hero', 'home'],
    body: `${heroSection()}

<section class="part" aria-labelledby="ready-title">
  <div class="part-top"><h2 id="ready-title">${H.ready.title}</h2><p>${H.ready.text}</p><a class="link" href="/shop/">${H.ready.link}</a></div>
  <ul class="goods has-lead">${item(lead, { sizes: HALF })}${ready.map((s) => item(bySlug[s])).join('')}</ul>
</section>

<section class="part hand" aria-labelledby="hand-title">
  <a class="shot hand-large" href="/product/${close.slice(0, -2)}/" tabindex="-1" aria-hidden="true">${img(shot(close), '', { sizes: HALF })}</a>
  <div class="hand-text">
    <h2 id="hand-title">${H.handmade.title}</h2>
    <p>${H.handmade.text}</p>
    <a class="link" href="/shop/?handmade=1">${H.handmade.link}</a>
  </div>
  <div class="hand-lily item card">
    <div class="card-top"><span class="shot">${img(pictures(lily)[0], '', { sizes: COLUMN })}</span>${mark(lily)}</div>
    <div class="hand-info"><span class="item-name"><a href="/product/${lily.slug}/">${lily.name}</a></span><p class="item-text">${lily.text}</p><div class="item-row"><span class="item-price">${money(lily.price)}</span>${buy(lily)}</div></div>
  </div>
</section>

<section class="part" aria-labelledby="make-title">
  <div class="part-top"><h2 id="make-title">${H.bases.title}</h2><p>${H.bases.text}</p></div>
  <ul class="kinds-of">${['necklace', 'bracelet', 'bag-charm', 'phone-strap'].map((id) => `<li class="card"><a href="/make/?base=${id}"><span class="shot">${img(shot(`kind-${id}`), '', { sizes: COLUMN })}</span><b>${BASES.find((b) => b.id === id).name}</b><span>${T.bases[id]}</span></a></li>`).join('')}</ul>
</section>`,
  })
}

/** The last card of the shelf fills its row: whoever found nothing strings it herself. */
const ownCard = () => `<li class="own card" data-own style="--s4:3;--s3:2;--s2:1"><div class="own-in">
  <img class="own-ribbon" src="/studio/props/ribbon-1.webp" alt="" loading="lazy"><img class="own-dish" src="/studio/props/dish.webp" alt="" loading="lazy">
  <div class="own-text"><h2>${T.shop.own.title}</h2><p>${T.shop.own.text}</p><a class="btn" href="/make/">${T.shop.own.go}</a></div>
  ${nameBeads(T.product.yours)}
</div></li>`

function shop() {
  const kinds = Object.entries(T.shop.kinds)
  return layout({
    path: 'shop',
    page: 'shop',
    title: T.shop.metaTitle,
    description: T.shop.description,
    styles: ['shop'],
    body: `<section class="shop">
  <div class="shop-top"><h1>${T.shop.title}</h1><p class="count" role="status" data-count>${T.shop.count(products.length)}</p></div>
  <form class="filters" data-filters>
    <div class="filters-in">
      <fieldset class="kinds"><legend class="sr">${T.shop.kindLabel}</legend>${kinds.map(([k, n], i) => `<label class="kind"><input type="radio" name="kind" value="${k === 'all' ? '' : k}"${i ? '' : ' checked'}><span>${n}</span></label>`).join('')}</fieldset>
      <fieldset class="only"><legend class="sr">${T.shop.onlyLabel}</legend>
        <label class="check"><input type="checkbox" name="handmade" value="1"><span>${T.shop.handmade}</span></label>
        <label class="check"><input type="checkbox" name="customisable" value="1"><span>${T.shop.customisable}</span></label>
      </fieldset>
    </div>
    <span class="select"><select name="sort" aria-label="${T.shop.sort}"><option value="">${T.shop.sorts.chosen}</option><option value="low">${T.shop.sorts.low}</option><option value="high">${T.shop.sorts.high}</option></select></span>
  </form>
  <script>if (location.search) document.documentElement.classList.add("is-filtering")</script>
  <ul class="goods" data-shelf>${products.map((p, i) => item(p, { eager: i < 4 })).join('')}${ownCard()}</ul>
  <div class="empty" data-empty hidden><h2>${T.shop.empty.title}</h2><p>${T.shop.empty.text}</p><p class="row"><button class="btn" type="button" data-reset>${T.shop.empty.reset}</button><a class="link" href="/make/">${T.shop.empty.make}</a></p></div>
</section>`,
  })
}

function related(p) {
  const about = (o) => ['cherry', 'pearl', 'bow', 'heart', 'glass'].filter((w) => (o.slug + o.text).includes(w))
  const score = (o) => (o.kind !== p.kind ? 1 : 0) + (o.handmade === p.handmade ? 0.5 : 0) + about(o).filter((w) => about(p).includes(w)).length - (o.kind === 'home' ? 1 : 0)
  // At most two of one kind: a set, not four of the same.
  const out = []
  for (const o of products.filter((o) => o !== p).sort((a, b) => score(b) - score(a))) if (out.length < 4 && out.filter((x) => x.kind === o.kind).length < 2) out.push(o)
  return out
}

const choice = (name, legend, list, on) => `<fieldset class="choice"><legend>${legend}</legend><div class="choice-in">${list.map(([v, text, dot]) => `<label class="opt"><input type="radio" name="${name}" value="${v}"${v === on ? ' checked' : ''}><span>${dot ? `<i class="dot" style="background:${dot}"></i>` : ''}${text}</span></label>`).join('')}</div></fieldset>`
const METALS = Object.entries(T.make.metals).map(([k, n]) => [k, n.replace('-tone', ''), k === 'gold' ? 'linear-gradient(135deg,#f3dfa4,#b98a36)' : 'linear-gradient(135deg,#f4f5f7,#a3a7ae)'])
const LETTERS = PIECES.find((p) => p.id === 'letter').colours.map((c) => [c.id, c.name.replace('Pearl white', 'White'), c.hex])

function product(p) {
  const pics = pictures(p)
  const start = p.customisable && fromProduct(p.slug)
  const facts = [...(p.made ? [[T.product.made, p.made]] : []), [T.product.fits, p.fits], ...(p.handmade ? [[T.product.how, T.product.byHand]] : [])]
  return layout({
    path: `product/${p.slug}`,
    page: 'product',
    title: `${p.name}, ${T.siteName}`,
    description: T.product.description(p),
    styles: ['product'],
    body: `<article class="prod${p.image === 'photo' ? ' is-small' : ''}${p.customisable ? '' : ' is-plain'}${pics.length < 2 ? ' is-single' : ''}" data-product="${p.slug}">
  <div class="gallery">
    <div class="gallery-in" data-gallery${pics.length > 1 ? ` tabindex="0" role="group" aria-label="${T.product.pictures}"` : ''}>${(pics.length ? pics : [null]).map((im, i) => (im ? `<button class="shot" type="button" data-closer="${i}" aria-label="${esc(T.product.closer(T.product.view(p.name, i)))}">${img(im, '', { eager: !i, sizes: '(min-width: 800px) 45vw, 100vw' })}</button>` : '<span class="shot"></span>')).join('')}</div>
    ${pics.length > 1 ? `<p class="gallery-at" aria-hidden="true">${pics.map((_, i) => `<i${i ? '' : ' class="is-on"'}></i>`).join('')}</p>` : ''}
  </div>
  <form class="buy" data-buy novalidate>
    <h1>${esc(p.name)}</h1>
    <p class="buy-price"><span data-price>${money(p.price)}</span>${mark(p)}</p>
    <p class="buy-text">${esc(p.text)}</p>
    ${p.customisable ? `<div class="buy-yours" id="your-name">
      <div class="buy-strand" data-strand aria-hidden="true"></div>
      <label class="sr" for="piece-name">${T.product.yourName}</label>
      <input class="field name-field" id="piece-name" type="text" maxlength="40" placeholder="${T.product.namePlaceholder}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-describedby="piece-name-hint">
      <p class="hint" id="piece-name-hint" role="status" data-hint="${esc(T.product.nameHint)}">${T.product.nameHint}</p>
      <div class="choices">${choice('letters', T.product.letters, LETTERS, 'white')}${start.base === 'bag-charm' || start.pieces.some((x) => x.colour === 'gold') ? choice('metal', T.make.steps.metal, METALS, 'gold') : ''}</div>
      <a class="link" href="/make/?from=${p.slug}" data-more>${T.product.more_}</a>
    </div>` : ''}
    <div class="buy-go"><div class="qty" role="group" aria-label="${T.product.qty}"><button type="button" data-step="-1" aria-label="${T.product.less}" disabled>−</button><output data-qty>1</output><button type="button" data-step="1" aria-label="${T.product.more}">+</button></div><button class="btn" type="submit" data-add>${T.product.add}</button></div>
    <dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${!p.customisable && BASES.some((b) => b.id === p.kind) ? `<p>${T.product.own} <a class="link" href="/make/?base=${p.kind}">${T.nav.make}</a></p>` : ''}
  </form>
</article>
<section class="also" aria-labelledby="also-title"><h2 id="also-title">${T.product.related}</h2><ul class="goods">${related(p).map((o) => item(o)).join('')}</ul></section>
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
    ${step('metal', `<div class="opts">${METALS.map(([v, n, dot]) => `<label class="opt"><input type="radio" name="metal" value="${v}"><span><i class="dot" style="background:${dot}"></i>${T.make.metals[v]}</span></label>`).join('')}</div>`)}
    ${step('name', `<label class="ask" for="make-name">${M.asks.name}</label><input class="field name-field" id="make-name" type="text" maxlength="40" placeholder="${T.home.namePlaceholder}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-describedby="make-name-hint">
      <p class="hint" id="make-name-hint" role="status" data-hint="${esc(M.nameHint)}">${M.nameHint}</p>
      <div class="opts" role="group" aria-label="${T.product.letters}">${LETTERS.map(([v, n, dot]) => `<label class="opt"><input type="radio" name="letters" value="${v}"${v === 'white' ? ' checked' : ''}><span><i class="dot" style="background:${dot}"></i>${M.lettersIn(n)}</span></label>`).join('')}</div>`, 'div')}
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

export function pages() {
  return {
    'index.html': home(),
    'shop/index.html': shop(),
    'make/index.html': make(),
    '404.html': notFound(),
    ...Object.fromEntries(products.map((p) => [`product/${p.slug}/index.html`, product(p)])),
  }
}
