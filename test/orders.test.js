import assert from 'node:assert/strict'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { encode, fromProduct, starter, withName } from '../src/lib/design.js'
import { bad, clock, is, open, picture, same, shopper } from './help.js'

const named = (kind, name, slug) => encode(withName(slug ? fromProduct(slug, kind) : starter(kind), name).design)
const BRACELET = { slug: 'name-bracelet', design: named('bracelet', 'LAYLA', 'name-bracelet'), qty: 1 }, CHERRY = { slug: 'cherry-bag-charm', qty: 1 }
/** A shop that takes orders. */
async function selling(t, more = {}) {
  const s = await open(t, { trustCf: true, ...more })
  await s.call('PATCH', '/settings', { orders: { open: true, says: 'We call you.' }, shipping: { price: 4.5 }, contact: { whatsapp: '+44 7700 900000' } })
  s.count = (productId, count) => s.call('POST', '/stock', { productId, count })
  s.left = async (id) => (await s.call('GET', `/products/${id}`)).body.stock
  /** Asks for the price first, as the bag does. */
  s.order = async (lines, { from, ...o } = {}) => { const { total } = (await s.ask('/check', { lines, coupon: o.coupon }, { from })).body; return s.ask('/orders', shopper({ lines, total, ...o }), { from }) }
  return s
}

test('a bag: the server alone knows what it costs', async (t) => {
  clock(t, '2027-03-10T10:00:00Z')
  const s = await selling(t), check = async (lines, coupon) => (await s.ask('/check', { lines, coupon })).body
  await s.call('PATCH', '/products/1', { sale: { kind: 'price', value: 18 } }); await s.call('PATCH', '/products/7', { sale: { kind: 'percent', value: 15 } })
  await s.call('POST', '/coupons', { code: 'SPRING10', kind: 'percent', value: 10 }); await s.call('POST', '/coupons', { code: 'FREE', kind: 'free-shipping' }); await s.call('POST', '/coupons', { code: 'FIVE', kind: 'amount', value: 5, least: 30 })
  await s.count(1, 3)
  const q = await check([{ ...CHERRY, qty: 2, price: 0.01 }, BRACELET], ' spring10')
  // 31 for the strand as it starts, five letters more: 38.50, and 15% off that
  same(q, {
    lines: [
      { slug: 'cherry-bag-charm', design: null, name: 'Cherry bag charm', qty: 2, was: 24, price: 18, sum: 36, soldOut: false, left: 3 },
      { slug: 'name-bracelet', design: BRACELET.design, name: 'Name bracelet', qty: 1, was: 38.5, price: 32.73, sum: 32.73, soldOut: false, left: null },
    ], goods: 68.73, coupon: { code: 'SPRING10', says: '10% off', off: 6.87 }, couponError: null, shipping: 4.5, total: 66.36,
  })
  same((await check([CHERRY], 'FREE')).coupon, { code: 'FREE', says: 'Free shipping', off: 4.5 }); is((await check([CHERRY], 'FREE')).total, 18)
  const few = await check([CHERRY], 'five'); is(few.coupon, null); is(few.couponError, 'This coupon works from $30.'); is(few.total, 22.5)
  is((await check([{ ...CHERRY, qty: 2 }], 'five')).coupon.says, '$5 off')
  // A strand from nothing has no sale; nor has one that only says it belongs to the product
  const free = await check([{ design: BRACELET.design, qty: 1 }, { slug: 'name-bracelet', design: named('necklace', 'LAYLA'), qty: 1 }, { slug: 'cherry-bag-charm', design: BRACELET.design, qty: 1 }])
  same(free.lines.map((l) => [l.slug, l.name, l.price === l.was]), [[null, 'Bracelet', true], [null, 'Necklace', true], [null, 'Bracelet', true]])
  // From an older bag: a customisable piece without a design is the strand it starts with
  same((await check([{ slug: 'name-bracelet', qty: 1 }])).lines[0].price, 26.35)
  // More than there are, the same piece on two lines, sold out, hidden, never there
  const more = await check([{ ...CHERRY, qty: 2 }, { ...CHERRY, qty: 3 }]); same([more.lines.length, more.lines[0].qty, more.lines[0].left], [1, 3, 3])
  await s.call('PATCH', '/products/2', { soldOut: true }); await s.call('PATCH', '/products/3', { hidden: true })
  const gone = await check([{ slug: 'lily-bag-charm', qty: 1 }, { slug: 'bow-bag-charm', qty: 1 }, { slug: 'never-there', qty: 1 }, CHERRY])
  same(gone.lines.map((l) => [l.soldOut, !!l.gone, l.name, l.sum]), [[true, false, 'Crocheted lily charm', 0], [true, true, '', 0], [true, true, '', 0], [false, false, 'Cherry bag charm', 18]]); is(gone.total, 22.5)
  await s.call('PATCH', '/settings', { shipping: { price: null } }); is((await check([CHERRY])).shipping, null); is((await check([CHERRY])).total, 18)
  is((await s.ask('/orders', shopper({ lines: [CHERRY], total: 18 }))).status, 201)
})

