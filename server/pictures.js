// Round 3 changed every picture from 4:5 to 4:3. The shop's first stock was photographed again for it; here its products get the new
// pictures, once in the life of a database. A photo counts as ours only when its file is, byte for byte, one that this program laid in
// (first-pictures.json: sha256 of every version there was). Photos and crops of the owner are never touched.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { now, tx } from './db.js'
import { fileOf, seedPhoto } from './photos.js'

const OURS = JSON.parse(readFileSync(join(import.meta.dirname, 'first-pictures.json'), 'utf8'))
/** Three photographs that were given to us, too small to be taken again: only what stays in view of them is chosen, in percent. */
export const VIEW = { 'lily-bag-charm-1': [50, 88], 'cherry-mug-1': [50, 42], 'jewellery-box-1': [50, 62] }
const DONE = 'pictures43'

export async function freshPictures(db, dir, pictures, ours = OURS) {
  if (db.prepare('SELECT 1 FROM settings WHERE key = ?').get(DONE)) return
  const swaps = [], views = []
  for (const p of db.prepare('SELECT id, x, y FROM photos WHERE product_id IS NOT NULL').all()) {
    const file = fileOf(dir, p.id)
    const name = existsSync(file) && ours[createHash('sha256').update(readFileSync(file)).digest('hex')]
    if (!name) continue
    // Under a new name, because browsers keep a photo for a year.
    if (VIEW[name]) { if (p.x === 50 && p.y === 50) views.push([...VIEW[name], p.id]) } else if (existsSync(join(pictures, `${name}.webp`))) swaps.push([p.id, await seedPhoto(dir, join(pictures, `${name}.webp`))])
  }
  tx(db, () => {
    for (const [x, y, id] of views) db.prepare('UPDATE photos SET x = ?, y = ? WHERE id = ?').run(x, y, id)
    for (const [old, p] of swaps) {
      db.prepare('INSERT INTO photos (id, width, height, product_id, place, x, y) SELECT ?, ?, ?, product_id, place, 50, 50 FROM photos WHERE id = ?').run(p.id, p.width, p.height, old)
      // The old one stays for its orders and for the backups, like every photo that is taken off (tidy in shop.js).
      db.prepare('UPDATE photos SET product_id = NULL, loose_since = ? WHERE id = ?').run(now(), old)
    }
    db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run(DONE, JSON.stringify(now()))
  })
}
