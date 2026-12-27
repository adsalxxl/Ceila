import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { addressOf, tries } from '../server/auth.js'
import { LOGIN, bad, is, open, same } from './help.js'

test('sign-in, session, password', async (t) => {
  const s = await open(t, { secure: true })
  const got = await s.signIn()
  const [session, device] = got.headers['set-cookie']
  for (const part of ['HttpOnly', 'SameSite=Strict', 'Secure', 'Path=/']) for (const c of [session, device]) assert.ok(c.split('; ').includes(part), part)
  assert.match(session, /^__Host-ceila_session=.*Max-Age=2592000;/); assert.match(device, /^__Host-ceila_device=.*Max-Age=31536000;/)
  is((await s.call('GET', '/session', undefined, { headers: { cookie: s.cookie.replaceAll('__Host-', '') } })).body.signedIn, false)
  same((await s.call('GET', '/session')).body, { signedIn: true, user: 'owner' })
  const mine = s.cookie
  s.cookie = ''
  same((await s.call('GET', '/session')).body, { signedIn: false, user: null })
  bad(await s.call('GET', '/products'), 401, 'signed_out')
  bad(await s.call('POST', '/tags', { name: 'x' }), 401, 'signed_out')
  bad(await s.call('GET', '/nothing'), 404, 'not_found')
  bad(await s.signIn({ ...LOGIN, password: 'wrong-password' }), 401, 'wrong_login')
  bad(await s.signIn({ ...LOGIN, username: 'someone' }), 401, 'wrong_login')
  bad(await s.signIn({ username: 'owner' }), 400, 'invalid')
  await s.signIn(); const other = s.cookie
  s.cookie = mine
  bad(await s.call('PUT', '/password', { current: 'not this one', next: 'another-good-1' }), 400, 'invalid', 'current')
  bad(await s.call('PUT', '/password', { current: LOGIN.password, next: 'short' }), 400, 'invalid', 'next')
  is((await s.call('PUT', '/password', { current: LOGIN.password, next: 'another-good-1' })).status, 204)
  is((await s.call('GET', '/products')).status, 200)
  s.cookie = other
  is((await s.call('GET', '/products')).status, 401)
  bad(await s.signIn(), 401, 'wrong_login')
  is((await s.signIn({ ...LOGIN, password: 'another-good-1' })).status, 200)
  is((await s.call('DELETE', '/session')).status, 204)
  is((await s.call('GET', '/products')).status, 401)
})

const from = (ip, cookie) => ({ headers: { 'cf-connecting-ip': ip, ...(cookie === undefined ? {} : { cookie }) } })
const wrong = { ...LOGIN, password: 'wrong' }

test('limits on tries: per address, many at once are counted', async (t) => {
  const s = await open(t, { trustCf: true })
  s.cookie = '' // a device nobody has seen before
  const many = await Promise.all(Array.from({ length: 12 }, () => s.signIn(wrong, from('192.0.2.1'))))
  is(many.filter((r) => r.status === 401).length, 8)
  const stop = many.find((r) => r.status === 429)
  bad(stop, 429, 'too_many'); assert.ok(+stop.headers['retry-after'] > 0)
  bad(await s.signIn(LOGIN, from('192.0.2.1')), 429, 'too_many')
  is((await s.signIn(LOGIN, from('192.0.2.2'))).status, 200)
  s.cookie = ''
  for (let n = 0; n < 8; n++) await s.signIn(wrong, from(`2001:db8:1:1::${n + 1}`))
  bad(await s.signIn(LOGIN, from('2001:db8:1:1::99')), 429, 'too_many')
})