test('an order: arrives, takes its stock, keeps what it was', async (t) => {
  clock(t, '2027-03-10T22:30:00Z') // the 11th in Damascus
  const s = await selling(t), photoId = (await s.upload(await picture().jpeg().toBuffer())).body.id
  await s.call('PATCH', '/products/1', { photos: [{ id: photoId }], sale: { kind: 'price', value: 18 } }); await s.count(1, 5)
  await s.call('POST', '/stock', { part: 'pearl:white', count: 100 }); await s.call('POST', '/stock', { part: 'letter:white:L', count: 1 })
  const r = await s.order([{ ...CHERRY, qty: 2 }, { ...BRACELET, qty: 2 }], { name: ' ليلى  مثال ', phone: '٠٩٠٠ ١٢٣ ٤٥٦', address: 'شارع المثال\nدمشق', note: 'Wrap it' })
  is(r.status, 201); same(Object.keys(r.body), ['number', 'whatsapp'])
  assert.match(r.body.number, /^CE-[34679CDFGHJKMNPQRTWXY]{4}$/); is(r.body.whatsapp, `https://wa.me/447700900000?text=${encodeURIComponent(`Hello, I have just sent the order ${r.body.number}.`)}`)
  const o = (await s.call('GET', `/orders/${r.body.number.toLowerCase()}`)).body
  same([o.source, o.state, o.paid, o.held, o.day, o.name, o.phone, o.address, o.note, o.goods, o.shipping, o.total], ['store', 'new', false, true, '2027-03-11', 'ليلى مثال', '0900 123 456', 'شارع المثال\nدمشق', 'Wrap it', 113, 4.5, 117.5])
  const [a, b] = o.lines
  same([a.name, a.qty, a.was, a.price, a.sum, a.photo.id, a.design, a.parts], ['Cherry bag charm', 2, 24, 18, 36, photoId, null, []])
  same([b.productId, b.name, b.design, b.base, b.metal, b.letters], [7, 'Name bracelet', BRACELET.design, 'Bracelet', 'Gold-tone', 'LAYLA'])
  // The parts list: per piece on the line, and what is short for all of them
  same(b.parts.map((p) => [p.id, p.count]).sort(), [['letter:white:A', 2], ['letter:white:L', 2], ['letter:white:Y', 1], ['pearl:white', 16], ['small-pearl:white', 2]])
  same(o.short.map((p) => [p.id, p.count, p.name, p.letter]), [['letter:white:L', 3, 'Letter bead', 'L']])
  is(await s.left(1), 3)
  const stock = (await s.call('GET', '/stock')).body, part = (id) => stock.parts.find((p) => p.id === id).stock
  is(part('pearl:white'), 68); is(part('letter:white:L'), -3); is(part('letter:white:A'), null)

  // Later changes of the shop change nothing about it, and its picture stays when the product is gone for good
  await s.call('PATCH', '/products/1', { name: 'Other', price: 99, sale: null, photos: [] })
  same((await s.call('GET', `/orders/${o.number}`)).body.lines[0], { ...a })
  await s.call('DELETE', '/products/1')
  t.mock.timers.setTime(Date.parse('2027-06-10T10:00:00Z')); await s.close()
  const later = await open(t, { dir: s.dir }), line = (await later.call('GET', `/orders/${o.number}`)).body.lines[0]
  is((await later.call('GET', '/products')).body.deleted.length, 0)
  same([line.productId, line.name, line.photo.id], [null, 'Cherry bag charm', photoId]); is((await later.raw('GET', line.photo.url)).status, 200)
  is((await later.call('PATCH', `/orders/${o.number}`, { state: 'cancelled' })).status, 200)
})

