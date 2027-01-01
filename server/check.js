// What the owner may type, and what she is told when it does not fit. Every function returns clean values or throws a Problem
// that names all fields at once.
import { Problem } from './problem.js'
import { BASES, PIECES } from '../src/lib/pieces.js'
import { decode } from '../src/lib/design.js'
import { isDay } from './days.js'
import { codeOf } from './promo.js'
import { international, readPhone } from './phone.js'

const MOST = 1e8

/** Runs every rule and collects what is wrong: rules = { field: () => value }, fields under their path. */
function collect(rules) {
  const out = {}, fields = {}
  for (const [name, rule] of Object.entries(rules)) {
    try { out[name] = rule() } catch (e) { if (typeof e !== 'string') throw e; fields[name] = e }
  }
  const wrong = Object.values(fields)
  if (wrong.length) throw new Problem(400, 'invalid', wrong.length === 1 ? wrong[0] : `${wrong.length} things need another look.`, { fields })
  return out
}
const only = (given, rules) => Object.fromEntries(Object.entries(rules).filter(([k]) => given[k] !== undefined))
const object = (v) => { if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Problem(400, 'invalid', 'The request could not be read.'); return v }

const text = (v, max, { lines = false } = {}) => {
  if (v === null) return ''
  if (typeof v !== 'string') throw 'This has to be text.'
  // Invisible control signs go; a line break stays only where there are several lines.
  let s = v.toWellFormed().replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ')
  s = lines ? s.replace(/\n{3,}/g, '\n\n').trim() : s.replace(/\s+/g, ' ').trim()
  if ([...s].length > max) throw `This is too long: ${[...s].length} characters, ${max} at most.`
  return s
}
const needed = (v, max) => { const s = text(v, max); if (!/[\p{L}\p{N}\p{P}\p{S}]/u.test(s)) throw 'Give it a name.'; return s }
const flag = (v) => { if (typeof v !== 'boolean') throw 'This is either on or off.'; return v }
/** Decimal in, hundredths out. */
const money = (v, { zero = true } = {}) => {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw 'Write a price in numbers, like 24 or 24.50.'
  if (v < 0) throw 'A price cannot be below zero.'
  if (!zero && v === 0) throw 'Give it a price above zero.'
  if (v > MOST) throw 'This price is too high.'
  const cents = Math.round(v * 100)
  if (Math.abs(cents - v * 100) > 1e-4) throw 'A price has at most two digits after the point.'
  return cents
}

/** A whole number from min to max. */
const whole = (v, min, max, says) => { if (!Number.isInteger(v) || v < min || v > max) throw says; return v }
const day = (v) => { if (v === null || v === '') return null; if (!isDay(v)) throw 'Choose a day.'; return v }
const oneOf = (v, list, says) => { if (!list.includes(v)) throw says; return v }
const COUNT = 1e6, inStock = (v) => (v === null ? null : whole(v, 0, COUNT, 'Write how many there are, as a whole number.'))
const low = (v) => whole(v, 0, 9999, 'Write a whole number, like 2.')
const keptIn = (v) => text(v, 60)

export const nameOnly = (body, max = 40) => collect({ name: () => needed(object(body).name ?? '', max) }).name

/** ids: a list where each appears once. */
export function idList(body) {
  const { ids } = object(body)
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length) throw new Problem(400, 'invalid', 'The new order could not be read.')
  return ids
}

