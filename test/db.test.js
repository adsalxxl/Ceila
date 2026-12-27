import assert from 'node:assert/strict'
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { backup, now, tx } from '../server/db.js'
import { is, open, same } from './help.js'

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
