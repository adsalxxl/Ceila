// Local pickup: off until the owner offers it, free unless she says otherwise; her address is asked for either way.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { is, open, same, shopper } from './help.js'

const LINES = [{ slug: 'cherry-bag-charm', qty: 1 }] // 24
const start = async (t, pickup) => { const s = await open(t); await s.call('PATCH', '/settings', { orders: { open: true, says: '' }, shipping: { price: 4.5, note: 'Two to four days' }, contact: { address: '1 Example Street' }, ...(pickup ? { pickup } : {}) }); return s }
const fetched = (more = {}) => shopper({ lines: LINES, total: 24, pickup: true, ...more })

test('settings: off, free, from two to five; hours in their order', async (t) => {
  const s = await open(t); same((await s.call('GET', '/settings')).body.pickup, { on: false, price: 0, from: '14:00', until: '17:00', where: '' })
  const nowhere = await s.call('PATCH', '/settings', { pickup: { on: true } }); is(nowhere.status, 400); assert.ok(nowhere.body.error.fields['pickup.where'])
  same((await s.call('PATCH', '/settings', { pickup: { on: true, where: '2 Side Street' } })).body.pickup, { on: true, price: 0, from: '14:00', until: '17:00', where: '2 Side Street' })
  const wrong = await s.call('PATCH', '/settings', { pickup: { from: '18:00' } }); is(wrong.status, 400); assert.ok(wrong.body.error.fields['pickup.until'])
  is((await s.call('PATCH', '/settings', { pickup: { from: '25:00' } })).status, 400)
  same((await s.call('PATCH', '/settings', { pickup: { price: 2, from: '10:00', until: '12:30' } })).body.pickup, { on: true, price: 2, from: '10:00', until: '12:30', where: '2 Side Street' })
})

test('the bag and the order: pickup costs its own price, and the address is needed too', async (t) => {
  const s = await start(t, { on: true, where: '2 Side Street\nBack door' })
  const ship = (await s.ask('/check', { lines: LINES })).body, own = (await s.ask('/check', { lines: LINES, pickup: true })).body
  same([ship.shipping, ship.total, ship.pickup, own.shipping, own.total, own.pickup], [4.5, 28.5, false, 0, 24, true])
  const r = await s.ask('/orders', fetched()); is(r.status, 201, r.text)
  const o = (await s.call('GET', `/orders/${r.body.number}`)).body
  same([o.pickup, o.address, o.shipping, o.total], [{ from: '14:00', until: '17:00' }, shopper().address, 0, 24])
  // The hours of this order stay as she read them, whatever the owner changes later
  await s.call('PATCH', '/settings', { pickup: { from: '09:00', until: '10:00' } })
  const page = async () => (await s.raw('GET', new URL(r.body.link).pathname)).text
  const seen = await page(); for (const has of ['Local pickup, between 2:00 pm and 5:00 pm.', 'Ready', '2 Side Street\nBack door']) assert.ok(seen.includes(has), has)
  assert.ok(!/>Sent</.test(seen) && !/<\/i>Sent/.test(seen))
  await s.call('PATCH', `/orders/${r.body.number}`, { state: 'sent' }); assert.ok((await page()).includes('It is ready for you.'))
  assert.ok((await s.call('GET', `/orders/${r.body.number}`)).body.history.some((x) => x.what === 'Ready for pickup'))
  for (const way of [{}, { pickup: false, total: 28.5 }]) assert.ok((await s.ask('/orders', fetched({ address: '', ...way }))).body.error.fields.address)
})

test('switched off in the meantime: nothing is ordered, the new sum comes back', async (t) => {
  const s = await start(t), r = await s.ask('/orders', fetched())
  same([r.status, r.body.error.code, r.body.error.quote.pickup, r.body.error.quote.total], [409, 'changed', false, 28.5])
  is((await s.call('GET', '/orders')).body.orders.length, 0)
})