const PHOTOS = 8
/** before: the product as it is, when one is changed. */
export function product(body, { before, categories, tags }) {
  object(body)
  const given = before ? body : { name: '', categoryId: null, price: null, ...body }
  const strand = body.customisable ?? before?.customisable // then the beads make the price
  const rules = {
    name: () => needed(given.name, 80),
    categoryId: () => { if (!categories.has(given.categoryId)) throw 'Choose a category.'; return given.categoryId },
    price: () => (strand === true ? undefined : given.price === null ? (() => { throw 'Give it a price.' })() : money(given.price, { zero: false })),
    brief: () => text(given.brief, 90),
    text: () => text(given.text, 1200, { lines: true }),
    made: () => text(given.made, 160),
    fits: () => text(given.fits, 160),
    sale: () => {
      if (given.sale === null) return null
      const { kind, value, until = null } = typeof given.sale === 'object' ? given.sale : {}
      oneOf(kind, ['percent', 'price'], 'Choose a percentage or a sale price.')
      return { kind, value: kind === 'percent' ? whole(value, 1, 99, 'Write a percentage from 1 to 99, without a point.') : money(value, { zero: false }), until: day(until) }
    },
    // Afterwards the stock is changed under Stock only, where every change is written down.
    ...(before ? {} : { stock: () => inStock(given.stock) }),
    keptIn: () => keptIn(given.keptIn),
    low: () => low(given.low),
    ...Object.fromEntries(['handmade', 'customisable', 'soldOut', 'hidden', 'onHome', 'featured'].map((k) => [k, () => flag(given[k])])),
    tagIds: () => {
      if (!Array.isArray(given.tagIds)) throw 'The tags could not be read.'
      // "On sale" comes and goes by itself: sent back with the product it means nothing.
      const own = given.tagIds.filter((id) => id !== 'on-sale')
      if (own.some((id) => !tags.has(id))) throw 'One of these tags was deleted. Reload the page and choose again.'
      return [...new Set(own)]
    },
    photos: () => {
      const list = given.photos
      if (!Array.isArray(list) || list.some((p) => typeof p?.id !== 'string') || new Set(list.map((p) => p.id)).size !== list.length) throw 'The photos could not be read.'
      if (list.length > PHOTOS) throw `A product has at most ${PHOTOS} photos.`
      const at = (n) => { if (n === undefined) return 50; if (typeof n !== 'number' || !(n >= 0 && n <= 100)) throw 'The middle of a photo lies between 0 and 100.'; return n }
      return list.map((p) => ({ id: p.id, x: at(p.x), y: at(p.y) }))
    },
  }
  return collect(only(given, rules))
}

