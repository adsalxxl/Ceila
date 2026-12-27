// What the owner may type, and what she is told when it does not fit. Every function returns clean values or throws a Problem
// that names all fields at once.
import { Problem } from './problem.js'
import { BASES, PIECES } from '../src/lib/pieces.js'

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
    ...Object.fromEntries(['handmade', 'customisable', 'soldOut', 'hidden', 'onHome'].map((k) => [k, () => flag(given[k])])),
    tagIds: () => {
      if (!Array.isArray(given.tagIds)) throw 'The tags could not be read.'
      if (given.tagIds.some((id) => !tags.has(id))) throw 'One of these tags was deleted. Reload the page and choose again.'
      return [...new Set(given.tagIds)]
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

export function settings(body) {
  object(body)
  const part = (k) => (body[k] === undefined ? {} : object(body[k]))
  const c = part('contact'), s = part('social'), d = part('shipping')
  const flat = collect({
    ...only(Object.fromEntries(Object.entries(c).map(([k, v]) => [`contact.${k}`, v])), {
      'contact.email': () => email(c.email), 'contact.phone': () => phone(c.phone), 'contact.whatsapp': () => phone(c.whatsapp),
      'contact.address': () => text(c.address, 200, { lines: true }), 'contact.hours': () => text(c.hours, 200, { lines: true }),
    }),
    ...Object.fromEntries(Object.keys(NETWORKS).filter((k) => s[k] !== undefined).map((k) => [`social.${k}`, () => social(k, s[k])])),
    ...(d.price === undefined ? {} : { 'shipping.price': () => (d.price === null ? null : money(d.price)) }),
    ...(d.note === undefined ? {} : { 'shipping.note': () => text(d.note, 160) }),
    ...(body.currency === undefined ? {} : { currency: () => { if (!Intl.supportedValuesOf('currency').includes(body.currency)) throw 'Choose a currency from the list.'; return body.currency } }),
  })
  const out = {}
  for (const [path, v] of Object.entries(flat)) { const [a, b] = path.split('.'); if (b) (out[a] ??= {})[b] = v; else out[a] = v }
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

export const PASSWORD_MIN = 8
export function newPassword(v) {
  return collect({ next: () => {
    if (typeof v !== 'string' || [...v].length < PASSWORD_MIN) throw `Take at least ${PASSWORD_MIN} characters.`
    if (v.length > 200) throw 'Take at most 200 characters.'
    return v
  } }).next
}
