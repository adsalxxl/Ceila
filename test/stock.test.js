import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bad, clock, is, open, same, shopper } from './help.js'

test('stock: what came, went, was counted, and where it lies', async (t) => {
  const s = await open(t), put = (b) => s.call('POST', '/stock', b)
  const all = (await s.call('GET', '/stock')).body
  is(all.products.length, 13); is(all.parts.length, 22 + 52); assert.ok([...all.products, ...all.parts].every((x) => x.stock === null))
  same(all.parts[0], { id: 'pearl:white', name: 'Pearl bead', colour: 'white', colourName: 'White', letter: null, kind: 'bead', picture: '/studio/sprites/pearl-white.webp', stock: null, low: 5, keptIn: '' })
  for (const p of all.parts) is((await s.raw('GET', p.picture)).status, 200, p.picture)
  is((await put({ productId: 1, change: 5, why: 'came' })).body.stock, 5) // counting begins
  same((({ stock, out, low, keptIn }) => ({ stock, out, low, keptIn }))((await put({ productId: 1, change: -5, why: 'sold', low: 4, keptIn: 'Drawer 1' })).body), { stock: 0, out: true, low: 4, keptIn: 'Drawer 1' })
  bad(await put({ productId: 1, change: -1 }), 400, 'invalid', 'change'); bad(await put({ part: 'pearl:white', change: -1 }), 400, 'invalid', 'change')
  is((await put({ productId: 1, count: 12, why: 'counted' })).body.stock, 12); is((await put({ productId: 1, count: 12, why: 'counted' })).body.stock, 12)
  is((await put({ productId: 1, count: null })).body.stock, null)
  is((await put({ part: 'letter:blush:Q', change: 3, why: 'From my sister' })).body.stock, 3); same((({ low, keptIn }) => [low, keptIn])((await put({ part: 'letter:blush:Q', low: 9, keptIn: 'علبة' })).body), [9, 'علبة'])
  const { entries, more } = (await s.call('GET', '/stock/history?productId=1')).body; is(more, false)
  same(entries.map((e) => [e.change, e.after, e.why]), [[null, null, ''], [0, 12, 'counted'], [12, 12, 'counted'], [-5, 0, 'sold'], [5, 5, 'came']]); is(entries[0].name, 'Cherry bag charm')
  same((await s.call('GET', '/stock/history?part=letter:blush:Q')).body.entries.map((e) => [e.why, e.letter, e.colourName]), [['From my sister', 'Q', 'Blush']])
  for (let n = 0; n < 60; n++) await put({ productId: 2, change: 1 })
  const one = (await s.call('GET', '/stock/history')).body, two = (await s.call('GET', `/stock/history?before=${one.entries.at(-1).id}`)).body
  is(one.entries.length, 50); is(one.more, true); is(two.entries.length, 66 - 50); is(two.more, false)
  for (const b of [{}, { productId: 1, part: 'pearl:white', count: 1 }, { productId: '1', count: 1 }, { productId: 1, count: 1, change: 1 }]) bad(await put(b), 400, 'invalid')
  for (const [field, b] of [['count', { count: -1 }], ['count', { count: 1.5 }], ['change', { change: 0 }], ['change', { change: '5' }], ['low', { low: -1 }], ['keptIn', { keptIn: 'x'.repeat(61) }], ['why', { count: 1, why: 'x'.repeat(61) }]]) bad(await put({ productId: 1, ...b }), 400, 'invalid', field)
  bad(await put({ productId: 99, count: 1 }), 404, 'not_found'); bad(await put({ part: 'pearl:green', count: 1 }), 404, 'not_found'); bad(await s.call('GET', '/stock/history?productId=x'), 400, 'invalid', 'productId')
})

test('the switch "Sold out" wins, nothing left is sold out by itself, few left is told, the rest is not', async (t) => {
  const s = await open(t), cat = async () => { const { text } = await s.raw('GET', '/catalogue/x.js'); return { text, p: JSON.parse(text.slice(13)).products[0] } }
  const look = async () => { const { p } = await cat(); return [p.out, p.soldOut, p.left] }, count = (n) => s.call('POST', '/stock', { productId: 1, count: n, keptIn: 'Secret drawer' })
  same(await look(), [false, false, null])
  await count(4); same(await look(), [false, false, null]); await count(3); same(await look(), [false, false, 3]); await count(0); same(await look(), [true, true, null])
  await count(50); await s.call('PATCH', '/products/1', { soldOut: true }); same(await look(), [true, true, null]); is((await s.call('GET', '/products/1')).body.stock, 50)
  assert.ok(!/Secret drawer|keptIn|"stock"|"low"/.test((await cat()).text))
})