// Contact and social links
const latinDigits = (s) => s.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 15))
const email = (v) => {
  const s = text(v, 120)
  if (s && !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"'.]{2,}$/.test(s)) throw 'This does not look like an email address, like name@example.com.'
  return s
}
const phone = (v) => {
  const s = latinDigits(text(v, 40)).replace(/^00/, '+'), digits = s.replace(/\D/g, '')
  if (s && (!/^\+[\d\s().-]+$/.test(s) || digits.length < 7 || digits.length > 15)) throw 'Write the number with its country code, like +44 20 7946 0000.'
  return s
}
// Pinterest's own addresses per country, from the certificate of www.pinterest.com and where they lead, 2026-12-27.
const PINTEREST = 'at be ca ch cl co de dk ec es fr hu id ie in it jp kr mx nl nz pe ph pt ru se th tw uk vn co.at co.in co.kr co.nz co.uk com.au com.bo com.ec com.mx com.pe com.py com.uy com.vn'
// name: how the address of an account is made from its name. hosts: which addresses belong to the network.
const NETWORKS = {
  instagram: { label: 'Instagram', name: (n) => `https://www.instagram.com/${n}`, hosts: ['instagram.com', 'instagr.am'] },
  facebook: { label: 'Facebook', name: (n) => `https://www.facebook.com/${n}`, hosts: ['facebook.com', 'fb.com', 'fb.me', 'm.me'] },
  tiktok: { label: 'TikTok', name: (n) => `https://www.tiktok.com/@${n}`, hosts: ['tiktok.com'] },
  snapchat: { label: 'Snapchat', name: (n) => `https://www.snapchat.com/add/${n}`, hosts: ['snapchat.com'] },
  pinterest: { label: 'Pinterest', name: (n) => `https://www.pinterest.com/${n}`, hosts: ['pinterest.com', 'pin.it', ...PINTEREST.split(' ').map((c) => `pinterest.${c}`)] },
  youtube: { label: 'YouTube', name: (n) => `https://www.youtube.com/@${n}`, hosts: ['youtube.com', 'youtu.be'] },
  x: { label: 'X', name: (n) => `https://x.com/${n}`, hosts: ['x.com', 'twitter.com'] },
  telegram: { label: 'Telegram', name: (n) => `https://t.me/${n}`, hosts: ['t.me', 'telegram.me'] },
}
const social = (network, v) => {
  const s = text(v, 300), { label, name, hosts } = NETWORKS[network]
  if (!s) return ''
  const help = `Write the name of your ${label} page, like @ceila, or paste its full address.`
  if (!/[/:]/.test(s)) {
    const n = s.replace(/^@/, '')
    if (!/^[\w.-]{1,80}$/.test(n) || hosts.includes(n.replace(/^www\./, ''))) throw help
    return name(n)
  }
  const url = URL.parse(/^https?:\/\//i.test(s) ? s : `https://${s}`)
  const host = url?.hostname.replace(/^www\./, '')
  const ours = host && hosts.some((h) => host === h || host.endsWith(`.${h}`))
  if (!ours || url.username || url.port || url.pathname === '/') throw ours ? help : `This is not an address on ${label}. ${help}`
  url.protocol = 'https:'
  return url.href
}

/** The new address, the two switches and the text of a link; a plain text is only its address. had: what is saved now. */
const SAYS = 40
function socialPart(k, given, had) {
  const g = given === null || typeof given === 'string' ? { url: given } : object(given), at = `social.${k}`
  if (g.url !== undefined && text(g.url, 300) === '') return { [at]: () => ({ ...NO_LINK }) }
  return {
    [at]: () => (g.url === undefined ? had.url : social(k, g.url)),
    [`${at}.icon`]: () => (g.icon === undefined ? had.icon : flag(g.icon)),
    [`${at}.says`]: () => {
      const says = g.says === undefined ? had.says : flag(g.says), icon = g.icon === undefined ? had.icon : g.icon
      if ((g.url !== undefined || had.url) && !says && !icon) throw `Nobody will see this link. Show the icon or the text of ${NETWORKS[k].label}.`
      return says
    },
    [`${at}.text`]: () => {
      const s = g.text === undefined ? had.text : text(g.text, SAYS)
      if ((g.says ?? had.says) === true && !/[\p{L}\p{N}\p{P}\p{S}]/u.test(s)) throw 'Write the text that shoppers see, up to 40 signs.'
      return s
    },
  }
}
export const NO_LINK = { url: '', icon: true, says: false, text: '' }

/** now: the settings as they are. */
export function settings(body, now) {
  object(body)
  const part = (k) => (body[k] === undefined ? {} : object(body[k]))
  const c = part('contact'), s = part('social'), d = part('shipping'), o = part('orders'), p = part('pickup'), hours = { ...now.pickup, ...p }
  const time = (v) => { if (typeof v !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw 'Choose a time.'; return v }
  const flat = collect({
    ...only(Object.fromEntries(Object.entries(c).map(([k, v]) => [`contact.${k}`, v])), {
      'contact.email': () => email(c.email), 'contact.phone': () => phone(c.phone), 'contact.whatsapp': () => phone(c.whatsapp),
      'contact.address': () => text(c.address, 200, { lines: true }), 'contact.hours': () => text(c.hours, 200, { lines: true }),
    }),
    ...Object.assign({}, ...Object.keys(NETWORKS).filter((k) => s[k] !== undefined).map((k) => socialPart(k, s[k], now.social[k]))),
    ...(d.price === undefined ? {} : { 'shipping.price': () => (d.price === null ? null : money(d.price)) }),
    ...(d.note === undefined ? {} : { 'shipping.note': () => text(d.note, 160) }),
    ...(body.currency === undefined ? {} : { currency: () => { if (!Intl.supportedValuesOf('currency').includes(body.currency)) throw 'Choose a currency from the list.'; return body.currency } }),
    ...(o.open === undefined ? {} : { 'orders.open': () => flag(o.open) }),
    ...(o.says === undefined ? {} : { 'orders.says': () => text(o.says, 300, { lines: true }) }),
    ...(p.on === undefined ? {} : { 'pickup.on': () => flag(p.on) }),
    ...(p.where === undefined && p.on !== true ? {} : { 'pickup.where': () => { const s = text(hours.where, 200, { lines: true }); if (!s && hours.on) throw 'Write where shoppers pick up their order.'; return s } }),
    ...(p.price === undefined ? {} : { 'pickup.price': () => money(p.price) }),
    ...(p.from === undefined && p.until === undefined ? {} : { 'pickup.from': () => time(hours.from), 'pickup.until': () => { if (time(hours.until) <= hours.from) throw 'This has to be later than the beginning.'; return hours.until } }),
    ...(body.timeZone === undefined ? {} : { timeZone: () => { try { return new Intl.DateTimeFormat('en', { timeZone: body.timeZone }).resolvedOptions().timeZone } catch { throw 'Choose a time zone from the list.' } } }),
  })
  const out = {}
  for (const [path, v] of Object.entries(flat)) {
    const way = path.split('.'); if (way[0] === 'social' && way.length === 2 && typeof v === 'string') way.push('url')
    const last = way.pop(); way.reduce((o, k) => (o[k] ??= {}), out)[last] = v
  }
  return out
}

/** { 'base:necklace': 2200, 'piece:pearl': 100 } */
export function beads(body) {
  object(body)
  const rules = {}
  for (const [group, kind, list] of [['bases', 'base', BASES], ['pieces', 'piece', PIECES]]) {
    for (const [id, v] of Object.entries(body[group] === undefined ? {} : object(body[group]))) {
      rules[`${group}.${id}`] = () => { if (!list.some((x) => x.id === id)) throw 'This piece is not known.'; return [`${kind}:${id}`, money(v)] }
    }
  }
  return Object.fromEntries(Object.values(collect(rules)))
}

// Round 2: home page, stock, coupons, news, orders
/** The parts of the home page below the hero, in the order a shop starts with. */
export const PARTS = ['featured', 'ready', 'handmade', 'make']
export function home(body) {
  object(body)
  const ids = (k, most) => () => {
    if (!Array.isArray(body[k]) || body[k].some((id) => !Number.isInteger(id)) || new Set(body[k]).size !== body[k].length) throw 'The list could not be read.'
    if (body[k].length > most) throw `There is room for ${most} pieces.`
    return body[k]
  }
  const parts = () => {
    const list = body.parts, fits = Array.isArray(list) && list.length === PARTS.length && PARTS.every((id) => list.filter((p) => p?.id === id && typeof p.on === 'boolean').length === 1)
    if (!fits) throw 'The parts of the page could not be read. Reload it and try again.'
    return list.map(({ id, on }) => ({ id, on }))
  }
  return collect(only(body, { featured: ids('featured', 12), ready: ids('ready', 6), parts }))
}

const WHY = { came: 'came', sold: 'sold', broken: 'broken', counted: 'counted' }
export function stock(body) {
  object(body)
  const { productId, part } = body
  if ((productId === undefined) === (part === undefined) || (part !== undefined && typeof part !== 'string') || (productId !== undefined && !Number.isInteger(productId))) throw new Problem(400, 'invalid', 'Choose one product or one kind of bead.')
  if (body.change !== undefined && body.count !== undefined) throw new Problem(400, 'invalid', 'Either say how many came or went, or how many there are.')
  return { productId, part, ...collect(only(body, {
    change: () => whole(body.change, -COUNT, COUNT, 'Write a whole number, like 5.') || (() => { throw 'Write a number other than 0.' })(),
    count: () => inStock(body.count), low: () => low(body.low), keptIn: () => keptIn(body.keptIn), why: () => WHY[body.why] || text(body.why, 60),
  })) }
}

const MOST_LINES = 30, MOST_EACH = 20
export function coupon(body, before) {
  object(body)
  const given = before ? body : { code: '', kind: null, from: null, until: null, least: null, times: null, on: true, note: '', ...body }
  const kind = given.kind ?? before
  const rules = {
    code: () => { const c = codeOf(text(given.code, 40)); if (!/^[\p{L}\p{N}_-]{3,24}$/u.test(c)) throw 'A code has 3 to 24 letters and numbers, like SPRING10.'; return c },
    kind: () => oneOf(given.kind, ['percent', 'amount', 'free-shipping'], 'Choose what the coupon does.'),
    value: () => (kind === 'percent' ? whole(given.value, 1, 100, 'Write a percentage from 1 to 100, without a point.') : kind === 'amount' ? money(given.value ?? null, { zero: false }) : 0),
    from: () => day(given.from), until: () => day(given.until),
    least: () => (given.least === null || given.least === 0 ? null : money(given.least)),
    times: () => (given.times === null ? null : whole(given.times, 1, COUNT, 'Write how often it can be used, or leave it empty.')),
    on: () => flag(given.on), note: () => text(given.note, 160),
  }
  // Another kind needs its own number.
  return collect(only({ ...given, ...(!before || given.kind !== undefined ? { value: given.value ?? null } : {}) }, rules))
}

export const LOOKS = ['cherry', 'blush']
const link = (v) => {
  const s = text(v, 500)
  if (/^\/(?![\\/])\S*$/.test(s)) return s
  const url = URL.parse(/^[\w-]+(\.[\w-]+)+(\/|$)/.test(s) ? `https://${s}` : s)
  if (!url || url.protocol !== 'https:' || url.username) throw 'Write a page of your shop, like /shop/, or a full address that starts with https://.'
  return url.href
}
export function news(body, before) {
  object(body)
  const given = before ? body : { kind: null, title: '', text: '', button: null, coupon: null, photoId: null, from: null, until: null, on: true, look: LOOKS[0], ...body }
  const button = given.button || {}
  const out = collect({
    ...only(given, {
      kind: () => oneOf(given.kind, ['bar', 'popup'], 'Choose the bar or the popup.'),
      title: () => text(given.title, 60), text: () => text(given.text, 300, { lines: true }),
      coupon: () => (given.coupon ? codeOf(text(given.coupon, 40)) || null : null),
      photoId: () => { if (given.photoId !== null && typeof given.photoId !== 'string') throw 'The photo could not be read.'; return given.photoId || null },
      from: () => day(given.from), until: () => day(given.until), on: () => flag(given.on), look: () => oneOf(given.look, LOOKS, 'Choose one of the looks.'),
    }),
    ...(given.button === undefined ? {} : {
      'button.text': () => { const s = text(button.text ?? '', 30); if (!s && button.link) throw 'Write what the button says.'; return s },
      'button.link': () => { const s = text(button.link ?? '', 500); if (!s && button.text) throw 'Write where the button leads.'; return s && link(s) },
    }),
  })
  const { 'button.text': words, 'button.link': to, ...rest } = out
  return { ...rest, ...(to === undefined ? {} : { button: to ? { text: words, link: to } : null }) }
}

const state = (v) => oneOf(v, ['new', 'making', 'sent', 'done', 'cancelled'], 'Choose where the order stands.')
const lines = (list, of) => {
  if (!Array.isArray(list) || !list.length) throw new Problem(400, 'invalid', 'There is nothing in the bag yet.', { fields: { lines: 'There is nothing in the bag yet.' } })
  if (list.length > MOST_LINES) throw new Problem(400, 'invalid', `One order holds at most ${MOST_LINES} different pieces. Send the rest as a second one.`, { fields: { lines: `At most ${MOST_LINES} different pieces.` } })
  return list.map((l) => of(object(l)))
}
const unreadable = () => new Problem(400, 'invalid', 'The bag could not be read. Reload the page and try again.')
/** What a browser sends about a bag: which piece, which design, how many, which code. Nothing about money. */
export function bag(body) {
  object(body)
  const out = lines(body.lines, ({ slug, design, qty }) => {
    if (slug != null && (typeof slug !== 'string' || slug.length > 100)) throw unreadable()
    if (design != null && (typeof design !== 'string' || design.length > 200 || !decode(design))) throw unreadable()
    if (!slug && !design) throw unreadable()
    if (!Number.isInteger(qty) || qty < 1 || qty > MOST_EACH) throw new Problem(400, 'invalid', `Between 1 and ${MOST_EACH} of each piece, please. For more, write to us.`)
    return { slug: slug || null, design: design || null, qty }
  })
  const { coupon } = body
  if (coupon != null && (typeof coupon !== 'string' || coupon.length > 60)) throw new Problem(400, 'invalid', 'This code is too long.', { fields: { coupon: 'This code is too long.' } })
  return { lines: out, coupon: coupon ? codeOf(coupon) || null : null, pickup: body.pickup === true }
}
/** The mailbox emails are sent from. An empty address takes it away; a password only comes when she types one. */
export function mail(body) {
  object(body)
  if (!text(body.address ?? '', 300)) return { address: '' }
  return collect({
    on: () => flag(body.on ?? false), name: () => needed(body.name ?? '', 60).replace(/["<>]/g, ''), address: () => mailbox(body.address),
    password: () => { const v = body.password ?? ''; if (typeof v !== 'string' || v.length > 200 || /[\r\n\0]/.test(v)) throw 'This password cannot be used.'; return v },
    host: () => { const s = text(body.host ?? '', 253).toLowerCase(); if (!/^(?=.*[a-z])[a-z\d]([a-z\d-]*[a-z\d])?(\.[a-z\d]([a-z\d-]*[a-z\d])?)*$/.test(s)) throw 'Write the name of the server, like smtp.hostinger.com.'; return s },
    port: () => whole(body.port, 1, 65535, 'Write the port as a number. It is 465 or 587.'),
  })
}
export const mailTo = (body) => collect({ to: () => mailbox(object(body).to) }).to
const KEY = /^[\w-]{16,64}$/
const someone = (v, max) => { const s = text(v ?? '', max); if (!/[\p{L}\p{N}]/u.test(s)) throw 'Write your name.'; return s }
const EMAIL = /^[\w.!#$%&'*+/=?^`{|}~-]{1,64}@(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z][a-z\d-]{0,61}[a-z\d]$/i
export const mailbox = (v) => {
  const s = latinDigits(text(v ?? '', 300)).replace(/^mailto:/i, '')
  if (!EMAIL.test(s) || /^\.|\.\.|\.@/.test(s) || s.length > 254) throw 'Write an email address like name@example.com.'
  return s
}
export function shopperOrder(body) {
  const { lines, coupon, pickup } = bag(body)
  // The field nobody sees: only programs fill it in.
  if (body.website) throw new Problem(400, 'invalid', 'This order could not be sent. Reload the page and try again, or write to us.')
  if (typeof body.key !== 'string' || !KEY.test(body.key) || typeof body.total !== 'number' || !Number.isFinite(body.total)) throw unreadable()
  const who = collect({
    name: () => someone(body.name, 80),
    // A page from before there was this field sends none at all.
    email: () => { if (body.email === undefined) throw 'We need your email address too. If you see no field for it, reload the page: what you typed stays.'; return mailbox(body.email) },
    phone: () => readPhone(latinDigits(text(body.phone ?? '', 40)), body.country),
    address: () => { const s = text(body.address ?? '', 300, { lines: true }); if ([...s].length < 3) throw 'Write your address.'; return s },
    note: () => text(body.note ?? '', 500, { lines: true }),
  })
  return { lines, coupon, pickup, ...who, key: body.key, total: Math.round(body.total * 100) }
}
/** A sale the owner writes down. Only the lines are needed. */
export function ownOrder(body, today) {
  object(body)
  const wrong = {}
  const list = lines(body.lines, (l) => l).map((l, n) => {
    const got = {}
    for (const [k, rule] of Object.entries({
      productId: () => (l.productId == null ? null : whole(l.productId, 1, Number.MAX_SAFE_INTEGER, 'Choose a product.')),
      design: () => { if (l.design == null) return null; if (typeof l.design !== 'string' || l.design.length > 200 || !decode(l.design)) throw 'This strand could not be read.'; return l.design },
      text: () => { const s = text(l.text ?? '', 120); if (!s && l.productId == null && l.design == null) throw 'Write what was sold, or choose a product.'; return s },
      qty: () => whole(l.qty, 1, 9999, 'Write how many, as a whole number.'),
      price: () => (l.price == null ? undefined : money(l.price)),
    })) try { got[k] = rule() } catch (e) { if (typeof e !== 'string') throw e; wrong[`lines.${n}.${k}`] = e }
    return got
  })
  const rest = collect({
    name: () => text(body.name ?? '', 80), email: () => (text(body.email ?? '', 300) ? mailbox(body.email) : ''), phone: () => international(latinDigits(text(body.phone ?? '', 40))), address: () => text(body.address ?? '', 300, { lines: true }),
    note: () => text(body.note ?? '', 500, { lines: true }), ownNote: () => text(body.ownNote ?? '', 500, { lines: true }),
    day: () => { const d = day(body.day ?? null) || today; if (d > today) throw 'This day is still to come.'; return d },
    state: () => state(body.state ?? 'done'), paid: () => flag(body.paid ?? true),
    key: () => { if (body.key != null && (typeof body.key !== 'string' || !KEY.test(body.key))) throw 'The request could not be read.'; return body.key ?? undefined },
    ...Object.fromEntries(Object.entries(wrong).map(([k, says]) => [k, () => { throw says }])),
  })
  return { lines: list, ...rest }
}
export const orderChange = (body) => collect(only(object(body), {
  state: () => state(body.state), paid: () => flag(body.paid), note: () => text(body.note, 500, { lines: true }), ownNote: () => text(body.ownNote, 500, { lines: true }),
}))

/** Numbers and words behind a "?". */
export function query(q, rules) {
  const kinds = {
    id: (v) => (/^\d{1,15}$/.test(v) ? Number(v) : (() => { throw 'This is not a number.' })()),
    text: (v) => (typeof v === 'string' ? text(v, 100) : (() => { throw 'This could not be read.' })()),
    state: (v) => state(v), days: (v) => oneOf(Number(v), [7, 30, 90, 365], 'Choose 7, 30, 90 or 365 days.'),
  }
  return collect(Object.fromEntries(Object.entries(rules).filter(([k]) => q[k] !== undefined && q[k] !== '').map(([k, kind]) => [k, () => kinds[kind](q[k])])))
}

export const PASSWORD_MIN = 8
export function newPassword(v) {
  return collect({ next: () => {
    if (typeof v !== 'string' || [...v].length < PASSWORD_MIN) throw `Take at least ${PASSWORD_MIN} characters.`
    if (v.length > 200) throw 'Take at most 200 characters.'
    return v
  } }).next
}
