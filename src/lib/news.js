// The owner's news, as HTML: a bar of satin above the header, or a gift card on the table. Shared with the admin's previews
// (/admin/shared/news.js): no DOM, no catalogue, no style="".
// news = { title, text, button: { text, link } | null, coupon: 'CODE' | '' | null, photo: { url, small, width, height, x, y } | null, look: 'cherry' | 'blush' }
import { auto } from './words.js'
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const CROSS = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="m5.5 5.5 13 13m0-13-13 13"/></svg>'
export const WORDS = { copy: 'Copy', copied: 'Copied', code: 'Code', close: 'Close', news: 'News' }

/** Changes with every word of it: what was closed stays closed only until something else is said. */
export function keyOfNews(n) {
  let h = 5381
  for (const c of [n.title, n.text, n.coupon, n.button?.text, n.button?.link].join('\n')) h = (h * 33 + c.codePointAt(0)) >>> 0
  return h.toString(36)
}
const safe = (link) => (/^(https?:\/\/|\/(?!\/)|mailto:|tel:)/i.test(link || '') ? link : '')
const go = (n, cls) => (n.button?.text && safe(n.button.link) ? `<a class="${cls}" href="${esc(safe(n.button.link))}"${/^https?:/i.test(n.button.link) ? ' rel="noopener"' : ''}${auto(n.button.text)}>${esc(n.button.text)}</a>` : '')
const code = (n) => (n.coupon ? `<button class="news-code" type="button" data-copy="${esc(n.coupon)}"><span class="sr">${WORDS.code} </span><b>${esc(n.coupon)}</b><span class="news-copy" data-copy-says>${WORDS.copy}</span></button>` : '')

export const bar = (n) => `<section class="bar is-${n.look === 'blush' ? 'blush' : 'cherry'}" aria-label="${WORDS.news}" data-news-bar="${keyOfNews(n)}"><div class="bar-in">
  <p class="bar-text">${n.title ? `<b${auto(n.title)}>${esc(n.title)}</b> ` : ''}${n.text ? `<span${auto(n.text)}>${esc(n.text)}</span>` : ''}</p>${code(n)}${go(n, 'bar-go')}
  </div><button class="bar-close" type="button" data-news-close aria-label="${WORDS.close}">${CROSS}</button></section>`

/** What lies in the <dialog class="gift">; the dialog itself is made by the page (site/layout.js) or by the admin's preview. */
export const popup = (n) => `<div class="gift-card is-${n.look === 'blush' ? 'blush' : 'cherry'}${n.photo ? ' has-photo' : ''}">
  <button class="gift-close" type="button" data-close aria-label="${WORDS.close}">${CROSS}</button>
  ${n.photo ? `<img class="gift-photo" src="${esc(n.photo.url)}" width="${n.photo.width}" height="${n.photo.height}" alt="" loading="lazy" decoding="async" data-x="${n.photo.x ?? 50}" data-y="${n.photo.y ?? 50}">` : ''}
  <span class="gift-band" aria-hidden="true"></span>
  <div class="gift-text" tabindex="-1" autofocus>${n.title ? `<h2 class="gift-title" id="gift-title"${auto(n.title)}>${esc(n.title)}</h2>` : ''}${n.text ? `<p${auto(n.text)}>${esc(n.text)}</p>` : ''}${code(n)}${go(n, 'btn gift-go')}</div>
</div>`
