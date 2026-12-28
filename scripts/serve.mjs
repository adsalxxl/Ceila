// A shop of its own for the checks: built and stocked in a temporary folder, on a free port, gone afterwards.
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import sharp from 'sharp'
import { build } from 'vite'
import { buildApp } from '../server/app.js'

const root = resolve(import.meta.dirname, '..'), owner = { username: 'owner', password: 'only-for-checks-1' }
const work = mkdtempSync(join(tmpdir(), 'ceila-check-')), dist = join(work, 'dist'), stocked = join(work, 'stock')
process.on('exit', () => rmSync(work, { recursive: true, force: true }))
const ready = (async () => {
  await build({ root, mode: 'production', logLevel: 'error', build: { outDir: dist, emptyOutDir: true } })
  await (await buildApp({ dir: stocked, dist, owner })).close()
})()

/** change(call, { send, sql }) prepares the shop through the API: call(method, path, body) gives the answer or throws; send(path, body, address)
    is a shopper at that address; sql(text, ...values) writes past days into the database, which no call can. */
export async function serve(change, { port = 0, ...more } = {}) {
  await ready
  const dir = mkdtempSync(join(work, 'shop-'))
  cpSync(stocked, dir, { recursive: true })
  const app = await buildApp({ dir, dist, owner, trustCf: true, ...more }), base = await app.listen({ port, host: '127.0.0.1' })
  let cookie = ''
  const call = async (method, path, body) => {
    const r = await fetch(`${base}/api/admin${path}`, { method, headers: { origin: base, 'content-type': 'application/json', cookie }, body: body && JSON.stringify(body) })
    if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${await r.text()}`)
    cookie = r.headers.get('set-cookie')?.split(';')[0] || cookie
    return r.status === 204 ? null : r.json()
  }
  await call('POST', '/session', owner)
  const send = async (path, body, address = '192.0.2.1') => {
    const r = await fetch(`${base}/api/shop${path}`, { method: 'POST', headers: { origin: base, 'content-type': 'application/json', 'cf-connecting-ip': address, 'user-agent': 'A shopper' }, body: JSON.stringify(body) })
    if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`)
    return r.status === 204 ? null : r.json()
  }
  const sql = (text, ...values) => { const db = new DatabaseSync(join(dir, 'ceila.db')); try { return db.prepare(text).run(...values) } finally { db.close() } }
  /** A photo of one colour; answers with what the server made of it. */
  const photo = async (width, height, background) => {
    const f = new FormData(); f.append('photo', new Blob([await sharp({ create: { width, height, channels: 3, background } }).jpeg().toBuffer()], { type: 'image/jpeg' }), 'photo.jpg')
    const r = await fetch(`${base}/api/admin/photos`, { method: 'POST', headers: { origin: base, cookie }, body: f })
    if (!r.ok) throw new Error(`photo: ${r.status} ${await r.text()}`)
    return r.json()
  }
  await change?.(call, { send, sql, photo })
  return { base, call, send, sql, owner, close: () => app.close() }
}