test('a second tap makes no second order, the last piece is sold once', async (t) => {
  const s = await selling(t)
  await s.count(1, 1)
  const body = shopper({ lines: [CHERRY], total: 28.5 }), both = await Promise.all([s.ask('/orders', body), s.ask('/orders', body), s.ask('/orders', body)])
  same(both.map((r) => r.status), [201, 201, 201]); is(new Set(both.map((r) => r.body.number)).size, 1)
  is(await s.left(1), 0); is((await s.call('GET', '/products/1')).body.out, true); is((await s.call('GET', '/products/1')).body.soldOut, false)
  assert.match(await s.page('/product/cherry-bag-charm/'), /data-add disabled>Sold out/) // on the store at once
  await s.count(3, 1)
  const two = await Promise.all(['192.0.2.8', '192.0.2.9'].map((from) => s.ask('/orders', shopper({ lines: [{ slug: 'bow-bag-charm', qty: 1 }], total: 26.5 }), { from })))
  same(two.map((r) => r.status).sort(), [201, 409]); is(await s.left(3), 0)
  const lost = two.find((r) => r.status === 409); bad(lost, 409, 'changed'); same(lost.body.error.quote.lines.map((l) => [l.name, l.soldOut, l.left]), [['Bow bag charm', true, 0]])
  is((await s.call('GET', '/orders')).body.counts.new, 2)
})

test('whatever changed since the bag was filled: 409, the new state, and nothing is ordered', async (t) => {
  const s = await selling(t)
  await s.count(1, 2); await s.call('POST', '/coupons', { code: 'ONCE', kind: 'percent', value: 50, times: 1 })
  const send = (o) => s.ask('/orders', shopper({ lines: [CHERRY], total: 28.5, ...o })), changed = async (o, look) => { const r = await send(o); bad(r, 409, 'changed'); look?.(r.body.error.quote) }
  await changed({ total: 28.49 }, (q) => is(q.total, 28.5)); await changed({ total: 4.5 })
  await changed({ lines: [{ ...CHERRY, qty: 3 }], total: 76.5 }, (q) => same([q.lines[0].qty, q.lines[0].left], [2, 2]))
  await changed({ coupon: 'NOTHING' }, (q) => assert.match(q.couponError, /does not work/))
  await s.call('PATCH', '/products/1', { price: 25 }); await changed({}, (q) => is(q.total, 29.5)); await s.call('PATCH', '/products/1', { price: 24 })
  await s.call('PATCH', '/settings', { shipping: { price: 5 } }); await changed({}); await s.call('PATCH', '/settings', { shipping: { price: 4.5 } })
  const first = await send({ coupon: 'once', total: 16.5 }); is(first.status, 201)
  await changed({ coupon: 'once', total: 16.5 }, (q) => is(q.coupon, null)) // used up
  same((await s.call('GET', '/coupons')).body.coupons.map((c) => [c.used, c.state]), [[1, 'used-up']])
  await s.call('PATCH', `/orders/${first.body.number}`, { state: 'cancelled' }); is((await s.call('GET', '/coupons')).body.coupons[0].state, 'runs')
  is((await s.call('GET', '/orders')).body.orders.length, 1); is(await s.left(1), 2)
  await s.call('PATCH', '/settings', { orders: { open: false } }); bad(await send(), 409, 'closed'); is((await s.ask('/check', { lines: [CHERRY] })).status, 200)
})

