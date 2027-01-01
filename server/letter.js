// What the emails say. Tables and styles on the elements, because mail programs understand little else; nothing is loaded from anywhere.
// Whatever a person typed is escaped and finds its own direction. The address and the note of the customer are left out: somebody may
// have typed an address that is not theirs.
import { apart, between } from '../src/lib/words.js'
import { SITE_COLOURS as C } from './letter-colours.js'

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const FONT = "font-family:'Hanken Grotesk',Helvetica,Arial,sans-serif", HEAD = "font-family:'DM Serif Display',Georgia,'Times New Roman',serif;font-weight:400"
const own = (s) => `<span dir="auto">${esc(s).replace(/\n/g, '<br>')}</span>`
/** A name is only said when it is one: this email goes to whatever address was typed, and must not carry other people's messages. */
const called = (name) => (/^[\p{L}\p{M}\s'’.-]{1,40}$/u.test(name) && !/\.\S/.test(name) ? name : '')

const page = (title, body, foot) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:${C.ground};color:${C.ink};${FONT};font-size:16px;line-height:1.5">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.ground}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.surface}" style="width:100%;max-width:560px;border:1px solid ${C.edge};border-radius:12px">
<tr><td style="padding:28px 28px 8px;${HEAD};font-size:30px;line-height:1.1;color:${C.action}">ceila</td></tr>
${body}
<tr><td style="padding:20px 28px 28px;font-size:14px;color:${C.quiet};border-top:1px solid ${C.line}">${foot}</td></tr>
</table></td></tr></table></body></html>`
const part = (html, more = '') => `<tr><td style="padding:8px 28px;${more}">${html}</td></tr>`

/** order: what the page of the order shows, with name and link. */
export function letter(order, { site, contact, says, note, currency }) {
  const money = (n) => new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).format(n)
  const subject = `Your Ceila order ${order.number}`, name = called(order.name), day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${order.day}T12:00:00Z`))
  const word = (l) => (l.letters ? `With the name ${l.letters[0]}${l.letters.slice(1).toLowerCase()}` : '')
  const sums = [
    ['Goods', money(order.goods)], order.coupon && [`Coupon ${order.coupon}`, order.off ? `-${money(order.off)}` : 'Free'],
    order.shipping === null ? ['Shipping', 'Added later'] : [order.pickup ? 'Local pickup' : 'Shipping', order.shipping ? money(order.shipping) : 'Free'], ['Total', money(order.total)],
  ].filter(Boolean)
  const digits = (s) => s.replace(/\D/g, '')
  const reach = [
    contact.whatsapp && ['WhatsApp', contact.whatsapp, `https://wa.me/${digits(contact.whatsapp)}`], contact.phone && ['Phone', contact.phone, `tel:+${digits(contact.phone)}`],
    contact.email && ['Email', contact.email, `mailto:${encodeURI(contact.email)}`], contact.address && ['Address', contact.address], contact.hours && ['Hours', contact.hours],
  ].filter(Boolean)
  const owner = [order.pickup && `You chose local pickup, ${between(order.pickup)}.${order.pickup.where ? `\nPickup address: ${order.pickup.where}` : ''}`, says, !order.pickup && note].filter(Boolean), host = new URL(site).host
  const why = `You get this email because an order was sent with this address at ${host}. If it was not you, you can ignore it.`

  const text = [
    `Thank you${name ? `, ${apart(name)}` : ''}. We have your order.`, '', `Order ${order.number}, ${day}`, '',
    ...order.lines.flatMap((l) => [`${l.qty} x ${apart(l.name)}: ${money(l.sum)}`, ...(word(l) ? [`    ${word(l)}`] : [])]), '',
    ...sums.map(([a, b]) => `${a}: ${b}`), '', ...owner.flatMap((s) => [s, '']),
    'Follow your order here, until it is complete:', order.link, '', ...(reach.length ? ['How to reach us', ...reach.map(([a, b]) => `${a}: ${b.replace(/\n/g, ', ')}`), ''] : []), why,
  ].join('\n')

  const cell = `padding:10px 0;border-bottom:1px solid ${C.line};vertical-align:top`
  const html = page(subject, [
    part(`<h1 style="margin:0;${HEAD};font-size:26px;line-height:1.2;color:${C.heading}">Thank you${name ? `, ${own(name)}` : ''}.</h1><p style="margin:8px 0 0">We have your order <b>${esc(order.number)}</b> of ${day}.</p>`),
    part(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${order.lines.map((l) => `<tr><td style="${cell}"><b>${own(l.name)}</b>${word(l) ? `<br><span style="font-size:14px">${esc(word(l))}</span>` : ''}${l.qty > 1 ? `<br><span style="font-size:14px">${l.qty} of these</span>` : ''}</td><td align="right" style="${cell};padding-left:16px;white-space:nowrap">${money(l.sum)}</td></tr>`).join('')}
${sums.map(([a, b], i) => { const last = i === sums.length - 1 ? 'font-weight:700;font-size:18px;' : ''; return `<tr><td style="${last}padding:${i ? 4 : 12}px 0 0">${esc(a)}</td><td align="right" style="${last}padding:${i ? 4 : 12}px 0 0 16px;white-space:nowrap">${esc(b)}</td></tr>` }).join('')}</table>`),
    ...owner.map((s) => part(`<p style="margin:8px 0 0">${own(s)}</p>`)),
    part(`<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${C.action}" style="border-radius:24px"><a href="${esc(order.link)}" style="display:inline-block;padding:12px 24px;color:${C.surface};font-weight:700;text-decoration:none">Follow your order</a></td></tr></table><p style="margin:12px 0 0;font-size:14px;color:${C.quiet}">The link works until your order is complete: <a href="${esc(order.link)}" style="color:${C.heading};word-break:break-all">${esc(order.link)}</a></p>`, 'padding-top:16px;padding-bottom:20px'),
    reach.length ? part(`<h2 style="margin:0 0 4px;${HEAD};font-size:20px;color:${C.heading}">How to reach us</h2>${reach.map(([a, b, to]) => `<p style="margin:0 0 4px">${a}: ${to ? `<a href="${esc(to)}" style="color:${C.heading}">${own(b)}</a>` : own(b)}</p>`).join('')}`, 'padding-bottom:20px') : '',
  ].join('\n'), esc(why))
  return { subject, text, html }
}

export function testLetter({ site }) {
  const says = 'This is a test. It says that your shop can send emails from this mailbox.', host = new URL(site).host
  return { subject: 'Test email from Ceila', text: `${says}\n\n${host}`, html: page('Test email from Ceila', part(`<p style="margin:0 0 12px">${says}</p>`), esc(host)) }
}
