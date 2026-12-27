import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { backup, now, tx } from '../server/db.js'
import { LOGIN, clock, is, open, same } from './help.js'

const today = () => `ceila-${now().slice(0, 10)}.db`
/** A folder that is not empty where a file is expected: neither written nor removed. */
const block = (path) => { rmSync(path, { force: true }); mkdirSync(join(path, 'in the way'), { recursive: true }) }

test('clearing up and the backup do not stop each other', async (t) => {
  const s = await open(t), { dir } = s, copies = join(dir, 'backups'), old = '2026-01-01T00:00:00.000Z'
  await s.close()
  for (const f of readdirSync(copies)) rmSync(join(copies, f))
  const change = (sql) => { const db = new DatabaseSync(join(dir, 'ceila.db')); db.exec(sql); db.close() }

  block(join(copies, `${today()}.part`)) // the backup fails
  change(`UPDATE products SET deleted_at = '${old}' WHERE id = 1`)
  const first = await open(t, { dir })
  is((await first.call('GET', '/products')).body.deleted.length, 0)
  await first.close()
  same(readdirSync(copies), [`${today()}.part`])

  rmSync(join(copies, `${today()}.part`), { recursive: true })
  change(`INSERT INTO photos (id, width, height, loose_since) VALUES ('stuck', 1, 1, '${old}')`)
  block(join(dir, 'photos/stuck.webp')) // clearing up fails
  await (await open(t, { dir })).close()
  same(readdirSync(copies), [today()])
})

test('no half copies are left in the backups', async (t) => {
  const s = await open(t), copies = join(s.dir, 'backups')
  await s.close()
  for (const f of readdirSync(copies)) rmSync(join(copies, f))
  writeFileSync(join(copies, 'ceila-2026-01-01.db.part'), 'cut off')
  await (await open(t, { dir: s.dir })).close()
  same(readdirSync(copies), [today()])
  const full = { prepare: () => ({ run(part) { writeFileSync(part, 'half'); throw new Error('disk full') } }) }
  assert.throws(() => backup(full, s.dir, 'x'), /disk full/)
  same(readdirSync(copies), [today()])
})

test('a transaction that the database has ended itself still gives the real error', () => {
  const db = new DatabaseSync(':memory:')
  db.exec('CREATE TABLE a (b)')
  assert.throws(() => tx(db, () => { db.exec('INSERT INTO a VALUES (1)'); db.exec('ROLLBACK'); throw new Error('database or disk is full') }), /disk is full/)
  assert.throws(() => tx(db, () => { db.exec('INSERT INTO a VALUES (1)'); throw new Error('no') }), /no/)
  is(db.isTransaction, false); is(db.prepare('SELECT count(*) AS n FROM a').get().n, 0)
})

/** Everything in a database: { table: rows } */
const whole = (file) => {
  const db = new DatabaseSync(file), names = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map((r) => r.name)
  const out = Object.fromEntries(names.map((n) => [n, db.prepare(`SELECT * FROM ${n}`).all()]))
  out.version = db.prepare('PRAGMA user_version').get().user_version
  db.close()
  return out
}
test('the update of round 2: the owner’s products stay as they are, a copy is made first, and the old data can be brought back', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ceila-old-')), file = join(dir, 'ceila.db')
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const db = new DatabaseSync(file)
  db.exec(readFileSync(join(import.meta.dirname, 'fixtures/round-1.sql'), 'utf8')); db.close()
  const before = whole(file)
  is(before.version, 2); is(before.products.length, 17)
  clock(t, '2026-12-28T09:00:00Z') // so that what was deleted then is not old enough to be cleared
  const s = await open(t, { dir }), after = whole(file)
  is(after.version, 3)
  for (const name of ['categories', 'products', 'product_tags', 'photos', 'prices', 'settings']) {
    is(after[name].length, before[name].length, name)
    before[name].forEach((r, i) => { for (const k of Object.keys(r)) is(after[name][i][k], r[k], `${name} ${k}`) })
  }
  // Only a tag of hers called like the one that looks after itself makes room, and stays on its products.
  same(after.tags.map((x) => x.name), ['Gift', 'هدية', 'On Sale (by hand)'])

  const { products, deleted } = (await s.call('GET', '/products')).body, ring = products.find((p) => p.slug === 'my-own-ring')
  is(products.length, 16); same(deleted.map((p) => p.name), ['Taken away'])
  same([ring.price, ring.now, ring.onSale, ring.sale, ring.stock, ring.out, ring.featured, ring.low, ring.keptIn, ring.tagIds.length, ring.photos.length, ring.photos[0].x], [12.5, 12.5, false, null, null, false, false, 2, '', 2, 2, 20])
  assert.ok(products.every((p) => !p.onSale && p.stock === null && !p.featured && p.out === p.soldOut))
  is(products.find((p) => p.slug === 'cherry-bag-charm').out, true)
  same((await s.call('GET', '/settings')).body.orders, { open: false, says: '' })
  const shop = await s.page('/shop/')
  assert.ok(shop.includes('My own ring') && !shop.includes('Not yet') && !shop.includes('Taken away') && !shop.includes('value="on-sale"'))
  await s.call('POST', '/tags', { name: 'After the update' })
  await s.close()

  // The copy holds everything as it was before, for the program as it was before.
  assert.ok(readdirSync(join(dir, 'backups')).includes('before-update-3.db'))
  same(whole(join(dir, 'backups/before-update-3.db')), before)
  copyFileSync(join(dir, 'backups/before-update-3.db'), file)
  for (const x of ['wal', 'shm']) rmSync(`${file}-${x}`, { force: true })
  same(whole(file), before)
  // And from there the update runs once more.
  const again = await open(t, { dir })
  is(whole(file).version, 3); is((await again.signIn(LOGIN)).status, 200); is((await again.call('GET', '/tags')).body.tags.length, 3)
})