test('cancel, take up again, the history', async (t) => {
  const s = await selling(t)
  await s.count(1, 3); await s.call('POST', '/stock', { part: 'pearl:white', count: 40 })
  const { number } = (await s.order([{ ...CHERRY, qty: 2 }, BRACELET])).body, set = (b) => s.call('PATCH', `/orders/${number}`, b), pearls = async () => (await s.call('GET', '/stock')).body.parts[0].stock
  is(await s.left(1), 1); is(await pearls(), 24)
  is((await set({ state: 'making' })).body.state, 'making'); is(await s.left(1), 1)
  is((await set({ state: 'cancelled' })).body.held, false); is(await s.left(1), 3); is(await pearls(), 40)
  await set({ state: 'cancelled' }); is(await s.left(1), 3)
  is((await set({ state: 'new' })).body.held, true); is(await s.left(1), 1); is(await pearls(), 24)
  await set({ state: 'cancelled' }); await s.count(1, 1)
  bad(await set({ state: 'new' }), 409, 'no_stock'); is((await s.call('GET', `/orders/${number}`)).body.state, 'cancelled'); is(await pearls(), 40)
  // Not counted any more in between: nothing is made up
  await s.count(1, 5); await set({ state: 'making' }); is(await s.left(1), 3); await s.count(1, null); await set({ state: 'cancelled' }); is(await s.left(1), null)
  const o = (await set({ paid: true, ownNote: 'Called her', note: 'Changed' })).body
  same([o.paid, o.ownNote, o.note], [true, 'Called her', 'Changed'])
  same(o.history.map((h) => h.what), ['Order came in', 'Making', 'Cancelled', 'Taken up again: New', 'Cancelled', 'Taken up again: Making', 'Cancelled', 'Paid'])
  for (const [field, b] of [['state', { state: 'lost' }], ['paid', { paid: 1 }], ['ownNote', { ownNote: 'x'.repeat(501) }]]) bad(await set(b), 400, 'invalid', field)
  bad(await s.call('GET', '/orders/CE-0000'), 404, 'not_found')
  const log = (await s.call('GET', '/stock/history?part=pearl:white')).body.entries
  same(log.map((e) => [e.change, e.after, e.why, e.order]).slice(-3), [[16, 40, 'cancelled', number], [-16, 24, 'order', number], [40, 40, '', null]])
})

test('a sale made elsewhere', async (t) => {
  clock(t, '2027-03-10T10:00:00Z')
  const s = await selling(t), write = (b) => s.call('POST', '/orders', b)
  await s.count(1, 3)
  const r = await write({ lines: [{ productId: 1, qty: 2, price: 20 }, { productId: 7, design: BRACELET.design, qty: 1 }, { text: 'سوار قديم', qty: 1, price: 12.5 }], day: '2027-03-01', name: 'At the market', ownNote: 'Cash', key: 'a-sale-with-its-own-key' })
  is(r.status, 201); same([r.body.source, r.body.state, r.body.paid, r.body.day, r.body.goods, r.body.shipping, r.body.total, r.body.ownNote], ['owner', 'done', true, '2027-03-01', 91, null, 91, 'Cash'])
  same(r.body.lines.map((l) => [l.name, l.was, l.price]), [['Cherry bag charm', 24, 20], ['Name bracelet', 38.5, 38.5], ['سوار قديم', 12.5, 12.5]]); is(await s.left(1), 1)
  const again = await write({ lines: [{ productId: 1, qty: 1 }], key: 'a-sale-with-its-own-key' }); is(again.status, 200); is(again.body.number, r.body.number); is(await s.left(1), 1)
  for (const [field, b] of [['lines', { lines: [] }], ['lines.0.qty', { lines: [{ productId: 1, qty: 0 }] }], ['lines.0.productId', { lines: [{ productId: 99, qty: 1 }] }], ['lines.0.price', { lines: [{ text: 'Old', qty: 1 }] }], ['lines.1.text', { lines: [{ productId: 2, qty: 1 }, { qty: 1 }] }], ['lines.0.design', { lines: [{ design: 'nix', qty: 1 }] }], ['lines.0.design', { lines: [{ productId: 7, design: named('necklace', 'A'), qty: 1 }] }],
    ['day', { lines: [{ productId: 2, qty: 1 }], day: '2027-03-11' }], ['state', { lines: [{ productId: 2, qty: 1 }], state: 'x' }]]) bad(await write(b), 400, 'invalid', field)
  bad(await write({ lines: [{ productId: 1, qty: 2 }] }), 409, 'no_stock')
  is((await s.call('GET', '/orders')).body.orders.length, 1)
})