test('IPv6 addresses are counted by their /64, however short they are written', () => {
  const of = (ip) => addressOf({ headers: { 'cf-connecting-ip': ip } }, true)
  for (const ip of ['2001:db8::1', '2001:db8::ffff:1', '2001:DB8:0:0:1:2:3:4', '2001:0db8:0000:0000::9', '2001:db8:0:0:5::', '2001:db8::1.2.3.4']) is(of(ip), '2001:db8:0:0', ip)
  is(of('2001:db8:0:1::1'), '2001:db8:0:1'); is(of('2001:db8:1::1'), '2001:db8:1:0'); is(of('2001::5:6:7:8:9'), '2001:0:0:5')
  for (const ip of ['192.0.2.1', '::1', '::ffff:192.0.2.1']) is(of(ip), ip)
})

test('limits on tries: 1000 together, which do not touch a device that has signed in before', () => {
  const { take, forgive } = tries(), stopped = { status: 429, code: 'too_many' }
  for (let n = 0; n < 1000; n++) take([`address ${n >> 3}`, '*'])
  assert.throws(() => take(['new address', '*']), stopped)
  for (let n = 0; n < 8; n++) take(['known device'])
  assert.throws(() => take(['known device']), stopped)
  forgive(['known device']); take(['known device'])
  assert.throws(() => take(['new address', '*']), stopped)
  forgive(['address 0', '*']); take(['new address', '*'])
})

test('a device that has signed in before: strangers cannot lock it out, and it opens nothing by itself', async (t) => {
  const s = await open(t, { trustCf: true }), home = '192.0.2.7'
  const [session, device] = s.cookie.split('; ')
  for (let n = 0; n < 8; n++) bad(await s.signIn(wrong, from(home, '')), 401, 'wrong_login')
  bad(await s.signIn(LOGIN, from(home, '')), 429, 'too_many')
  bad(await s.signIn(LOGIN, from(home, `ceila_device=${'A'.repeat(43)}`)), 429, 'too_many')
  // Signed out, at the same address: her own device still gets in, and by the cookie alone nobody does.
  bad(await s.call('GET', '/products', undefined, from(home, device)), 401, 'signed_out')
  bad(await s.call('GET', '/products', undefined, from(home, device.replace('ceila_device', 'ceila_session'))), 401, 'signed_out')
  bad(await s.call('PUT', '/password', { current: LOGIN.password, next: 'another-good-1' }, from(home, device)), 401, 'signed_out')
  // Signed in: the password can be changed, also when the browser has lost the second cookie.
  for (const cookie of [session, `${session}; ${device}`]) bad(await s.call('PUT', '/password', { current: 'not this one', next: 'another-good-1' }, from(home, cookie)), 400, 'invalid', 'current')
  // Only hashes are kept.
  const db = new DatabaseSync(join(s.dir, 'ceila.db')), kept = db.prepare('SELECT token FROM devices').all().map((r) => r.token)
  db.close()
  assert.ok(kept.includes(createHash('sha256').update(device.split('=')[1]).digest('hex')))
  // It has 8 tries of its own, wherever it is.
  for (let n = 0; n < 7; n++) bad(await s.signIn(wrong, from(`198.51.100.${n}`, device)), 401, 'wrong_login')
  bad(await s.signIn(LOGIN, from('198.51.100.99', device)), 429, 'too_many')
})

test('a new password forgets the other devices, not the one it was changed on', async (t) => {
  const s = await open(t, { trustCf: true }), home = '192.0.2.7', next = 'another-good-1', device = () => s.cookie.split('; ')[1]
  const other = device()
  s.cookie = ''; await s.signIn()
  is((await s.call('PUT', '/password', { current: LOGIN.password, next })).status, 204)
  for (let n = 0; n < 8; n++) await s.signIn(wrong, from(home, ''))
  bad(await s.signIn({ ...LOGIN, password: next }, from(home, other)), 429, 'too_many')
  const before = device()
  is((await s.signIn({ ...LOGIN, password: next }, from(home, before))).status, 200)
  assert.notEqual(device(), before) // a new one at every sign-in, and the old one is worth nothing
  bad(await s.signIn({ ...LOGIN, password: next }, from(home, before)), 429, 'too_many')
})
