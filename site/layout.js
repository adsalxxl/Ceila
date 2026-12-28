import { T } from '../src/texts.js'
import { WORDMARK, WORDMARK_BOX } from '../src/lib/wordmark.js'
import { products, categories, news } from '../src/lib/catalogue.js'
import { auto } from '../src/lib/words.js'
import { networks, socialLink } from '../src/lib/networks.js'
import { SIGNS } from './signs.js'
import { bar, popup, keyOfNews } from '../src/lib/news.js'

// What the server knows and the templates need: the built files (server/files.js), the address of the catalogue, the contact details.
let site
export const about = (given) => { site = given }
/** Empty categories are not shown. */
export const kinds = () => categories.filter((c) => products.some((p) => p.kind === c.id))

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

// The one place that keeps search engines away. Set to '' when the shop opens.
const ROBOTS = '<meta name="robots" content="noindex">'

// Where the site will live; link previews need full addresses.
const SITE = 'https://ceila.saltimedia.com'

// The wordmark, letter by letter: on the home page each one flies in from the necklace.
export const logo = (cls = 'logo') => `<svg class="${cls}" viewBox="0 0 ${WORDMARK_BOX.join(' ')}" width="93" height="33" fill="currentColor" fill-rule="evenodd" aria-hidden="true" focusable="false">${WORDMARK.map(([l, d]) => `<path data-l="${l}" d="${d}"/>`).join('')}</svg>`

export const icon = {
  search: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>',
  bag: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 9.5h15l-1.2 11H5.7z"/><path d="M8 12V8a4 4 0 0 1 8 0v4"/></svg>',
  close: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="m5.5 5.5 13 13m0-13-13 13"/></svg>',
  back: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.500 5.500 8 12l6.500 6.500"/></svg>',
  on: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.500 5.500 16 12l-6.500 6.500"/></svg>',
  leaf: '<svg class="leaf" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M20.6 3.2C12 3.300 5.200 6.200 4.200 12.500c-.4 2.400.2 4.200 1.100 5.500l-2 2.700 1.500 1.100 2-2.700c1.600.7 3.700.9 5.900.1 6-2.100 8.300-8.500 7.900-16zM8 16.200l-.9-.6C9.600 12 12.500 9.300 16.200 7.300 13 10 10.300 12.800 8 16.200z"/></svg>',
}

// Before anything is drawn: a bar she has closed is not there, any other tells the page how much room it takes.
const BAR = `(d=>{const b=document.querySelector("[data-news-bar]");let k;try{k=localStorage.getItem("ceila.bar")}catch{}if(k===b.dataset.newsBar)b.remove();else d.style.setProperty("--bar",b.offsetHeight+"px")})(document.documentElement)`

const FONTS = ['@fontsource/dm-serif-display/files/dm-serif-display-latin-400-normal.woff2', '@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2'].map((f) => `node_modules/${f}`)

