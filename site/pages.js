import { T } from '../src/texts.js'
import { products, pictures, money, bySlug, hasStill } from '../src/lib/catalogue.js'
import { PIECES, BASES } from '../src/strand/pieces.js'
import { layout, esc, icon } from './layout.js'

const mark = (p) => (p.handmade ? `<span class="made">${icon.leaf}${T.product.handmade}</span>` : '')
const pic = (p, i, { lazy = true, cls = '', sizes = '' } = {}) => {
  const im = pictures(p)[i]
  if (!im) return `<span class="pic-none" aria-hidden="true"></span>`
  return `<img class="${im.photo ? 'photo' : 'render'} ${cls}" src="${im.src}" width="${im.width}" height="${im.height}" alt="${esc(im.photo ? T.product.worn(p.name) : T.product.view(p.name, i))}"${lazy ? ' loading="lazy"' : ' fetchpriority="high"'} decoding="async"${im.photo ? ` style="--own:${im.width}px"` : ''}${sizes ? ` sizes="${sizes}"` : ''}>`
}

const item = (p, cls = '', opts) => `<li class="item ${cls} ${pictures(p)[0]?.photo ? 'is-photo' : ''}" data-slug="${p.slug}" data-kind="${p.kind}" data-price="${p.price}"${p.handmade ? ' data-handmade' : ''}${p.customisable ? ' data-customisable' : ''}>
  <a href="/product/${p.slug}/">
    <span class="item-pic">${pic(p, 0, opts)}</span>
    <span class="item-text"><span class="item-name">${esc(p.name)}</span><span class="item-price">${money(p.price)}</span>${mark(p)}</span>
  </a>
</li>`

export const nameField = (id, label, hint) => `<label class="field-label" for="${id}">${label}</label>
<input class="field name-field" id="${id}" type="text" maxlength="40" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" aria-describedby="${id}-hint">
<p class="hint" id="${id}-hint" role="status" data-hint="${esc(hint)}">${hint}</p>`