test('the list: newest first, by state, found by number, name, phone, piece and the name on it', async (t) => {
  const at = clock(t, '2027-03-10T10:00:00Z')
  const s = await selling(t), numbers = []
  for (let n = 0; n < 53; n++) numbers.push((await s.call('POST', '/orders', { lines: [{ text: `Piece ${n}`, qty: 1, price: 1 }], day: '2027-03-01' })).body.number)
  at('2027-03-10T11:00:00Z')
  const { number } = (await s.order([BRACELET, { ...CHERRY, qty: 2 }], { name: 'سِوسن Example', phone: '+963 900 123-456' })).body, list = async (q = '') => (await s.call('GET', `/orders${q}`)).body
  const one = await list(); is(one.orders.length, 50); is(one.more, true); same(one.counts, { new: 1, making: 0, sent: 0 })
  same(Object.keys(one.orders[0]), ['number', 'source', 'state', 'paid', 'at', 'day', 'name', 'pieces', 'total', 'custom', 'short', 'lines']); same([one.orders[0].number, one.orders[0].pieces, one.orders[0].custom], [number, 3, true])
  const two = await list(`?before=${one.orders.at(-1).number}`); same(two.orders.map((o) => o.number), numbers.slice(0, 4).reverse()); is(two.more, false)
  same((await list('?state=new')).orders.map((o) => o.number), [number]); bad(await s.call('GET', '/orders?state=x'), 400, 'invalid', 'state')
  for (const q of [number, number.toLowerCase().replace('-', ' '), number.slice(3), 'سوسن', 'example', '900123', '+963 900 123', '٩٠٠ ١٢٣', 'cherry bag', 'layla']) same((await list(`?find=${encodeURIComponent(q)}`)).orders.map((o) => o.number), [number], q)
  is((await list('?find=nobody')).orders.length, 0); is((await list('?find=piece')).orders.length, 50); bad(await s.call('GET', '/orders?before=CE-0000'), 404, 'not_found')
})

test('what a shopper may send, in words she understands', async (t) => {
  const s = await selling(t), send = (b, more) => s.ask('/orders', shopper({ lines: [CHERRY], total: 28.5, ...b }), more)
  const r = await send({ name: ' ', phone: 'call me', address: '', note: 'x'.repeat(501) }); bad(r, 400, 'invalid', 'name'); same(Object.keys(r.body.error.fields).sort(), ['address', 'name', 'note', 'phone'])
  for (const phone of ['12345', '1234567890123456', '0900<script>', '']) bad(await send({ phone }), 400, 'invalid', 'phone')
  for (const phone of ['0900 123 456', '+963 (900) 123-456', '۰۹۰۰۱۲۳۴۵۶']) is((await send({ phone, key: `phone-number-${Math.random()}`.replace('.', '-') }, { from: '192.0.2.50' })).status, 201, phone)
  for (const lines of [[], 'x', [5], [{ qty: 1 }], [{ slug: 5, qty: 1 }], [{ design: 'nix', qty: 1 }], [{ ...CHERRY, qty: 21 }], [{ ...CHERRY, qty: 0 }], [{ ...CHERRY, qty: 1.5 }], Array(31).fill(CHERRY), [{ design: `bracelet.gold.${'p0'.repeat(200)}`, qty: 1 }]]) { bad(await send({ lines }), 400, 'invalid'); bad(await s.ask('/check', { lines }), 400, 'invalid') }
  for (const b of [{ key: 'short' }, { key: undefined }, { total: '28.5' }, { total: undefined }, { coupon: 'x'.repeat(61) }, { website: 'https://spam.test' }]) bad(await send(b), 400, 'invalid')
  bad(await send({ note: 'x'.repeat(40000) }), 413, 'too_large')
  bad(await send({}, { headers: { origin: 'https://evil.test' } }), 403, 'wrong_origin'); bad(await send({}, { headers: { 'content-type': 'text/plain' } }), 415, 'wrong_type')
  is((await s.raw('GET', '/api/shop/orders')).status, 404); is((await s.raw('GET', '/api/shop/check')).status, 404)
  bad(await s.call('GET', '/orders', undefined, { headers: { cookie: '' } }), 401, 'signed_out')
  is((await s.call('GET', '/orders')).body.orders.length, 3)
})

