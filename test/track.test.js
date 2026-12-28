// The page behind the link to an order: what it shows, to whom, and when it ends.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { encode, fromProduct, withName } from '../src/lib/design.js'
import { is, open, same, shopper } from './help.js'

const CHERRY = { slug: 'cherry-bag-charm', qty: 2 }, BRACELET = { slug: 'name-bracelet', design: encode(withName(fromProduct('name-bracelet', 'bracelet'), 'LAYLA').design), qty: 1 }
const SECRET = { name: 'Zenobia Secretname', email: 'zenobia@example.com', phone: '+963 933 777 888', address: '99 Hidden Street', note: 'Quietly please' }, WORDS = /zenobia|secretname|933 ?777|hidden street|quietly/i
async function ordered(t, more = {}) {
  const s = await open(t, { trustCf: true, ...more })
  await s.call('PATCH', '/settings', { orders: { open: true, says: '' }, shipping: { price: 4.5 }, contact: { whatsapp: '+44 7700 900000', email: 'hello@example.com' } })
  await s.call('PATCH', '/products/1', { name: '<b>سوار</b>' })
  s.r = await s.ask('/orders', shopper({ ...SECRET, lines: [CHERRY, BRACELET], total: 91 })); is(s.r.status, 201, s.r.text)
  s.path = new URL(s.r.body.link).pathname; s.token = s.path.slice(7)
  s.look = (path = s.path, headers = {}) => s.raw('GET', path, { headers: { cookie: '', ...headers } })
  s.to = (state) => s.call('PATCH', `/orders/${s.r.body.number}`, { state })
  return s
}

test('the link: long, by lot, to the address of the shop and never to the Host of a request', async (t) => {
  const s = await ordered(t), other = await s.ask('/orders', shopper({ lines: [CHERRY], total: 52.5 }), { headers: { 'x-forwarded-host': 'evil.test' } })
  assert.match(s.r.body.link, /^https:\/\/ceila\.saltimedia\.com\/order\/[\w-]{32}$/); assert.ok(other.body.link !== s.r.body.link && !other.body.link.includes('evil'))
  assert.ok(!s.r.body.link.includes(s.r.body.number.slice(3)))
  is((await s.call('GET', `/orders/${s.r.body.number}`)).body.link, s.r.body.link)
  const elsewhere = await ordered(t, { site: 'https://shop.example.com' }); assert.match(elsewhere.r.body.link, /^https:\/\/shop\.example\.com\/order\//)
})

test('the page: number, day, step, pieces, sums, ways to reach the shop; nothing about her; kept nowhere', async (t) => {
  const s = await ordered(t), r = await s.look(); is(r.status, 200)
  for (const has of [s.r.body.number, 'Received', 'Being made', 'aria-current="step"', '&lt;b&gt;سوار&lt;/b&gt;', 'With the name Layla', '2 of these', '$91', '$4.50', 'wa.me/447700900000', 'mailto:hello@example.com', '<svg class="flat"', '/photos/']) assert.ok(r.text.includes(has), has)
  assert.ok(!WORDS.test(r.text) && !r.text.includes('<b>سوار</b>') && !r.text.includes(s.token), 'something about her, or the key itself, is on the page')
  same([r.headers['cache-control'], r.headers['referrer-policy'], r.headers['x-robots-tag'], r.headers.etag], ['no-store', 'no-referrer', 'noindex, nofollow', undefined]); assert.match(r.text, /<meta name="robots" content="noindex">/)
  // Every script on it carries the word that only this answer has
  const nonce = /script-src 'nonce-([^']+)'/.exec(r.headers['content-security-policy'])[1]
  for (const tag of r.text.match(/<script[^>]*>/g)) assert.ok(tag.includes(`nonce="${nonce}"`), tag)
  assert.ok(!(await s.look()).text.includes(nonce))
  assert.match(r.text, /<li class="is-now" aria-current="step"><i><\/i>Received/)
  await s.to('making'); assert.match((await s.look(`${s.path}/`)).text, /<li class="is-past"><i><\/i>Received<\/li><li class="is-now" aria-current="step"><i><\/i>Being made/)
  await s.to('sent'); assert.match((await s.look()).text, /aria-current="step"><i><\/i>Sent/)
})

