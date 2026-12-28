// The bag in the browser (src/lib/store.js) against the real server: a small window around it, and fetch goes to the program.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { is, open, same } from './help.js'

test('the bag: old ones still work, prices follow the sale, an order takes its lines out', async (t) => {
  const s = await open(t), kept = new Map(), calls = []
  await s.call('PATCH', '/settings', { orders: { open: true }, shipping: { price: 4.5 } }); await s.call('PATCH', '/products/1', { sale: { kind: 'price', value: 18 } }); await s.call('PATCH', '/products/7', { sale: { kind: 'percent', value: 15 } }); await s.call('PATCH', '/products/12', { hidden: true })
  await s.page('/') // fills src/lib/catalogue.js, as /catalogue/<version>.js does in a browser
  const strand = 'bracelet.gold.p0p0L0A0c0p0', chain = 'necklace.gold.p0p0L0A0c0p0'
  let offline = false, lose = false
  Object.assign(globalThis, {
    localStorage: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) }, addEventListener() {},
    fetch: async (path, { body }) => { calls.push([path, JSON.parse(body)]); if (offline) throw new TypeError('offline'); const r = await s.ask(path.replace('/api/shop', ''), JSON.parse(body)); if (lose) { lose = false; throw new TypeError('cut off') } return { ok: r.status < 400, status: r.status, json: async () => r.body } },
  })
  // As round 1 has left it, with lines that no longer fit
  kept.set('ceila.bag', JSON.stringify([{ slug: 'cherry-bag-charm', qty: 2 }, { design: strand, qty: 1, pic: 'data:image/webp;base64,xx' }, { slug: 'cherry-mug', qty: 1 }, { slug: 'never-there', qty: 1 }, 5, { slug: 'cherry-bag-charm', design: chain, qty: 1 }, { slug: 'name-bracelet', design: strand, qty: 99 }]))
  const B = await import('../src/lib/store.js')
  let lines; B.onBag((l) => { lines = l })
  same(lines.map((l) => [l.slug, l.design, l.qty]), [['cherry-bag-charm', undefined, 2], [undefined, strand, 1], [undefined, chain, 1], ['name-bracelet', strand, 20]]); is(new Set(lines.map(B.keyOf)).size, 4)
  same(lines.map((l) => [B.wasOfLine(l), B.priceOfLine(l)]), [[24, 18], [28, 28], [36, 36], [28, 23.8]])
  B.setQty(B.keyOf(lines[3]), 1); B.setQty(B.keyOf(lines[2]), 0); B.addLine({ slug: 'name-bracelet', design: strand, qty: 2 })
  is(lines[2].qty, 3); is(B.bagTotal(), 135.4)
  // The browser and the server come to the same sum
  const q = await B.checkBag(); is(q.goods, B.bagTotal()); is(q.total, 139.9)
  assert.ok(!('pic' in calls[0][1].lines[1])); assert.ok(!JSON.stringify(calls[0]).includes('price'))

  const who = { name: 'Layla Example', email: 'layla@example.com', phone: '0900 000 101', country: 'SY', address: '2 Example Street', total: 139.9 }
  await s.call('PATCH', '/products/1', { sale: null })
  await assert.rejects(B.sendOrder(who), (e) => e.code === 'changed' && e.status === 409 && e.quote.total === 151.9)
  await assert.rejects(B.sendOrder({ ...who, phone: 'x', total: 151.9 }), (e) => !!e.fields.phone)
  offline = true; await assert.rejects(B.sendOrder({ ...who, total: 151.9 }), (e) => e.code === 'offline' && e.status === 0); offline = false
  // The answer is lost on the way; the second try gives the same order
  lose = true; await assert.rejects(B.sendOrder({ ...who, total: 151.9 })); is(lines.length, 3)
  const { number } = await B.sendOrder({ ...who, total: 151.9 }); is(lines.length, 0)
  assert.ok(![...kept.values()].join('').includes('Layla'))
  const { orders } = (await s.call('GET', '/orders')).body; same(orders.map((o) => o.number), [number])
  B.addLine({ slug: 'cherry-bag-charm' }); assert.notEqual((await B.sendOrder({ ...who, total: 28.5 })).number, number)
})
