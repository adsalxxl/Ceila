import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { T } from '../src/texts.js'

const root = resolve(import.meta.dirname, '..')
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

// The one place that keeps search engines away. Set to '' when the shop opens.
const ROBOTS = '<meta name="robots" content="noindex">'

// Where the site will live; link previews need full addresses.
const SITE = 'https://ceila.saltimedia.com'

// The wordmark, path for path as in images/logo.svg, taking the text colour.
const logoSvg = readFileSync(resolve(root, 'images/logo.svg'), 'utf8')
const logoInner = logoSvg.slice(logoSvg.indexOf('<g'), logoSvg.lastIndexOf('</svg>')).replace(/style="[^"]*"/g, '').replace(/\sid="[^"]*"/g, '').replace(/\s+/g, ' ')
export const logo = (cls = 'logo') => `<svg class="${cls}" viewBox="0 0 92.62664 32.836357" width="93" height="33" fill="currentColor" aria-hidden="true" focusable="false">${logoInner}</svg>`

export const icon = {
  search: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>',
  bag: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 9.5h15l-1.2 11H5.7z"/><path d="M8 12V8a4 4 0 0 1 8 0v4"/></svg>',
  close: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="m5.5 5.5 13 13m0-13-13 13"/></svg>',
  leaf: '<svg class="leaf" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M20.6 3.2C12 3.300 5.200 6.200 4.200 12.500c-.4 2.400.2 4.200 1.100 5.500l-2 2.700 1.500 1.100 2-2.700c1.600.7 3.700.9 5.900.1 6-2.100 8.300-8.500 7.900-16zM8 16.200l-.9-.6C9.600 12 12.500 9.300 16.200 7.300 13 10 10.300 12.800 8 16.200z"/></svg>',
}

export function layout({ path, title, description, body, page, theme = 'blush', footer = true, preload = '' }) {
  return `<!doctype html>
<html lang="${T.lang}" dir="${T.dir}" class="on-${theme}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${ROBOTS}
<meta name="theme-color" content="${theme === 'wine' ? '#4a0a22' : '#fed7dc'}">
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
<link rel="preload" href="/node_modules/@fontsource/rozha-one/files/rozha-one-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/node_modules/@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
${preload}
<link rel="stylesheet" href="/src/styles/site.css">
<script type="module" src="/src/pages/${page}.js"></script>
</head>
<body data-page="${page}">
<a class="skip" href="#content">${T.nav.skip}</a>
<header class="head">
  <a class="head-logo" href="/" aria-label="${T.nav.home}">${logo()}</a>
  <nav class="head-nav" aria-label="${T.nav.main}">
    <a href="/shop/"${path.startsWith('shop') || path.startsWith('product') ? ' aria-current="true"' : ''}>${T.nav.shop}</a>
    <a href="/make/"${path.startsWith('make') ? ' aria-current="true"' : ''}>${T.nav.make}</a>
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
    <div class="drawer-top"><h2 id="bag-title">${T.bag.title}</h2><button class="head-btn" type="button" data-close aria-label="${T.nav.close}">${icon.close}</button></div>
    <div class="bag-body" data-bag></div>
  </div>
</dialog>
<dialog class="search" id="search" aria-labelledby="search-title">
  <div class="search-in">
    <div class="drawer-top"><h2 id="search-title">${T.search.title}</h2><button class="head-btn" type="button" data-close aria-label="${T.nav.close}">${icon.close}</button></div>
    <label class="field-label" for="q">${T.search.label}</label>
    <input class="field search-field" id="q" type="search" autofocus autocomplete="off" spellcheck="false" enterkeyhint="search">
    <p class="hint" data-search-count role="status"></p>
    <ul class="search-list" data-search-list></ul>
  </div>
</dialog>
<p class="sr" role="status" data-live></p>
<noscript><p class="noscript">${T.noscript}</p></noscript>
</body>
</html>`
}

const foot = () => `<footer class="foot">
  <div class="foot-top">
    <p>${T.footer.about}</p>
    <ul>
      <li><a href="/shop/">${T.footer.shop}</a></li>
      ${['bag-charm', 'necklace', 'bracelet', 'earrings', 'phone-strap', 'home'].map((k) => `<li><a href="/shop/?kind=${k}">${T.shop.kinds[k]}</a></li>`).join('')}
    </ul>
    <ul>
      <li><a href="/make/">${T.footer.make}</a></li>
      <li><a href="/shop/?handmade=1">${T.shop.handmade}</a></li>
      <li><a href="#content">${T.footer.top}</a></li>
    </ul>
  </div>
  <a class="foot-logo" href="/" aria-label="${T.nav.home}">${logo('foot-mark')}</a>
</footer>`
