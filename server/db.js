// The database: one SQLite file. Money is kept in hundredths, times as ISO text.
import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'

// Never change one that has been released: add the next.
const MIGRATIONS = [`
  CREATE TABLE categories (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, key TEXT NOT NULL UNIQUE, locked INTEGER NOT NULL DEFAULT 0, place INTEGER NOT NULL
  );
  CREATE TABLE tags (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, key TEXT NOT NULL UNIQUE);
  CREATE TABLE products (
    id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
    category_id TEXT NOT NULL REFERENCES categories(id), price INTEGER NOT NULL,
    brief TEXT NOT NULL DEFAULT '', text TEXT NOT NULL DEFAULT '', made TEXT NOT NULL DEFAULT '', fits TEXT NOT NULL DEFAULT '',
    handmade INTEGER NOT NULL DEFAULT 0, customisable INTEGER NOT NULL DEFAULT 0, sold_out INTEGER NOT NULL DEFAULT 0,
    hidden INTEGER NOT NULL DEFAULT 0, on_home INTEGER NOT NULL DEFAULT 0, place INTEGER NOT NULL,
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  );
  CREATE TABLE product_tags (
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE, PRIMARY KEY (product_id, tag_id)
  );
  CREATE TABLE photos (
    id TEXT PRIMARY KEY, width INTEGER NOT NULL, height INTEGER NOT NULL,
    product_id INTEGER REFERENCES products(id), place INTEGER NOT NULL DEFAULT 0, x REAL NOT NULL DEFAULT 50, y REAL NOT NULL DEFAULT 50,
    loose_since TEXT
  );
  CREATE INDEX photos_of ON photos(product_id);
  CREATE TABLE prices (id TEXT PRIMARY KEY, price INTEGER NOT NULL);
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE owner (id INTEGER PRIMARY KEY CHECK (id = 1), username TEXT NOT NULL, password TEXT NOT NULL);
  CREATE TABLE sessions (token TEXT PRIMARY KEY, expires_at TEXT NOT NULL);
`, `
  CREATE TABLE devices (token TEXT PRIMARY KEY, expires_at TEXT NOT NULL);
`]

export const now = () => new Date().toISOString()
export const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString()

/** All or nothing. */
export function tx(db, work) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const out = work()
    db.exec('COMMIT')
    return out
  } catch (e) {
    if (db.isTransaction) db.exec('ROLLBACK') // a full disk has ended it already
    throw e
  }
}

export function openDb(dir) {
  for (const d of ['photos', 'backups']) mkdirSync(join(dir, d), { recursive: true })
  const db = new DatabaseSync(join(dir, 'ceila.db'))
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000')
  const at = db.prepare('PRAGMA user_version').get().user_version
  if (at > MIGRATIONS.length) throw new Error(`The database is from a newer version of the program (${at}).`)
  if (at && at < MIGRATIONS.length) backup(db, dir, `before-update-${at + 1}`)
  for (let n = at; n < MIGRATIONS.length; n++) tx(db, () => { db.exec(MIGRATIONS[n]); db.exec(`PRAGMA user_version = ${n + 1}`) })
  return db
}

/** A whole copy in backups/, under its name only once it is complete. */
export function backup(db, dir, name) {
  const folder = join(dir, 'backups'), file = join(folder, `${name}.db`), part = `${file}.part`
  // Half a copy, of now or of a day when the program was cut off, only takes up room.
  const clear = () => { for (const f of readdirSync(folder)) if (f.endsWith('.part')) rmSync(join(folder, f), { force: true }) }
  clear()
  try {
    db.prepare('VACUUM INTO ?').run(part)
    renameSync(part, file)
  } finally { clear() }
}

const KEEP = 14
/** Once a day; asked every hour, so a restart never skips a night. */
export function nightlyBackup(db, dir) {
  const name = `ceila-${now().slice(0, 10)}`
  if (existsSync(join(dir, 'backups', `${name}.db`))) return false
  backup(db, dir, name)
  const old = readdirSync(join(dir, 'backups')).filter((f) => /^ceila-\d{4}-\d\d-\d\d\.db$/.test(f)).sort().slice(0, -KEEP)
  for (const f of old) rmSync(join(dir, 'backups', f))
  return true
}