test('Numbers: per day in the shop’s time zone, compared with the days before', async (t) => {
  const at = clock(t, '2027-03-02T20:30:00Z') // the 2nd, half an hour before midnight in Damascus
  const s = await open(t, { trustCf: true })
  await s.call('PATCH', '/settings', { orders: { open: true } }); await s.call('POST', '/coupons', { code: 'FIVE', kind: 'amount', value: 5 })
  const design = 'bracelet.gold.p0p0L0A0c0p0', order = async (o) => { const r = await s.ask('/orders', shopper(o)); is(r.status, 201, r.text); return r.body.number }
  await order({ lines: [{ slug: 'cherry-bag-charm', qty: 1 }], total: 24 })
  at('2027-03-02T21:30:00Z') // now it is the 3rd
  await order({ lines: [{ slug: 'cherry-bag-charm', qty: 2 }, { design, qty: 2 }], coupon: 'FIVE', total: 99 }) // 48 + 2 × 28 - 5
  await s.call('PATCH', `/orders/${await order({ lines: [{ slug: 'heart-necklace', qty: 5 }], total: 180 })}`, { state: 'cancelled' })
  const see = (page, more = {}, headers) => s.ask('/seen', { page, ...more }, { headers })
  for (const r of [await see('/', { first: true }), await see('/product/cherry-bag-charm/'), await see('/product/cherry-bag-charm/', { first: true }), await see('/nowhere/'), await see('/product/not-there/'), await see(5), await see('/admin/')]) { is(r.status, 204); is(r.text, '') }
  await see('/', { first: true }, { 'user-agent': 'Googlebot/2.1' }); await see('/', { first: true }, { 'user-agent': '' }); await see('/', { first: true }, { cookie: s.cookie }) // robots, and the owner
  at('2027-03-09T09:00:00Z')
  await s.call('POST', '/orders', { lines: [{ text: 'Old brooch', qty: 3, price: 10 }] }); await s.call('POST', '/stock', { productId: 2, count: 0 }); await s.call('POST', '/stock', { productId: 3, count: 1 }); await s.call('POST', '/stock', { part: 'pearl:white', count: 5 })
  const n = (await s.call('GET', '/numbers?days=7')).body
  same([n.from, n.until, n.sales.now, n.sales.before, n.orders, n.average], ['2027-03-03', '2027-03-09', 129, 24, { now: 2, before: 1 }, 64.5])
  is(n.sales.byDay.length, 7); same(n.sales.byDay[0], { day: '2027-03-03', orders: 1, sum: 99 }); same(n.sales.byDay[1], { day: '2027-03-04', orders: 0, sum: 0 }); same(n.sales.byDay[6], { day: '2027-03-09', orders: 1, sum: 30 })
  same([n.visits.now, n.visits.before, n.visits.byDay[0]], [2, 0, { day: '2027-03-03', visits: 2 }])
  same(n.best.map((b) => [b.productId, b.name, b.qty, b.sum]), [[null, 'Old brooch', 3, 30], [null, 'Bracelet', 2, 56], [1, 'Cherry bag charm', 2, 48]])
  same([n.custom.orders, n.custom.sum, n.custom.names], [1, 56, 2]); same(n.custom.pieces.map((p) => [p.id, p.count]), [['pearl:white', 6], ['cherry:cherry', 2]])
  same(n.looked.map((l) => [l.productId, l.views, l.sold]), [[1, 2, 2]]); same(n.coupons, [{ code: 'FIVE', used: 1, off: 5 }]); same(n.stock, { out: 1, low: 2 }); is(n.waiting, 2)
  is((await s.call('GET', '/numbers')).body.days, 30); is((await s.call('GET', '/numbers?days=365')).body.sales.byDay.length, 365); bad(await s.call('GET', '/numbers?days=8'), 400, 'invalid', 'days')
  bad(await s.call('GET', '/numbers', undefined, { headers: { cookie: '' } }), 401, 'signed_out')
})