test('a flood: five open orders of one address hold stock, thirty a day are taken', async (t) => {
  const at = clock(t, '2027-03-10T10:00:00Z')
  const s = await selling(t), from = '192.0.2.77', send = () => s.ask('/orders', shopper({ lines: [CHERRY], total: 28.5 }), { from })
  await s.count(1, 100)
  const made = []
  for (let n = 0; n < 8; n++) { const r = await send(); is(r.status, 201); made.push(r.body.number) }
  is(await s.left(1), 95)
  const o = (await s.call('GET', `/orders/${made[5]}`)).body; is(o.held, false); assert.match(o.history[1].what, /still on the shelf/)
  // Without stock cancelling gives nothing back; starting on it takes it
  await s.call('PATCH', `/orders/${made[6]}`, { state: 'cancelled' }); is(await s.left(1), 95)
  is((await s.call('PATCH', `/orders/${made[5]}`, { state: 'making' })).body.held, true); is(await s.left(1), 94)
  // One of hers is done: the next one holds again. Somebody else is not touched by any of it.
  for (const n of [0, 1]) await s.call('PATCH', `/orders/${made[n]}`, { state: 'done' })
  is((await s.call('GET', `/orders/${(await send()).body.number}`)).body.held, true)
  is((await s.call('GET', `/orders/${(await s.order([CHERRY], { from: '192.0.2.78' })).body.number}`)).body.held, true)
  for (let n = 9; n < 30; n++) is((await send()).status, 201, String(n))
  at('2027-03-10T10:20:00Z')
  const no = await send(); bad(no, 429, 'too_many'); assert.ok(no.headers['retry-after'])
  at('2027-03-10T21:00:01Z'); is((await send()).status, 201) // a new day
  // From everywhere together
  const db = new DatabaseSync(join(s.dir, 'ceila.db'))
  db.exec("WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 499) INSERT INTO orders (number, source, state, at, day, goods, total) SELECT 'X' || i, 'store', 'new', '2027-03-11', '2027-03-11', 0, 0 FROM n"); db.close()
  bad(await s.ask('/orders', shopper({ lines: [CHERRY], total: 28.5 }), { from: '192.0.2.200' }), 429, 'too_many')
})

test('limits on tries, and no way to find a coupon by trying', async (t) => {
  const at = clock(t, '2027-03-10T10:00:00Z')
  const s = await selling(t), code = async (coupon, from) => (await s.ask('/check', { lines: [CHERRY], coupon }, { from })).body
  await s.call('POST', '/coupons', { code: 'RIGHT', kind: 'percent', value: 10 }); await s.call('POST', '/coupons', { code: 'LATER', kind: 'percent', value: 10, from: '2027-04-01' }); await s.call('POST', '/coupons', { code: 'OVER', kind: 'percent', value: 10, until: '2027-03-01' }); await s.call('POST', '/coupons', { code: 'OFF', kind: 'percent', value: 10, on: false })
  is(new Set(await Promise.all(['LATER', 'OVER', 'OFF', 'NEVER'].map(async (c) => (await code(c, '192.0.2.5')).couponError))).size, 1)
  for (let n = 0; n < 40; n++) assert.match((await code('MISTYPED')).couponError, /does not work/) // the same mistake is no new guess
  for (let n = 0; n < 19; n++) assert.match((await code(`GUESS${n}`)).couponError, /does not work/)
  is((await code('RIGHT')).coupon.off, 2.4)
  await code('ONEMORE')
  const no = await code('RIGHT'); is(no.coupon, null); assert.match(no.couponError, /Too many codes/); is(no.total, 28.5) // the bag itself still works
  bad(await s.ask('/orders', shopper({ lines: [CHERRY], coupon: 'RIGHT', total: 26.1 })), 409, 'changed')
  is((await code('RIGHT', '192.0.2.6')).coupon.off, 2.4)
  at('2027-03-10T11:00:01Z'); is((await code('RIGHT')).coupon.off, 2.4)
  // Tries to order, also wrong ones; a home with IPv6 is one address
  for (let n = 0; n < 30; n++) bad(await s.ask('/orders', {}, { from: `2001:db8:1:2::${n}` }), 400, 'invalid')
  const full = await s.ask('/orders', shopper({ lines: [CHERRY], total: 28.5 }), { from: '2001:db8:1:2::ffff' }); bad(full, 429, 'too_many'); is(full.headers['retry-after'], '900')
  is((await s.order([CHERRY], { from: '2001:db8:1:3::1' })).status, 201)
  for (let n = 0; n < 600; n++) await s.ask('/check', {}, { from: '192.0.2.99' })
  bad(await s.ask('/check', { lines: [CHERRY] }, { from: '192.0.2.99' }), 429, 'too_many')
  // Without Cloudflare in front, what a visitor says about her address is not believed
  await s.close(); const plain = await open(t, { dir: s.dir })
  for (let n = 0; n < 30; n++) await plain.ask('/orders', {}, { from: `192.0.2.${n}` })
  bad(await plain.ask('/orders', {}, { from: '192.0.2.250' }), 429, 'too_many')
})

