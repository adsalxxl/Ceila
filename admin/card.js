// The card of a product as the store shows it (item() in site/pages.js, .card and .item in src/styles/site.css), from what
// is in the form right now. Its look is in card.css; scripts/check-admin.mjs compares both cards.
import { h, icon, filled } from './dom.js'
import { T } from './texts.js'
import { money, withSale } from './format.js'
import { priceTag, ribbon, saleWords } from './shared/sale.js'
import { RTL } from './shared/words.js'

const LEAF = 'M20.6 3.2C12 3.300 5.200 6.200 4.200 12.500c-.4 2.400.2 4.200 1.100 5.500l-2 2.700 1.500 1.100 2-2.700c1.600.7 3.700.9 5.900.1 6-2.100 8.300-8.500 7.900-16zM8 16.200l-.9-.6C9.600 12 12.500 9.300 16.200 7.300 13 10 10.300 12.800 8 16.200z'
const rtl = (t) => (RTL.test(t || '') ? '' : null)
/** HTML of the store's own making (src/lib/sale.js escapes what the owner wrote). */
export const made = (html) => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstElementChild }

export function card({ name, brief, price, photo, handmade, customisable, out, sale }) {
  const P = T.product, now = sale && price !== null ? withSale(price, sale) : null, runs = now !== null && now < price
  const im = photo?.src && h('img', { src: photo.large || photo.src, alt: '' })
  if (im) im.style.objectPosition = `${photo.x}% ${photo.y}%`
  return h('div', { class: 'item card', data: { card: '' } },
    h('div', { class: 'card-top' }, h('span', { class: 'shot' }, im), handmade && h('span', { class: 'made' }, filled(LEAF, '0 0 24 24', 'leaf', 17), P.handmade)),
    h('div', { class: 'item-words' }, h('span', { class: `item-name${name ? '' : ' is-ghost'}`, dir: 'auto', 'data-rtl': rtl(name) }, name || P.previewName),
      h('p', { class: `item-text${brief ? '' : ' is-ghost'}`, dir: 'auto', 'data-rtl': rtl(brief) }, brief || P.previewBrief)),
    h('div', { class: 'item-row' }, h('span', { class: `item-price${price === null ? ' is-ghost' : ''}` }, price === null ? money(0) : runs ? made(priceTag({ was: money(price), now: money(now), from: customisable ? P.fromWord : '' })) : customisable ? T.products.from(money(price)) : money(price)),
      h('span', { class: `item-add btn${out ? ' is-out' : ''}` }, out ? P.soldOut : customisable ? P.make : [icon('bag', 19), h('span', {}, P.add)])),
    out ? made(ribbon('gone', P.soldOut)) : runs && made(ribbon('sale', saleWords(sale))))
}
