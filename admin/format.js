// Prices, phone numbers, social names: how the owner writes them and how they are shown.
import { T } from './texts.js'
import { cents, withSale as saleOf } from './shared/prices.js'

const WESTERN = { '٠': 0, '١': 1, '٢': 2, '٣': 3, '٤': 4, '٥': 5, '٦': 6, '٧': 7, '٨': 8, '٩': 9, '۰': 0, '۱': 1, '۲': 2, '۳': 3, '۴': 4, '۵': 5, '۶': 6, '۷': 7, '۸': 8, '۹': 9 }
/** Arabic digits and signs to those of prices and phone numbers, one for one. */
export const digits = (s) => String(s).replace(/[٠-٩۰-۹]/g, (c) => WESTERN[c]).replace(/٫/g, '.').replace(/[٬،]/g, ',')

/** "24,50", "$ 24.5", "٢٤٫٥", "1,250.00" to a number; null when it is not a price. */
export function readPrice(text) {
  let s = digits(text).replace(/[\s\u00a0\u200e\u200f'’]/g, '').replace(/^[^\d.,-]+|[^\d.,]+$/g, '')
  if (!s) return null
  const comma = s.lastIndexOf(','), dot = s.lastIndexOf('.')
  // The last sign with one or two digits behind it is the decimal sign, every other one groups thousands.
  const at = Math.max(comma, dot), tail = s.length - at - 1
  if (at >= 0 && tail <= 2) s = s.slice(0, at).replace(/[.,]/g, '') + '.' + s.slice(at + 1)
  else s = s.replace(/[.,](?=\d{3}(\D|$))/g, '')
  if (!/^\d+(\.\d{0,2})?$|^\.\d{1,2}$/.test(s)) return null
  const n = Number(s)
  return n <= 1e6 ? n : null
}
export const writePrice = (n) => (n === null || n === undefined ? '' : Number.isInteger(n) ? String(n) : n.toFixed(2))

/** A whole number of things, "" or null: not said. NaN: this is no number. */
export function readCount(text) { const s = digits(text).trim(); return s === '' ? null : /^\d{1,5}$/.test(s) ? Number(s) : NaN }
/** What a product costs with a sale of { kind, value }. */
export const withSale = (price, sale) => (!sale || price === null ? price : saleOf(cents(price), { ...sale, value: sale.kind === 'percent' ? sale.value : cents(sale.value) }) / 100)
/** For wa.me: only digits. A number written without its country gets the one of the shop. */
export function chatNumber(phone, own = '') {
  let s = digits(phone || '').replace(/[^\d+]/g, '').replace(/^00/, '+')
  if (!s) return ''
  if (s[0] !== '+') {
    const mine = digits(own).replace(/[^\d+]/g, '').replace(/^00/, '+').match(/^\+(1|7|2[07]|3[0-469]|4[013-9]|5[1-8]|6[0-6]|8[1246]|9[0-58]|\d{3})/)
    if (!mine) return ''
    s = '+' + mine[1] + s.replace(/^0+/, '')
  }
  return s.slice(1)
}

let currency = 'USD'
export const useCurrency = (c) => { if (c) currency = c }
export const currencyNow = () => currency
const cache = {}
function formatter(c, whole) {
  const k = c + whole
  if (!cache[k]) {
    try { cache[k] = new Intl.NumberFormat(T.locale, { style: 'currency', currency: c, ...(whole ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }) } catch { cache[k] = new Intl.NumberFormat(T.locale) }
  }
  return cache[k]
}
export const money = (n, c = currency) => formatter(c, Number.isInteger(n)).format(n)
export const sign = (c = currency) => formatter(c, true).formatToParts(0).find((p) => p.type === 'currency')?.value || c
export const signFirst = (c = currency) => formatter(c, true).formatToParts(0).findIndex((p) => p.type === 'currency') === 0

const HOSTS = {
  instagram: ['instagram.com', 'www.instagram.com/'], facebook: ['facebook.com|fb.com|fb.me', 'www.facebook.com/'], tiktok: ['tiktok.com', 'www.tiktok.com/@'], snapchat: ['snapchat.com', 'www.snapchat.com/add/'],
  pinterest: ['pinterest.[a-z.]+|pin.it', 'www.pinterest.com/'], youtube: ['youtube.com|youtu.be', 'www.youtube.com/@'], x: ['x.com|twitter.com', 'x.com/'], telegram: ['t.me|telegram.me', 't.me/'],
}
/** The address behind "@name", "name" or a pasted link: { url, show } or null when it does not belong to that network. */
export function socialLink(net, text) {
  const s = text.trim(), [hosts, base] = HOSTS[net]
  if (!s) return null
  let url
  if (/^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/|$|\?)/i.test(s) && (s.includes('/') || new RegExp(`(^|\\.)(${hosts})$`, 'i').test(s))) {
    try { url = new URL(/^https?:/i.test(s) ? s.replace(/^http:/i, 'https:') : 'https://' + s) } catch { return null }
    if (!new RegExp(`(^|\\.)(${hosts})$`, 'i').test(url.hostname) || url.pathname.length < 2) return null
    url = url.href
  } else {
    const name = s.replace(/^@+/, '')
    if (!/^[\w.-]{1,80}$/.test(name)) return null
    url = 'https://' + base + encodeURI(name)
  }
  let show = url.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '')
  try { show = decodeURI(show) } catch { /* shown as it is */ }
  return { url, show }
}
/** What to write beside the sign: the name of the account, "@ceila.co"; without one in the address, the address. */
export function socialName(net, text) {
  const l = socialLink(net, text)
  if (!l) return ''
  const [name, more] = l.show.replace(/[?#].*$/, '').split('/').slice(net === 'snapchat' ? 2 : 1)
  return [...(name && !more && !/\.php$/.test(name) ? `@${name.replace(/^@/, '')}` : l.show)].slice(0, 40).join('')
}
/** For "is there already": the same name in any case. */
export const same = (a, b) => a.trim().normalize('NFKC').toLowerCase() === b.trim().normalize('NFKC').toLowerCase()