test('customers’ details: nowhere but in the admin, gone when asked and after two years', async (t) => {
  const at = clock(t, '2027-03-10T10:00:00Z')
  const seen = [], write = process.stdout.write
  const s = await selling(t, { log: true }), secret = { name: 'Zenobia Secretname', phone: '0900 777 888', address: '99 Hidden Street', note: 'Quietly please' }, WORDS = /Zenobia|777 ?888|Hidden Street|Quietly/
  process.stdout.write = (x, ...r) => { seen.push(String(x)); return write.call(process.stdout, x, ...r) }
  t.after(() => { process.stdout.write = write })
  const a = (await s.order([CHERRY], secret)).body, b = (await s.order([CHERRY], secret)).body
  await s.call('PATCH', `/orders/${a.number}`, { ownNote: 'Zenobia rang' })
  // Every answer to the public, also failures, and with a database that breaks in the middle
  for (const r of [await s.ask('/orders', shopper({ ...secret, lines: [CHERRY], total: 1 })), await s.ask('/orders', shopper({ ...secret, phone: 'x', lines: [CHERRY], total: 1 }))]) assert.ok(!WORDS.test(r.text), r.text)
  const db = new DatabaseSync(join(s.dir, 'ceila.db')); db.exec("CREATE TRIGGER broken BEFORE INSERT ON order_lines BEGIN SELECT RAISE(ABORT, 'broken on purpose'); END")
  const broke = await s.ask('/orders', shopper({ ...secret, lines: [CHERRY], total: 28.5 })); bad(broke, 500, 'broken'); assert.ok(!WORDS.test(broke.text)); db.exec('DROP TRIGGER broken'); db.close()
  is((await s.call('GET', '/orders')).body.orders.length, 2) // and nothing of it stays
  for (const u of ['/', '/shop/', '/catalogue/x.js', '/product/cherry-bag-charm/']) assert.ok(!WORDS.test(await s.page(u)) && !(await s.page(u)).includes(a.number), u)
  await new Promise((done) => setTimeout(done, 50))
  assert.ok(seen.join('').includes('broken on purpose'), 'the log was not watched'); assert.ok(!WORDS.test(seen.join('')))

  const before = (await s.call('GET', `/orders/${a.number}`)).body
  is((await s.call('DELETE', `/orders/${a.number}/details`)).status, 204)
  const o = (await s.call('GET', `/orders/${a.number}`)).body
  same([o.name, o.phone, o.address, o.note, o.ownNote, o.total, o.lines], ['', '', '', '', '', before.total, before.lines]); is(o.history.at(-1).what, 'Customer’s details removed')
  at('2029-03-10T10:00:00Z'); await s.close()
  const two = await open(t, { dir: s.dir }); is((await two.call('GET', `/orders/${b.number}`)).body.name, secret.name)
  at('2029-03-11T10:00:00Z'); await two.close()
  const three = await open(t, { dir: s.dir }), left = (await three.call('GET', `/orders/${b.number}`)).body
  same([left.name, left.phone, left.address, left.note, left.total, left.lines.length], ['', '', '', '', 28.5, 1])
  await three.close()
  // Wiped, not only unlinked: the words are not in the file any more
  for (const f of readdirSync(s.dir).filter((f) => f.startsWith('ceila.db') && statSync(join(s.dir, f)).size)) { const { readFileSync } = await import('node:fs'); assert.ok(!WORDS.test(readFileSync(join(s.dir, f), 'latin1')), f) }
})