function home() {
  const ready = ['heart-necklace', 'cherry-bag-charm', 'pearl-bow-earrings', 'glass-bead-bracelet', 'bow-bag-charm']
  const lily = bySlug['lily-bag-charm']
  const still = hasStill('hero-still.webp')
  return layout({
    path: '',
    page: 'home',
    title: T.home.title,
    description: T.home.description,
    preload: still ? `<link rel="preload" as="image" href="/products/hero-still.webp" media="(min-width: 700px)" fetchpriority="high"><link rel="preload" as="image" href="/products/hero-still-phone.webp" media="(max-width: 699.9px)" fetchpriority="high">` : '',
    body: `<section class="hero" data-hero>
  <div class="hero-stage" data-stage>${still ? `<picture class="hero-still"><source media="(max-width: 699.9px)" srcset="/products/hero-still-phone.webp"><img src="/products/hero-still.webp" alt="" decoding="async"></picture>` : ''}</div>
  <div class="hero-text" data-hero-text>
    <h1>${T.home.headline.map((l) => `<span>${l}</span>`).join(' ')}</h1>
  </div>
  <form class="hero-form" data-hero-form>
    <div class="hero-name">${nameField('hero-name', T.home.nameLabel, T.home.nameHint)}</div>
    <fieldset class="hero-clips"><legend class="field-label">${T.home.clipLabel}</legend><div class="clips" data-clips></div></fieldset>
    <div class="hero-go"><button class="btn" type="submit">${T.home.make}</button><a class="link" href="/shop/">${T.home.shop}</a></div>
  </form>
</section>

<section class="ready" aria-labelledby="ready-title">
  <div class="ready-head"><h2 id="ready-title">${T.home.ready.title}</h2><p>${T.home.ready.text}</p><a class="link" href="/shop/">${T.home.ready.link}</a></div>
  <ul class="table">${ready.map((s, i) => item(bySlug[s], `t${i + 1}`)).join('')}</ul>
</section>

<section class="hand" aria-labelledby="hand-title">
  <a class="hand-pic" href="/product/${lily.slug}/" tabindex="-1" aria-hidden="true">${pic(lily, 0)}</a>
  <div class="hand-text">
    <h2 id="hand-title">${T.home.handmade.title}</h2>
    <p>${icon.leaf}${T.home.handmade.text}</p>
    <p class="hand-item"><a class="link" href="/product/${lily.slug}/">${lily.name}</a> ${money(lily.price)}</p>
    <a class="link" href="/shop/?handmade=1">${T.home.handmade.link}</a>
  </div>
</section>

<section class="velvet" aria-labelledby="velvet-title">
  <div class="velvet-head"><h2 id="velvet-title">${T.home.bases.title}</h2><p>${T.home.bases.text}</p></div>
  <ul class="tray">${BASES.map((b) => {
    const p = products.find((x) => x.customisable && x.kind === b.id)
    return `<li class="well well-${b.id}"><a href="/make/?base=${b.id}">${p ? pic(p, 0).replace(/alt="[^"]*"/, 'alt=""') : ''}<span class="well-text"><span class="well-name">${b.name}</span><span>${T.bases[b.id]}</span></span></a></li>`
  }).join('')}</ul>
</section>`,
  })
}

function shop() {
  const kinds = Object.entries(T.shop.kinds)
  return layout({
    path: 'shop',
    page: 'shop',
    title: T.shop.metaTitle,
    description: T.shop.description,
    body: `<section class="shop">
  <form class="filters" data-filters>
    <h1>${T.shop.title}</h1>
    <label class="sort"><span>${T.shop.sort}</span><span class="select"><select name="sort"><option value="">${T.shop.sorts.chosen}</option><option value="low">${T.shop.sorts.low}</option><option value="high">${T.shop.sorts.high}</option></select></span></label>
    <fieldset class="kinds"><legend class="sr">${T.shop.kindLabel}</legend>${kinds.map(([k, n], i) => `<label class="chip"><input type="radio" name="kind" value="${k === 'all' ? '' : k}"${i ? '' : ' checked'}><span>${n}</span></label>`).join('')}</fieldset>
    <fieldset class="only"><legend class="sr">${T.shop.onlyLabel}</legend>
      <label class="check"><input type="checkbox" name="handmade" value="1"><span>${T.shop.handmade}</span></label>
      <label class="check"><input type="checkbox" name="customisable" value="1"><span>${T.shop.customisable}</span></label>
    </fieldset>
    <p class="count" role="status" data-count>${T.shop.count(products.length)}</p>
  </form>
  <script>if (location.search) document.documentElement.classList.add("is-filtering")</script>
  <ul class="shelf" data-shelf>${products.map((p, i) => item(p, '', { lazy: i > 2 })).join('')}</ul>
  <div class="empty" data-empty hidden><h2>${T.shop.empty.title}</h2><p>${T.shop.empty.text}</p><p class="row"><button class="btn" type="button" data-reset>${T.shop.empty.reset}</button><a class="link" href="/make/">${T.shop.empty.make}</a></p></div>
</section>`,
  })
}

function related(p) {
  const score = (o) => (o.kind === p.kind ? 2 : 0) + (o.handmade === p.handmade ? 1 : 0) + (/cherry/.test(o.slug) && /cherry/.test(p.slug) ? 2 : 0) + (/pearl|bow/.test(o.slug) && /pearl|bow/.test(p.slug) ? 1 : 0)
  return products.filter((o) => o !== p).sort((a, b) => score(b) - score(a)).slice(0, 3)
}

function product(p) {
  const pics = pictures(p)
  return layout({
    path: `product/${p.slug}`,
    page: 'product',
    title: `${p.name}, ${T.siteName}`,
    description: T.product.description(p),
    body: `<article class="prod" data-product="${p.slug}">
  <div class="prod-pics${pics[0]?.photo ? ' only-photo' : ''}" data-n="${pics.length}">${pics.map((_, i) => `<div class="prod-pic">${pic(p, i, { lazy: i > 0 })}</div>`).join('')}</div>
  <div class="prod-buy">
    <h1>${esc(p.name)}</h1>
    <p class="prod-price">${money(p.price)}</p>
    <p class="prod-text">${esc(p.text)}</p>
    ${p.handmade ? `<p>${mark(p)}</p>` : ''}
    ${p.customisable
      ? `<p class="prod-go"><a class="btn" href="/make/?from=${p.slug}">${T.product.make}</a></p><p class="hint">${T.product.makeNote}</p>`
      : `<form class="prod-go" data-buy><div class="qty" role="group" aria-label="${T.product.qty}"><button type="button" data-step="-1" aria-label="${T.product.less}">−</button><output data-qty>1</output><button type="button" data-step="1" aria-label="${T.product.more}">+</button></div><button class="btn" type="submit" data-add>${T.product.add}</button></form>`}
  </div>
</article>
<section class="also" aria-labelledby="also-title"><h2 id="also-title">${T.product.related}</h2><ul class="also-list">${related(p).map((o) => item(o)).join('')}</ul></section>`,
  })
}

function make() {
  const radio = (name, id, label, extra = '') => `<label class="pick"><input type="radio" name="${name}" value="${id}"><span>${label}${extra}</span></label>`
  return layout({
    path: 'make',
    page: 'make',
    theme: 'wine',
    footer: false,
    title: T.make.metaTitle,
    description: T.make.description,
    body: `<div class="maker" data-maker>
  <div class="maker-view">
    <div class="maker-stage" data-stage></div>
    <p class="maker-note" data-note></p>
    <div class="maker-tools"><button type="button" class="tool" data-undo disabled>${T.make.undo}</button><button type="button" class="tool" data-over>${T.make.over}</button><button type="button" class="tool" data-share>${T.make.share}</button></div>
    <div class="maker-strip"><ol class="strip" data-strip aria-label="${T.make.strand}"></ol><div class="edit" data-edit hidden></div></div>
  </div>
  <form class="maker-panel" data-panel>
    <h1>${T.make.title}</h1>
    <nav class="jump" data-jump aria-label="${T.make.jump}">${Object.entries(T.make.steps).map(([k, n]) => `<a href="#step-${k}">${n}</a>`).join('')}</nav>
    <fieldset id="step-base"><legend>${T.make.base}</legend><div class="picks">${BASES.map((b) => radio('base', b.id, b.name, ` <small>${money(b.price)}</small>`)).join('')}</div></fieldset>
    <fieldset id="step-metal"><legend>${T.make.metal}</legend><div class="picks">${Object.entries(T.make.metals).map(([k, n]) => radio('metal', k, `<i class="dot dot-${k}"></i>${n}`)).join('')}</div></fieldset>
    <div class="maker-name" id="step-name">${nameField('make-name', T.make.name, T.make.nameHint)}</div>
    ${['bead', 'charm'].map((kind) => `<fieldset id="step-${kind}"><legend>${T.make[kind + 's']}</legend><div class="wells" data-wells="${kind}">${PIECES.filter((p) => p.kind === kind).map((p) => `<div class="piece" data-piece="${p.id}"></div>`).join('')}</div></fieldset>`).join('')}
  </form>
  <div class="maker-bar"><p class="maker-count" data-count></p><p class="maker-total"><span class="sr">${T.make.total}</span><span data-total></span></p><button type="button" class="btn" data-add>${T.product.add}</button></div>
</div>`,
  })
}

const notFound = () => layout({
  path: '404', page: 'lost', title: T.notFound.meta, description: T.notFound.text,
  body: `<section class="lost"><div class="lost-strand" data-lost aria-hidden="true"></div><h1>${T.notFound.title}</h1><p>${T.notFound.text}</p><p class="row"><a class="btn" href="/shop/">${T.notFound.shop}</a><a class="link" href="/make/">${T.notFound.make}</a></p></section>`,
})

export function pages() {
  return {
    'index.html': home(),
    'shop/index.html': shop(),
    'make/index.html': make(),
    '404.html': notFound(),
    ...Object.fromEntries(products.map((p) => [`product/${p.slug}/index.html`, product(p)])),
  }
}