test('the link ends with the order, and works again when the order is taken up again', async (t) => {
  const s = await ordered(t), details = new RegExp(`${s.r.body.number}|\\$|سوار|Layla|track-line`)
  const following = async () => (await s.ask('/following', { tokens: [s.token] })).body.open, admin = async () => (await s.call('GET', `/orders/${s.r.body.number}`)).body.link
  same(await following(), [true])
  await s.to('done'); const done = await s.look(), main = (x) => x.text.split('<main')[1].split('</main>')[0]
  is(done.status, 200); assert.match(main(done), /This order is complete/); assert.match(main(done), /href="\/shop\/"/); assert.ok(!details.test(main(done))); same([await following(), await admin()], [[false], null])
  await s.to('sent'); assert.ok((await s.look()).text.includes(s.r.body.number)); assert.ok(await admin())
  await s.to('cancelled'); const off = await s.look(); assert.match(main(off), /was cancelled/); assert.match(main(off), /wa\.me/); assert.ok(!details.test(main(off)))
  await s.to('new'); assert.ok((await s.look()).text.includes(s.r.body.number)); same(await following(), [true])
  await s.call('DELETE', `/orders/${s.r.body.number}/details`); const gone = await s.look()
  is(gone.status, 404); assert.match(gone.text, /slipped off the strand/); same(await following(), [false])
})

test('a link that is not known: the lost page, and after many tries nothing for a while', async (t) => {
  const s = await ordered(t), wrong = `${s.token.slice(0, -1)}${s.token.endsWith('A') ? 'B' : 'A'}`, from = { 'cf-connecting-ip': '192.0.2.77' }
  for (const path of [`/order/${wrong}`, '/order/x', `/order/${s.r.body.number}`, `/order/${s.token}a`, '/order/%E0%A4%A', '/order/', `/order/${'a'.repeat(400)}`]) { const r = await s.look(path); assert.ok(r.status === 404 || r.status === 400, `${path} ${r.status}`) }
  const lost = await s.look(`/order/${wrong}`); is(lost.headers['cache-control'], 'no-store'); is(lost.headers['referrer-policy'], 'no-referrer')
  for (let n = 0; n < 60; n++) is((await s.look(`/order/${wrong}`, from)).status, 404)
  const full = await s.look(s.path, from); is(full.status, 429); assert.ok(+full.headers['retry-after'] > 0 && !full.text.includes(s.r.body.number))
  is((await s.ask('/following', { tokens: [s.token] }, { from: '192.0.2.77' })).status, 429)
  is((await s.look()).status, 200) // everybody else goes on
  for (const tokens of [undefined, 'x', Array(6).fill('x')]) is((await s.ask('/following', { tokens })).status, 400)
  same((await s.ask('/following', { tokens: [null, 5, {}] })).body.open, [false, false, false])
})

test('neither the log nor the numbers of the shop know about it', async (t) => {
  const seen = [], s = await ordered(t, { log: { stream: { write: (x) => seen.push(x) } } }), visits = async () => (await s.call('GET', '/numbers?days=7')).body.visits.now
  const before = await visits(); await s.look(); await s.ask('/seen', { page: s.path, first: true }); is(await visits(), before)
  // The worst case: the page breaks while it is written
  const { DatabaseSync } = await import('node:sqlite'), { join } = await import('node:path'), db = new DatabaseSync(join(s.dir, 'ceila.db'))
  db.exec("UPDATE order_lines SET design = 'broken' WHERE design IS NOT NULL; ALTER TABLE photos RENAME TO photos_away"); db.close()
  is((await s.look()).status, 500); assert.ok(seen.length > 0 && !seen.join('').includes(s.token) && !WORDS.test(seen.join('')), seen.join(''))
})
