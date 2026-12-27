import assert from 'node:assert/strict'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import sharp from 'sharp'
import { bad, is, open, picture, same } from './help.js'

test('photos: taken in, turned, made small, refused', async (t) => {
  const s = await open(t)
  const ok = await s.upload(await picture().withExif({ IFD0: { Copyright: 'private words' } }).withMetadata({ orientation: 6 }).jpeg().toBuffer())
  is(ok.status, 201, ok.text); same([ok.body.width, ok.body.height, ok.body.x, ok.body.y], [1200, 960, 50, 50])
  const file = join(s.dir, 'photos', `${ok.body.id}.webp`), meta = await sharp(file).metadata()
  same([meta.format, meta.exif, meta.orientation], ['webp', undefined, undefined])
  is((await sharp(join(s.dir, 'photos', `${ok.body.id}-600.webp`)).metadata()).width, 600)
  const got = await s.raw('GET', ok.body.url)
  is(got.headers['content-type'], 'image/webp'); assert.match(got.headers['cache-control'], /immutable/)
  for (const type of ['png', 'webp', 'avif', 'gif']) is((await s.upload(await picture({ width: 90, height: 60 })[type]().toBuffer(), { type: 'text/html', file: '../../x.html' })).status, 201, type)

  bad(await s.upload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'), { type: 'image/png' }), 415, 'not_a_picture')
  bad(await s.upload(Buffer.from('<html><script>alert(1)</script>')), 415, 'not_a_picture')
  bad(await s.upload(Buffer.alloc(0)), 415, 'not_a_picture')
  bad(await s.upload((await picture().jpeg().toBuffer()).subarray(0, 3000)), 415, 'not_a_picture')
  bad(await s.upload(Buffer.from('\0\0\0\x18ftypheic\0\0\0\0mif1heic', 'latin1')), 415, 'heic')
  bad(await s.upload(await picture({ width: 12000, height: 12000 }).png().toBuffer()), 413, 'too_large')
  bad(await s.upload(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(16 * 1024 * 1024)])), 413, 'too_large')
  bad(await s.upload(await picture().jpeg().toBuffer(), { name: 'other' }), 400, 'invalid')
  bad(await s.call('POST', '/photos', { photo: 1 }), 415, 'wrong_type')

  const p = (await s.call('PATCH', '/products/1', { photos: [{ id: ok.body.id, x: 20, y: 80.5 }] })).body
  same(p.photos.map((f) => [f.id, f.x, f.y]), [[ok.body.id, 20, 80.5]])
  assert.ok((await s.page(p.url)).includes('style="object-position:20% 80.5%"'))
  bad(await s.call('PATCH', '/products/2', { photos: [{ id: ok.body.id }] }), 400, 'invalid', 'photos')
  is((await s.call('GET', '/products/2')).body.photos.length, 1)
  bad(await s.call('PATCH', '/products/2', { photos: Array.from({ length: 9 }, (_, n) => ({ id: `x${n}` })) }), 400, 'invalid', 'photos')
  for (const url of ['/photos/..%2Fceila.db', '/photos/../ceila.db', '/photos/', '/photos/nix.webp']) is((await s.raw('GET', url)).status, 404, url)
})

test('a photo the database does not take leaves no files', async (t) => {
  const s = await open(t), files = () => readdirSync(join(s.dir, 'photos')).length, before = files()
  const db = new DatabaseSync(join(s.dir, 'ceila.db'))
  db.exec("CREATE TRIGGER full BEFORE INSERT ON photos BEGIN SELECT raise(ABORT, 'database or disk is full'); END"); db.close()
  bad(await s.upload(await picture().jpeg().toBuffer()), 500, 'broken')
  is(files(), before)
})

test('clearing up: products after 30 days, loose photos after 15', async (t) => {
  const s = await open(t), { dir } = s
  const [p, q, r] = await Promise.all([1, 2, 3].map(async (id) => (await s.call('GET', `/products/${id}`)).body))
  const loose = (await s.upload(await picture().jpeg().toBuffer())).body, young = (await s.upload(await picture().jpeg().toBuffer())).body
  await s.call('PATCH', '/products/3', { photos: [] }) // taken off today: the backups still show them
  for (const x of [p, q]) await s.call('DELETE', `/products/${x.id}`)
  await s.close()
  const db = new DatabaseSync(join(dir, 'ceila.db')), ago = (d) => new Date(Date.now() - d * 864e5).toISOString()
  db.prepare('UPDATE products SET deleted_at = ? WHERE id = ?').run(ago(31), p.id)
  db.prepare('UPDATE products SET deleted_at = ? WHERE id = ?').run(ago(29), q.id)
  db.prepare('UPDATE photos SET loose_since = ? WHERE id = ?').run(ago(15.1), loose.id)
  for (const id of [young.id, r.photos[0].id]) db.prepare('UPDATE photos SET loose_since = ? WHERE id = ?').run(ago(14.9), id)
  db.close()
  const again = await open(t, { dir })
  same((await again.call('GET', '/products')).body.deleted.map((x) => x.id), [q.id])
  const there = (id) => existsSync(join(dir, 'photos', `${id}.webp`)) || existsSync(join(dir, 'photos', `${id}-600.webp`))
  same([p.photos[0].id, loose.id, young.id, q.photos[0].id, r.photos[0].id].map(there), [false, false, true, true, true])
  // A form left open for two weeks can still be saved.
  is((await again.call('PATCH', '/products/3', { photos: [{ id: young.id }] })).status, 200)
})
