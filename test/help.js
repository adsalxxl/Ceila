import assert from 'node:assert/strict'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { buildApp } from '../server/app.js'

export const LOGIN = { username: 'owner', password: 'only-for-tests-1' }
const HOST = 'shop.test'
const temp = () => mkdtempSync(join(tmpdir(), 'ceila-test-'))

// The first stock is laid in once, every test gets a copy of that folder.
const stocked = temp()
await (await buildApp({ dir: stocked, owner: LOGIN })).close()
process.on('exit', () => rmSync(stocked, { recursive: true, force: true }))
const newDir = () => { const dir = temp(); cpSync(stocked, dir, { recursive: true }); return dir }

/** A shop of its own in a temporary folder, and an owner who is signed in: call(method, path, body) -> { status, body, headers }. */
export async function open(t, { dir = newDir(), build = buildApp, ...more } = {}) {
  const app = await build({ dir, owner: LOGIN, ...more })
  const shop = { app, dir, cookie: '' }
  shop.raw = async (method, url, { body, headers = {} } = {}) => {
    const write = method !== 'GET'
    const r = await app.inject({ method, url, payload: body, headers: { host: HOST, ...(write ? { origin: `http://${HOST}`, 'content-type': 'application/json' } : {}), cookie: shop.cookie, ...headers } })
    return { status: r.statusCode, headers: r.headers, text: r.body, body: /json/.test(r.headers['content-type']) && r.body ? r.json() : null }
  }
  shop.call = (method, path, body, more) => shop.raw(method, `/api/admin${path}`, { body: body === undefined ? undefined : JSON.stringify(body), ...more })
  shop.signIn = async (login = LOGIN, more) => { const r = await shop.call('POST', '/session', login, more); if (r.status === 200) shop.cookie = r.headers['set-cookie'].map((c) => c.split(';')[0]).join('; '); return r }
  shop.upload = (buffer, { name = 'photo', file = 'a.jpg', type = 'image/jpeg' } = {}) => {
    const mark = 'xxtestxx'
    return shop.call('POST', '/photos', undefined, { body: Buffer.concat([Buffer.from(`--${mark}\r\nContent-Disposition: form-data; name="${name}"; filename="${file}"\r\nContent-Type: ${type}\r\n\r\n`), buffer, Buffer.from(`\r\n--${mark}--\r\n`)]), headers: { 'content-type': `multipart/form-data; boundary=${mark}` } })
  }
  /** The store's own calls: ask('/orders', body, { from: '192.0.2.7' }) with trustCf. */
  shop.ask = (path, body, { from = '192.0.2.1', headers = {} } = {}) => shop.raw('POST', `/api/shop${path}`, { body: JSON.stringify(body), headers: { cookie: '', 'cf-connecting-ip': from, 'user-agent': 'A phone', ...headers } })
  shop.page = async (path) => (await shop.raw('GET', path)).text
  let closed = false
  shop.close = async () => { if (!closed) { closed = true; await app.close() } }
  t.after(async () => { await shop.close(); rmSync(dir, { recursive: true, force: true }) })
  await shop.signIn()
  return shop
}

/** The clock of the program, set by the test. */
export const clock = (t, time) => { t.mock.timers.enable({ apis: ['Date'], now: Date.parse(time) }); return (next) => t.mock.timers.setTime(Date.parse(next)) }
let keys = 0
/** What a shopper fills in; the total and the lines come from the test. */
export const shopper = (o) => ({ name: 'Layla Example', email: 'layla@example.com', phone: '+963 900 000 101', address: '2 Example Street', note: '', key: `a-key-for-the-tests-${++keys}`, ...o })
export const is = assert.equal, same = assert.deepEqual
export const picture = (o = {}) => sharp({ create: { width: 1600, height: 2000, channels: 3, background: '#c81d5c', ...o } })
export const bad = (r, status, code, field) => { is(r.status, status, r.text); is(r.body.error.code, code); assert.match(r.body.error.message, /\.$/); if (field) assert.ok(r.body.error.fields[field], r.text) }
