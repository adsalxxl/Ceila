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
`, `
  ALTER TABLE products ADD COLUMN sale_kind TEXT;
  ALTER TABLE products ADD COLUMN sale_value INTEGER;
  ALTER TABLE products ADD COLUMN sale_until TEXT;
  ALTER TABLE products ADD COLUMN stock INTEGER CHECK (stock >= 0);
  ALTER TABLE products ADD COLUMN low INTEGER NOT NULL DEFAULT 2;
  ALTER TABLE products ADD COLUMN kept_in TEXT NOT NULL DEFAULT '';
  ALTER TABLE products ADD COLUMN featured INTEGER;
  ALTER TABLE products ADD COLUMN home_place INTEGER;
  CREATE TABLE parts (id TEXT PRIMARY KEY, stock INTEGER, low INTEGER NOT NULL DEFAULT 5, kept_in TEXT NOT NULL DEFAULT '');
  CREATE TABLE orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT, number TEXT NOT NULL UNIQUE, key TEXT UNIQUE, source TEXT NOT NULL, state TEXT NOT NULL,
    paid INTEGER NOT NULL DEFAULT 0, held INTEGER NOT NULL DEFAULT 0, at TEXT NOT NULL, day TEXT NOT NULL,
    name TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
    own_note TEXT NOT NULL DEFAULT '', goods INTEGER NOT NULL, coupon TEXT, coupon_id INTEGER, off INTEGER NOT NULL DEFAULT 0,
    shipping INTEGER, total INTEGER NOT NULL, history TEXT NOT NULL DEFAULT '[]'
  );
  CREATE INDEX orders_at ON orders(at);
  CREATE INDEX orders_day ON orders(day);
  CREATE TABLE order_lines (
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE, place INTEGER NOT NULL,
    product_id INTEGER REFERENCES products(id) ON DELETE SET NULL, name TEXT NOT NULL, qty INTEGER NOT NULL,
    was INTEGER NOT NULL, price INTEGER NOT NULL, photo_id TEXT, design TEXT, letters TEXT NOT NULL DEFAULT '', PRIMARY KEY (order_id, place)
  );
  CREATE INDEX order_lines_of ON order_lines(product_id);
  CREATE INDEX order_lines_photo ON order_lines(photo_id);
  CREATE TABLE stock_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, product_id INTEGER REFERENCES products(id) ON DELETE CASCADE, part TEXT,
    change INTEGER, after INTEGER, why TEXT NOT NULL DEFAULT '', order_number TEXT
  );
  CREATE INDEX stock_log_product ON stock_log(product_id);
  CREATE INDEX stock_log_part ON stock_log(part);
  CREATE INDEX stock_log_order ON stock_log(order_number);
  CREATE TABLE coupons (
    id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, value INTEGER NOT NULL DEFAULT 0,
    from_day TEXT, until_day TEXT, least INTEGER, times INTEGER, is_on INTEGER NOT NULL DEFAULT 1, note TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE news (
    id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', text TEXT NOT NULL DEFAULT '',
    button_text TEXT NOT NULL DEFAULT '', button_link TEXT NOT NULL DEFAULT '', coupon TEXT, photo_id TEXT REFERENCES photos(id),
    from_day TEXT, until_day TEXT, is_on INTEGER NOT NULL DEFAULT 1, look TEXT NOT NULL DEFAULT 'cherry', created_at TEXT NOT NULL
  );
  CREATE TABLE views (day TEXT NOT NULL, page TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, page)) WITHOUT ROWID;
  -- "On sale" now looks after itself: a tag of the owner with this name stays on its products under a name of its own.
  UPDATE tags SET name = name || ' (by hand)', key = key || ' (by hand)' WHERE replace(replace(key, ' ', ''), '-', '') = 'onsale';
`, `
  -- Round 3: a social link also says whether its icon and a text of the owner are shown. What was there stays as it looked.
  UPDATE settings SET value = (
    SELECT json_group_object(key, CASE type WHEN 'text' THEN json_object('url', value, 'icon', json('true'), 'says', json('false'), 'text', '') ELSE json(value) END) FROM json_each(settings.value)
  ) WHERE key = 'social';
`]

// What came after version 4 is only ever added, and user_version stays at 4: the program of `main` refuses a database with a higher number,
// and going back to it has to stay possible (README.md). So: new columns with a default, new tables, new indexes, and nothing else. Each
// is added only where it is missing, so this can run at every start. The older program does not know these columns and fills in none.
const COLUMNS = { orders: { email: "TEXT NOT NULL DEFAULT ''", track: 'TEXT', pickup: "TEXT NOT NULL DEFAULT ''" } }
const TABLES = {
  // Emails about orders: each row is one email, waiting, going out, sent or given up. by_hand: the owner asked for another one.
  mails: `CREATE TABLE IF NOT EXISTS mails (
    id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE, by_hand INTEGER NOT NULL DEFAULT 0,
    state TEXT NOT NULL DEFAULT 'waiting', at TEXT NOT NULL, next_at TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, claimed_at TEXT, sent_at TEXT, why TEXT NOT NULL DEFAULT ''
  )`,
}
// Never two by themselves for one order, whatever the program does.
const INDEXES = `
  CREATE UNIQUE INDEX IF NOT EXISTS mails_once ON mails(order_id) WHERE by_hand = 0;
  CREATE INDEX IF NOT EXISTS mails_of ON mails(order_id);
  CREATE INDEX IF NOT EXISTS mails_waiting ON mails(state, next_at);
  CREATE INDEX IF NOT EXISTS orders_track ON orders(substr(track, 1, 8));
`
function addWhatIsMissing(db, dir, fresh) {
  const has = (table) => new Set(db.prepare(`SELECT name FROM pragma_table_info('${table}')`).all().map((r) => r.name))
  const missing = () => [
    ...Object.entries(COLUMNS).flatMap(([table, list]) => { const had = has(table); return Object.entries(list).filter(([name]) => !had.has(name)).map(([name, type]) => `ALTER TABLE ${table} ADD COLUMN ${name} ${type}`) }),
    ...Object.entries(TABLES).filter(([name]) => !has(name).size).map(([, sql]) => sql),
  ]
  if (missing().length) {
    // Under a name of its own: an earlier copy is never written over.
    if (!fresh) backup(db, dir, `before-additions-${now().replace(/[:.]/g, '-')}`)
    tx(db, () => { for (const sql of missing()) db.exec(sql) }) // asked again inside: another process may have been quicker
  }
  db.exec(INDEXES)
}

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
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA secure_delete = ON')
  const at = db.prepare('PRAGMA user_version').get().user_version
  if (at > MIGRATIONS.length) throw new Error(`The database is from a newer version of the program (${at}).`)
  if (at && at < MIGRATIONS.length) backup(db, dir, `before-update-${at + 1}`)
  for (let n = at; n < MIGRATIONS.length; n++) tx(db, () => { db.exec(MIGRATIONS[n]); db.exec(`PRAGMA user_version = ${n + 1}`) })
  addWhatIsMissing(db, dir, !at)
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
