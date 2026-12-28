// Who ordered: the email address and the phone number of a shopper, and the country the form starts with.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bad, clock, is, open, same, shopper } from './help.js'

const CHERRY = { slug: 'cherry-bag-charm', qty: 1 }
async function selling(t, more) {
  const s = await open(t, { trustCf: true, ...more })
  await s.call('PATCH', '/settings', { orders: { open: true, says: '' }, contact: { phone: '+44 20 7946 0000' } })
  s.order = (o, more) => s.ask('/orders', shopper({ lines: [CHERRY], total: 24, ...o }), more)
  s.get = async (r) => (await s.call('GET', `/orders/${r.body.number}`)).body
  return s
}

test('the email address: needed in the store, kept, found, and gone with the other details', async (t) => {
  const s = await selling(t)
  for (const email of ['', ' ', 'layla', 'layla@', '@example.com', 'layla@example', 'la yla@example.com', 'a@b.c', 'سارة@example.com', 'a..b@example.com', '<a@example.com>', 'a@example.com, b@example.com', 'a@example.com\nBcc: b@example.com', 7, null, `${'a'.repeat(65)}@example.com`]) bad(await s.order({ email }), 400, 'invalid', 'email')
  const none = await s.order({ email: undefined }); bad(none, 400, 'invalid', 'email'); assert.match(none.body.error.message, /reload the page/)
  const r = await s.order({ email: ' Layla.Example+shop@example.co.uk ' }); is(r.status, 201, r.text)
  is((await s.get(r)).email, 'Layla.Example+shop@example.co.uk')
  const find = async (q) => (await s.call('GET', `/orders?find=${encodeURIComponent(q)}`)).body.orders.length
  same([await find('layla.example+shop@example'), await find('CO.UK'), await find('nobody@example.com')], [1, 1, 0])
  await s.call('DELETE', `/orders/${r.body.number}/details`)
  same([(await s.get(r)).email, (await s.get(r)).link, await find('example.co.uk')], ['', null, 0])
})

test('a sale written down by the owner: the address may be left out, but not be wrong', async (t) => {
  const s = await selling(t), write = (o) => s.call('POST', '/orders', { lines: [{ productId: 1, qty: 1 }], ...o })
  is((await write({})).body.email, ''); is((await write({ email: '' })).body.email, ''); is((await write({ email: 'nour@example.com' })).body.email, 'nour@example.com')
  bad(await write({ email: 'nour' }), 400, 'invalid', 'email')
  is((await write({})).body.link, null)
  // Her number stays as she wrote it, unless it says its country
  same([(await write({ phone: '0900 111' })).body.phone, (await write({ phone: '0044 7700 900 123' })).body.phone], ['0900 111', '+447700900123'])
})

test('after two years the address goes with the rest', async (t) => {
  const to = clock(t, '2027-03-10T10:00:00Z'), s = await selling(t), r = await s.order({})
  await s.close(); to('2029-03-12T10:00:00Z')
  const later = await open(t, { dir: s.dir }), o = (await later.call('GET', `/orders/${r.body.number}`)).body
  same([o.name, o.email, o.phone, o.link], ['', '', '', null])
})

test('phone numbers: however they are written, kept with their country', async (t) => {
  const s = await selling(t)
  for (const [phone, country, want] of [
    ['0933 111 222', 'SY', '+963933111222'], ['933111222', 'SY', '+963933111222'], ['(0933) 111-222', 'SY', '+963933111222'], ['٠٩٣٣ ١١١ ٢٢٢', 'SY', '+963933111222'], ['۰۹۱۲ ۳۴۵ ۶۷۸۹', 'IR', '+989123456789'],
    ['+963 933 111 222', 'GB', '+963933111222'], ['00963 933 111 222', '', '+963933111222'], ['+٩٦٣ ٩٣٣ ١١١ ٢٢٢', undefined, '+963933111222'], ['+1 (416) 555-0100', undefined, '+14165550100'],
  ]) { const r = await s.order({ phone, country }); is(r.status, 201, `${phone} ${r.text}`); is((await s.get(r)).phone, want, phone) }
  const o = await s.get(await s.order({ phone: '0933111222', country: 'SY' })); is(o.phoneText, '+963 933 111 222')
  for (const [phone, country] of [['', 'SY'], ['call me', 'SY'], ['0933', 'SY'], ['0933 111 222', undefined], ['0933 111 222', 'XX'], ['0933 111 222', { a: 1 }], ['0933 111 222 333 444', 'SY'], ['+963 1', 'SY'], ['+0 123 456 789', 'SY']]) bad(await s.order({ phone, country }), 400, 'invalid', 'phone')
  const find = async (q) => (await s.call('GET', `/orders?find=${encodeURIComponent(q)}`)).body.orders.length
  is(await find('0933 111 222'), 8); is(await find('+963 933111222'), 8); is(await find('00963933'), 8)
})

test('the country to start with: from Cloudflare only when it is trusted, else from the shop’s own phone, else none', async (t) => {
  const s = await selling(t), where = async (country, shop = s) => { const r = await shop.ask('/country', {}, { headers: country ? { 'cf-ipcountry': country } : {} }); is(r.headers['cache-control'], 'no-store'); return r.body }
  same(await where('SY'), { country: 'SY' })
  for (const none of ['XX', 'T1', 'sy', 'ZZ', '']) same(await where(none), { country: 'GB' })
  await s.call('PATCH', '/settings', { contact: { phone: '', whatsapp: '+1 416 555 0100' } }); same(await where('XX'), { country: 'CA' })
  await s.call('PATCH', '/settings', { contact: { whatsapp: '' } }); same(await where(), { country: null })
  const alone = await selling(t, { trustCf: false }); same(await where('SY', alone), { country: 'GB' })
  // The pages themselves say nothing about it
  is((await s.raw('GET', '/shop/', { headers: { 'cf-ipcountry': 'SY' } })).headers.vary.includes('ipcountry'), false)
})
