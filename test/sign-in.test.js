import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LOGIN, bad, is, open, same } from './help.js'

test('sign-in, session, password', async (t) => {
  const s = await open(t, { secure: true })
  const got = await s.signIn()
  for (const part of ['HttpOnly', 'SameSite=Strict', 'Secure', 'Path=/', 'Max-Age=2592000']) assert.ok(got.headers['set-cookie'].includes(part), part)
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

test('limits on tries: per address, and together; many at once are counted', async (t) => {
  const s = await open(t, { trustCf: true })
  const from = (ip) => ({ headers: { 'cf-connecting-ip': ip } }), wrong = { ...LOGIN, password: 'wrong' }
  const many = await Promise.all(Array.from({ length: 12 }, () => s.signIn(wrong, from('192.0.2.1'))))
  is(many.filter((r) => r.status === 401).length, 8)
  const stop = many.find((r) => r.status === 429)
  bad(stop, 429, 'too_many'); assert.ok(+stop.headers['retry-after'] > 0)
  bad(await s.signIn(LOGIN, from('192.0.2.1')), 429, 'too_many')
  is((await s.signIn(LOGIN, from('192.0.2.2'))).status, 200)
  for (let n = 0; n < 8; n++) await s.signIn(wrong, from(`2001:db8:1:1::${n + 1}`))
  bad(await s.signIn(LOGIN, from('2001:db8:1:1::99')), 429, 'too_many')
  for (let n = 0; n < 11; n++) await Promise.all(Array.from({ length: 8 }, () => s.signIn(wrong, from(`198.51.100.${n}`))))
  bad(await s.signIn(LOGIN, from('203.0.113.9')), 429, 'too_many')
})
