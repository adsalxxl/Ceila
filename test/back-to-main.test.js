// Going back: a database that this program has made and used is opened by the program of `main`, and by this one again.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { is, open, same, shopper } from './help.js'

const root = resolve(import.meta.dirname, '..'), git = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
const there = (() => { try { return git('rev-parse', '--verify', 'origin/main^{commit}') } catch { return '' } })()
const CHERRY = { slug: 'cherry-bag-charm', qty: 1 }
const version = (dir) => { const db = new DatabaseSync(join(dir, 'ceila.db')); try { return db.prepare('PRAGMA user_version').get().user_version } finally { db.close() } }
const additions = (dir) => readdirSync(join(dir, 'backups')).filter((f) => f.startsWith('before-additions-'))

test('main opens the database of this program, shows its orders and takes a new one; then this program goes on', { skip: !there && 'origin/main is not in this copy of the repository' }, async (t) => {
  const tree = mkdtempSync(join(tmpdir(), 'ceila-main-'))
  t.after(() => { try { git('worktree', 'remove', '--force', tree) } catch { rmSync(tree, { recursive: true, force: true }) } })
  git('worktree', 'add', '--detach', '--force', tree, there)
  // The same packages, linked; the fonts as real files, because the built pages know them by where they lie.
  mkdirSync(join(tree, 'node_modules'))
  for (const f of readdirSync(join(root, 'node_modules'))) if (f.startsWith('@fontsource')) cpSync(join(root, 'node_modules', f), join(tree, 'node_modules', f), { recursive: true }); else symlinkSync(join(root, 'node_modules', f), join(tree, 'node_modules', f))
  execFileSync(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), 'build', '--logLevel', 'error'], { cwd: tree, stdio: 'ignore' })
  assert.ok(existsSync(join(tree, 'dist/manifest.json')))
  const main = (await import(join(tree, 'server/app.js'))).buildApp

  // Made and used by this program
  const s = await open(t, { trustCf: true }), { dir } = s
  await s.call('PATCH', '/settings', { orders: { open: true, says: '' }, shipping: { price: 4.5 } })
  const first = await s.ask('/orders', shopper({ lines: [CHERRY], total: 28.5 })), second = await s.ask('/orders', shopper({ name: 'Nour Example', lines: [CHERRY], total: 28.5 }))
  is(first.status, 201, first.text); is(second.status, 201)
  await s.call('PATCH', `/orders/${first.body.number}`, { state: 'making' })
  await s.close(); is(version(dir), 4)

  // The program of main on the same folder, with its own calls and an order as its own page sends it
  const old = await open(t, { dir, trustCf: true, build: main }), list = await old.call('GET', '/orders')
  is(list.status, 200, list.text); same(list.body.orders.map((o) => [o.number, o.state]), [[second.body.number, 'new'], [first.body.number, 'making']])
  const seen = (await old.call('GET', `/orders/${first.body.number}`)).body
  same([seen.name, seen.phone, seen.total], ['Layla Example', '+963900000101', 28.5])
  is((await old.call('PATCH', `/orders/${first.body.number}`, { state: 'sent' })).body.state, 'sent')
  const third = await old.ask('/orders', { ...shopper({ name: 'Maya Example', phone: '0900 000 103', lines: [CHERRY], total: 28.5 }), email: undefined })
  is(third.status, 201, third.text)
  is((await old.call('DELETE', `/orders/${second.body.number}/details`)).status, 204)
  is((await old.raw('GET', '/')).status, 200)
  await old.close(); is(version(dir), 4)

  // And this one again: all three are there, the one from main has a link by now, the removed details are gone altogether
  const again = await open(t, { dir, trustCf: true }), get = async (n) => (await again.call('GET', `/orders/${n}`)).body
  is((await again.call('GET', '/orders')).body.orders.length, 3); same(additions(dir), [])
  const a = await get(first.body.number), b = await get(second.body.number), c = await get(third.body.number)
  same([a.email, a.state, a.link], ['layla@example.com', 'sent', first.body.link])
  same([b.name, b.email, b.link], ['', '', null])
  same([c.email, c.phone], ['', '0900 000 103']); assert.match(c.link, /\/order\/[\w-]{32}$/)
  is((await again.ask('/orders', shopper({ lines: [CHERRY], total: 28.5 }))).status, 201)
})

test('what is missing is added once, after a copy; user_version stays', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ceila-add-')); t.after(() => rmSync(dir, { recursive: true, force: true }))
  await (await open(t, { dir })).close()
  same(additions(dir), []) // a new shop has nothing worth a copy
  const change = (sql) => { const db = new DatabaseSync(join(dir, 'ceila.db')); try { db.exec(sql) } finally { db.close() } }
  change("DROP TABLE mails; DROP INDEX orders_track; ALTER TABLE orders DROP COLUMN track; ALTER TABLE orders DROP COLUMN email; INSERT INTO orders (number, source, state, at, day, name, phone, goods, total) VALUES ('CE-OLD1', 'store', 'new', '2027-01-01T10:00:00Z', '2027-01-01', 'Old Example', '0900 1', 2400, 2400), ('CE-OLD2', 'owner', 'done', '2027-01-01T10:00:00Z', '2027-01-01', '', '', 2400, 2400)")
  for (let n = 0; n < 3; n++) {
    const s = await open(t, { dir }), o = (await s.call('GET', '/orders/CE-OLD1')).body
    same([o.name, o.email, !!o.link], ['Old Example', '', true]); is((await s.call('GET', '/orders/CE-OLD2')).body.link, null)
    await s.close(); is(version(dir), 4); is(additions(dir).length, 1)
  }
  const copy = new DatabaseSync(join(dir, 'backups', additions(dir)[0]))
  is(copy.prepare('SELECT count(*) AS n FROM orders').get().n, 2); is(copy.prepare("SELECT count(*) AS n FROM pragma_table_info('orders') WHERE name = 'email'").get().n, 0)
  copy.close()
})