/** nonce: a page that lets no script run but those written here (site/order.js). It is for one person, so it is never listed and no card lies over it. */
export function layout({ path, title, description, body, page, footer = true, preload = '', styles = [], nonce = '' }) {
  // The meta tag is read by Vite's loader, for what it fetches later.
  const own = nonce && ` nonce="${nonce}"`
  return `<!doctype html>
<html lang="${T.lang}" dir="${T.dir}">
<head>
<meta charset="utf-8">${nonce && `
<meta property="csp-nonce"${own}>`}
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${ROBOTS || (nonce && '<meta name="robots" content="noindex">')}
<meta name="theme-color" content="#fcebe9">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${T.siteName}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${SITE}/social.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icon-180.png">
${FONTS.map((f) => `<link rel="preload" href="${site.file(f)}" as="font" type="font/woff2" crossorigin>`).join('')}
${preload}
${['site', 'header', 'sale', ...(news.bar || news.popup ? ['news'] : []), ...styles].map((f) => `<link rel="stylesheet" href="${site.file(`src/styles/${f}.css`)}">`).join('')}
<script${own} defer src="${site.catalogue}"></script>
${site.imports(`src/pages/${page}.js`).map((f) => `<link${own} rel="modulepreload" crossorigin href="${f}">`).join('')}
<script${own} type="module" crossorigin src="${site.file(`src/pages/${page}.js`)}"></script>
</head>
<body data-page="${page}">
<a class="skip" href="#content">${T.nav.skip}</a>
${news.bar ? `${bar(news.bar)}
<script${own}>${BAR}</script>
` : ''}<header class="head" data-head>
  <a class="head-logo" href="/" aria-label="${T.nav.home}">${logo()}</a>
  <nav class="head-nav" aria-label="${T.nav.main}">
    <a class="nav-shop" href="/shop/"${path.startsWith('shop') || path.startsWith('product') ? ' aria-current="true"' : ''}>${T.nav.shop}</a>
    <a class="nav-make" href="/make/"${path.startsWith('make') ? ' aria-current="true"' : ''}>${T.nav.make}</a>
  </nav>
  <button class="head-btn" type="button" data-open="search" aria-label="${T.nav.search}">${icon.search}</button>
  <button class="head-btn" type="button" data-open="bag" aria-label="${T.bag.open(0)}">${icon.bag}<span class="head-count" data-bag-count hidden></span></button>
</header>
<main id="content" tabindex="-1">
${body}
</main>
${footer ? foot() : ''}
<dialog class="drawer" id="bag" aria-labelledby="bag-title">
  <div class="drawer-in">
    <div class="drawer-top"><h2 id="bag-title" tabindex="-1">${T.bag.title}</h2><button class="head-btn" type="button" data-close aria-label="${T.nav.close}">${icon.close}</button></div>
    <div class="bag-body" data-bag></div>
  </div>
</dialog>
<dialog class="search" id="search" aria-labelledby="search-title">
  <div class="search-in">
    <div class="drawer-top"><h2 id="search-title">${T.search.title}</h2><button class="head-btn" type="button" data-close aria-label="${T.nav.close}">${icon.close}</button></div>
    <label class="field-label" for="q">${T.search.label}</label>
    <input class="field is-pill search-field" id="q" type="search" dir="auto" autofocus autocomplete="off" spellcheck="false" enterkeyhint="search">
    <p class="hint" data-search-count role="status"></p>
    <ul class="search-list" data-search-list></ul>
  </div>
</dialog>
${news.popup && page !== 'make' && !nonce ? `<dialog class="gift" data-popup="${keyOfNews(news.popup)}" aria-labelledby="gift-title">${popup(news.popup)}</dialog>
` : ''}<p class="sr" role="status" data-live></p>
<noscript><p class="noscript">${T.noscript}</p></noscript>
</body>
</html>`
}

/** The ways to reach the shop, one line each: only what the owner has filled in. */
export function ways() {
  const { contact: c } = site
  const digits = (n) => n.replace(/\D/g, '')
  // Each line with its sign in front, so that all of them begin at one edge. WhatsApp is only its sign and the number (the owner's ruling).
  const line = (sign, text, tag = 'span', more = '') => text && `<${tag} class="reach"${more}>${SIGNS[sign]}<span${auto(text)}>${esc(text)}</span></${tag}>`
  return [
    c.whatsapp && line('whatsapp', c.whatsapp, 'a', ` href="https://wa.me/${digits(c.whatsapp)}" rel="noopener" aria-label="${T.footer.whatsapp} ${esc(c.whatsapp)}"`),
    c.phone && line('phone', c.phone, 'a', ` href="tel:+${digits(c.phone)}" aria-label="${T.footer.phone} ${esc(c.phone)}"`),
    c.email && line('email', c.email, 'a', ` href="mailto:${esc(encodeURI(c.email))}"`),
    line('address', c.address), line('hours', c.hours),
  ].filter(Boolean)
}
function reach() {
  const { social } = site, lines = ways()
  // Links with words first, on the lines and edges of the others; the plain signs after them in one row.
  const seen = networks.map((n) => ({ ...n, ...social[n.id] })).filter((n) => n.url && (n.icon || n.says)).sort((a, b) => b.says - a.says)
  const signs = lines.length || seen.some((n) => n.says && n.icon)
  const links = seen.map((n) => `<li${n.says ? ' class="is-said"' : ''}>${socialLink(n, signs)}</li>`)
  return lines.length || links.length ? `<div class="foot-contact"><h2>${T.footer.contact}</h2>${lines.length ? `<address class="foot-reach" aria-label="${T.footer.contact}">${lines.join('')}</address>` : ''}${links.length ? `<ul class="foot-social" aria-label="${T.footer.social}">${links.join('')}</ul>` : ''}</div>` : ''
}
const foot = () => {
  const link = (href, text) => `<li><a href="${href}"${auto(text)}>${esc(text)}</a></li>`
  // One list in two columns: everything there is, then what is made by hand or to her name.
  const list = [link('/shop/', T.footer.all), ...kinds().map((c) => link(`/shop/?kind=${c.id}`, c.name)), link('/shop/?handmade=1', T.shop.handmade), link('/make/', T.footer.make)]
  return `<footer class="foot">
  <div class="foot-about"><a class="foot-logo" href="/" aria-label="${T.nav.home}">${logo('foot-mark')}</a><p>${T.footer.about}</p></div>
  <nav class="foot-goods" aria-labelledby="foot-goods"><h2 id="foot-goods">${T.footer.goods}</h2><ul>${list.join('')}</ul></nav>
  ${reach()}
</footer>`
}
