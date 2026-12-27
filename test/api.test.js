import assert from 'node:assert/strict'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import sharp from 'sharp'
import { LOGIN, open } from './help.js'

const is = assert.equal, same = assert.deepEqual
const picture = (o = {}) => sharp({ create: { width: 1600, height: 2000, channels: 3, background: '#c81d5c', ...o } })
const bad = (r, status, code, field) => { is(r.status, status, r.text); is(r.body.error.code, code); assert.match(r.body.error.message, /\.$/); if (field) assert.ok(r.body.error.fields[field], r.text) }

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

test('only our own pages may write, only JSON', async (t) => {
  const s = await open(t)
  for (const origin of ['https://evil.test', 'null', 'http://shop.test.evil.test', '']) bad(await s.call('POST', '/tags', { name: 'x' }, { headers: { origin } }), 403, 'wrong_origin')
  bad(await s.call('POST', '/session', LOGIN, { headers: { origin: 'https://evil.test' } }), 403, 'wrong_origin')
  bad(await s.call('POST', '/tags', undefined, { body: 'name=x', headers: { 'content-type': 'application/x-www-form-urlencoded' } }), 415, 'wrong_type')
  bad(await s.call('POST', '/tags', undefined, { body: '{"name":"x"}', headers: { 'content-type': 'text/plain' } }), 415, 'wrong_type')
  bad(await s.call('POST', '/tags', undefined, { body: '{"name":' }), 400, 'invalid')
  for (const body of [[], null, 'x', 5]) bad(await s.call('POST', '/tags', body), 400, 'invalid')
  bad(await s.call('POST', '/tags', { name: 'x'.repeat(3e5) }), 413, 'too_large')
  same((await s.call('GET', '/tags')).body, { tags: [] })
})

test('the first stock', async (t) => {
  const s = await open(t), { body } = await s.call('GET', '/products')
  is(body.products.length, 13); is(body.deleted.length, 0)
  is(body.products[0].slug, 'cherry-bag-charm'); is(body.products[12].slug, 'jewellery-box')
  is(body.products.reduce((n, p) => n + p.photos.length, 0), 23)
  same(body.products.filter((p) => p.customisable).map((p) => [p.slug, p.price]), [['name-bag-charm', 27], ['pearl-cherry-necklace', 56], ['name-bracelet', 31], ['pearl-phone-strap', 27]])
  const { categories } = (await s.call('GET', '/categories')).body
  same(categories.map((c) => [c.id, c.locked, c.count, c.strandPrice]), [['bag-charm', true, 4, 27], ['necklace', true, 2, 59], ['bracelet', true, 2, 28], ['earrings', false, 2, undefined], ['phone-strap', true, 1, 27], ['home', false, 2, undefined]])
})

test('products: add, change, copy, order, delete, bring back', async (t) => {
  const s = await open(t)
  bad(await s.call('POST', '/products', {}), 400, 'invalid', 'name')
  const none = (await s.call('POST', '/products', { name: ' ', categoryId: 'nix', price: -1, brief: 'x'.repeat(91), handmade: 'yes', tagIds: [99], photos: [{ id: 'nix', x: 101 }] })).body.error.fields
  same(Object.keys(none).sort(), ['brief', 'categoryId', 'handmade', 'name', 'photos', 'price', 'tagIds'])
  for (const price of ['24', null, 0, 24.555, 1e12]) bad(await s.call('POST', '/products', { name: 'A', categoryId: 'home', price }), 400, 'invalid', 'price')

  const a = await s.call('POST', '/products', { name: "Cérise d'été ❤", categoryId: 'earrings', price: 24.5, text: 'One\r\n\r\n\r\n\r\ntwo', id: 99, url: 'x' })
  is(a.status, 201); is(a.body.slug, 'cerise-dete'); is(a.body.price, 24.5); is(a.body.text, 'One\n\ntwo'); is(a.body.hidden, false); same(a.body.photos, [])
  is((await s.call('GET', '/products')).body.products[0].id, a.body.id)
  const b = (await s.call('POST', '/products', { name: 'سوار لؤلؤ', categoryId: 'bracelet', customisable: true })).body
  is(b.slug, `piece-${b.id}`); is(b.price, 28)
  is((await s.call('POST', '/products', { name: 'Cerise dete', categoryId: 'home', price: 1 })).body.slug, 'cerise-dete-2')

  const c = (await s.call('PATCH', `/products/${a.body.id}`, { name: 'Other name', soldOut: true })).body
  is(c.slug, 'cerise-dete'); is(c.soldOut, true); is(c.price, 24.5)
  // Only a strand can carry a name; its price follows the beads.
  bad(await s.call('PATCH', `/products/${a.body.id}`, { customisable: true }), 400, 'invalid', 'customisable')
  bad(await s.call('PATCH', `/products/${b.id}`, { categoryId: 'home' }), 400, 'invalid', 'categoryId')
  is((await s.call('GET', `/products/${b.id}`)).body.categoryId, 'bracelet')
  is((await s.call('PATCH', `/products/${b.id}`, { price: 5 })).body.price, 28)
  await s.call('PATCH', '/beads', { pieces: { pearl: 2 } })
  is((await s.call('GET', `/products/${b.id}`)).body.price, 36)
  is((await s.call('PATCH', `/products/${b.id}`, { customisable: false, price: 30 })).body.price, 30)

  const seven = (await s.call('GET', '/products')).body.products.find((p) => p.slug === 'cherry-bag-charm')
  const copy = await s.call('POST', `/products/${seven.id}/copy`)
  is(copy.status, 201); is(copy.body.name, 'Copy of Cherry bag charm'); is(copy.body.hidden, true); is(copy.body.price, 24)
  is(copy.body.photos.length, 2); assert.ok(!seven.photos.some((p) => p.id === copy.body.photos[0].id))
  is((await s.raw('GET', copy.body.photos[0].url)).status, 200)
  is((await s.raw('GET', copy.body.url)).status, 404)
  is((await s.call('PATCH', `/products/${copy.body.id}`, { name: 'Plum charm' })).body.slug, 'plum-charm')

  const ids = (await s.call('GET', '/products')).body.products.map((p) => p.id).reverse()
  is((await s.call('PUT', '/products/order', { ids })).status, 204)
  same((await s.call('GET', '/products')).body.products.map((p) => p.id), ids)
  bad(await s.call('PUT', '/products/order', { ids: ids.slice(1) }), 409, 'changed')
  bad(await s.call('PUT', '/products/order', { ids: [...ids.slice(1), ids[1]] }), 400, 'invalid')

  is((await s.call('DELETE', `/products/${seven.id}`)).status, 204)
  bad(await s.call('DELETE', `/products/${seven.id}`), 404, 'not_found')
  bad(await s.call('PATCH', `/products/${seven.id}`, { name: 'x' }), 404, 'not_found')
  is((await s.raw('GET', seven.url)).status, 404)
  const now = (await s.call('GET', '/products')).body
  is(now.deleted.length, 1); assert.ok(now.deleted[0].deletedAt)
  const back = (await s.call('POST', `/products/${seven.id}/restore`)).body
  is(back.hidden, true); is(back.deletedAt, null); is(back.photos.length, 2)
  is((await s.raw('GET', seven.url)).status, 404)
  await s.call('PATCH', `/products/${seven.id}`, { hidden: false })
  is((await s.raw('GET', seven.url)).status, 200)
  for (const id of ['0', 'x', '1;', '99999', '1'.repeat(30)]) bad(await s.call('GET', `/products/${id}`), 404, 'not_found')
})

test('categories and tags', async (t) => {
  const s = await open(t)
  const c = await s.call('POST', '/categories', { name: ' Hair  clips ' })
  is(c.status, 201); same(c.body, { id: 'hair-clips', name: 'Hair clips', locked: false, count: 0 })
  bad(await s.call('POST', '/categories', { name: 'HAIR CLIPS' }), 409, 'exists', 'name')
  is((await s.call('POST', '/categories', { name: 'خواتم' })).body.id, 'category')
  is((await s.call('POST', '/categories', { name: 'Home' })).body.id, 'home-2')
  bad(await s.call('PATCH', '/categories/hair-clips', { name: '' }), 400, 'invalid', 'name')
  bad(await s.call('PATCH', '/categories/hair-clips', { name: 'x'.repeat(41) }), 400, 'invalid', 'name')
  is((await s.call('PATCH', '/categories/necklace', { name: 'Chains' })).body.name, 'Chains')
  bad(await s.call('DELETE', '/categories/necklace'), 409, 'locked')
  const used = await s.call('DELETE', '/categories/earrings'); bad(used, 409, 'category_in_use'); is(used.body.error.count, 2)
  is((await s.call('DELETE', '/categories/category')).status, 204)
  assert.ok(!(await s.page('/shop/')).includes('Hair clips'))
  await s.call('POST', '/products', { name: 'Clip', categoryId: 'hair-clips', price: 4 })
  is((await s.page('/shop/')).split('Hair clips').length, 3) // filter and footer
  const ids = (await s.call('GET', '/categories')).body.categories.map((x) => x.id).reverse()
  is((await s.call('PUT', '/categories/order', { ids })).status, 204)
  same((await s.call('GET', '/categories')).body.categories.map((x) => x.id), ids)

  const a = await s.call('POST', '/tags', { name: 'Gift' }); is(a.status, 201)
  const b = await s.call('POST', '/tags', { name: ' gift' }); is(b.status, 200); is(b.body.id, a.body.id)
  const d = (await s.call('POST', '/tags', { name: 'Cherry' })).body
  bad(await s.call('PATCH', `/tags/${d.id}`, { name: 'GIFT' }), 409, 'exists', 'name')
  is((await s.call('PATCH', `/tags/${d.id}`, { name: 'cherry' })).body.name, 'cherry')
  const p = (await s.call('PATCH', '/products/1', { tagIds: [a.body.id, d.id, d.id] })).body
  same(p.tagIds, [d.id, a.body.id])
  same((await s.call('GET', '/tags')).body.tags.map((x) => [x.name, x.count]), [['cherry', 1], ['Gift', 1]])
  assert.ok((await s.page(p.url)).includes(`href="/shop/?tag=${d.id}"`))
  is((await s.call('DELETE', `/tags/${d.id}`)).status, 204)
  same((await s.call('GET', '/products/1')).body.tagIds, [a.body.id])
  bad(await s.call('DELETE', `/tags/${d.id}`), 404, 'not_found')
  // An unused tag is not offered in the shop
  await s.call('PATCH', '/products/1', { tagIds: [] })
  assert.ok(!(await s.page('/shop/')).includes('name="tag"'))
})

test('settings and bead prices', async (t) => {
  const s = await open(t), before = (await s.call('GET', '/settings')).body
  is(before.currency, 'USD'); is(before.shipping.price, null)
  const set = async (b) => (await s.call('PATCH', '/settings', b)).body
  const x = await set({ contact: { email: 'hello@example.com', phone: '0044 20 7946 0000', whatsapp: '+٤٤ ٢٠ ٧٩٤٦ ٠٠٠٠' }, social: { instagram: '@ceila.test', facebook: 'facebook.com/ceila', tiktok: 'ceila', youtube: 'http://m.youtube.com/@ceila', x: 'https://twitter.com/ceila' }, shipping: { price: 4.5, note: 'Two days' }, currency: 'EUR' })
  is(x.contact.phone, '+44 20 7946 0000'); is(x.contact.whatsapp, '+44 20 7946 0000')
  same([x.social.instagram, x.social.facebook, x.social.tiktok, x.social.youtube, x.social.x, x.social.snapchat], ['https://www.instagram.com/ceila.test', 'https://facebook.com/ceila', 'https://www.tiktok.com/@ceila', 'https://m.youtube.com/@ceila', 'https://twitter.com/ceila', ''])
  same(x.shipping, { price: 4.5, note: 'Two days' }); is(x.currency, 'EUR')
  const page = await s.page('/shop/')
  for (const part of ['mailto:hello@example.com', 'tel:+442079460000', 'https://wa.me/442079460000', 'https://www.instagram.com/ceila.test', '€24']) assert.ok(page.includes(part), part)
  assert.ok(!page.includes('snapchat'))
  is((await set({ contact: { email: '' } })).contact.phone, '+44 20 7946 0000')
  same((await set({ shipping: { price: 0 } })).shipping, { price: 0, note: 'Two days' })
  is((await set({ shipping: { price: null } })).shipping.price, null)
  same(await set({}), await set({ nix: 1, contact: { nix: 2 } }))
  for (const [field, body] of [
    ['contact.email', { contact: { email: 'hello' } }], ['contact.phone', { contact: { phone: '020 7946' } }], ['contact.whatsapp', { contact: { whatsapp: '+44 call me' } }],
    ['social.instagram', { social: { instagram: 'https://evil.test/ceila' } }], ['social.instagram', { social: { instagram: 'javascript:alert(1)//instagram.com/x' } }], ['social.x', { social: { x: 'https://x.com.evil.test/a' } }],
    ['social.x', { social: { x: 'https://a:b@x.com/a' } }], ['social.telegram', { social: { telegram: 'https://t.me/' } }], ['social.tiktok', { social: { tiktok: 'two words' } }],
    ['shipping.price', { shipping: { price: -1 } }], ['shipping.price', { shipping: { price: '5' } }], ['currency', { currency: 'XXZ' }],
  ]) bad(await s.call('PATCH', '/settings', body), 400, 'invalid', field)

  const beads = (await s.call('PATCH', '/beads', { bases: { necklace: 25 }, pieces: { pearl: 1.25 } })).body
  is(beads.bases.find((b) => b.id === 'necklace').price, 25); is(beads.pieces.find((b) => b.id === 'pearl').price, 1.25); is(beads.pieces.find((b) => b.id === 'glass').price, 1)
  bad(await s.call('PATCH', '/beads', { pieces: { pearl: -1, nix: 1 } }), 400, 'invalid', 'pieces.nix')
  is((await s.call('GET', '/products')).body.products.find((p) => p.slug === 'pearl-cherry-necklace').price, 25 + 26 * 1.25 + 8)
  assert.ok((await s.page('/make/')).includes('€1.25'))
})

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

test('whatever is typed comes out as text', async (t) => {
  const s = await open(t), evil = '</script><script>x()</script><img src=x onerror=x()>"\'', short = '"><script>x()</script>'
  const tag = (await s.call('POST', '/tags', { name: short })).body, cat = (await s.call('POST', '/categories', { name: short })).body
  const p = (await s.call('POST', '/products', { name: evil, categoryId: cat.id, price: 5, brief: evil, text: evil, made: evil, fits: evil, handmade: true, onHome: true, tagIds: [tag.id], photos: [{ id: (await s.upload(await picture().jpeg().toBuffer())).body.id }] })).body
  await s.call('PATCH', '/settings', { contact: { address: evil, hours: evil }, shipping: { note: evil } })
  await s.call('PATCH', '/categories/bag-charm', { name: `${short}2` })
  for (const url of ['/', '/shop/', '/make/', p.url, '/product/cherry-bag-charm/', '/nothing/']) {
    const html = await s.page(url)
    assert.ok(url === '/make/' || html.includes('&lt;script&gt;x()'), url)
    assert.ok(!/<script>x|<img src=x/.test(html), url)
  }
  const src = /src="(\/catalogue\/[^"]+)"/.exec(await s.page('/'))[1], script = await s.raw('GET', src)
  assert.ok(!script.text.includes('<')); assert.match(script.headers['content-type'], /javascript/); assert.match(script.headers['cache-control'], /immutable/)
  is(JSON.parse(script.text.slice('window.CEILA='.length)).products[0].name, evil)
  bad(await s.call('PATCH', '/settings', { contact: { email: '"><script>@x.com' } }), 400, 'invalid', 'contact.email')
})

test('saving shows at once, the store in every state answers', async (t) => {
  const s = await open(t)
  const first = await s.raw('GET', '/shop/')
  is((await s.raw('GET', '/shop/', { headers: { 'if-none-match': first.headers.etag } })).status, 304)
  await s.call('PATCH', '/products/1', { name: 'New name today' })
  const next = await s.raw('GET', '/shop/', { headers: { 'if-none-match': first.headers.etag } })
  is(next.status, 200); assert.ok(next.text.includes('New name today')); is(next.headers['cache-control'], 'no-cache')
  assert.ok(next.text.includes('content="noindex"'))
  // The handmade part outlives the two products it was built around.
  const all = (await s.call('GET', '/products')).body.products, by = (slug) => all.find((p) => p.slug === slug)
  for (const slug of ['lily-bag-charm', 'name-bracelet']) await s.call('DELETE', `/products/${by(slug).id}`)
  assert.ok((await s.page('/')).includes('hand-title'))
  for (const p of all.filter((p) => p.handmade)) await s.call('PATCH', `/products/${p.id}`, { hidden: true })
  assert.ok(!(await s.page('/')).includes('hand-title'))
  await s.call('PATCH', '/products/1', { soldOut: true })
  assert.match(await s.page('/product/cherry-bag-charm/'), /data-add disabled>Sold out/)
  for (const p of (await s.call('GET', '/products')).body.products) await s.call('DELETE', `/products/${p.id}`)
  for (const url of ['/', '/shop/', '/make/']) is((await s.raw('GET', url)).status, 200)
  assert.ok(!(await s.page('/')).includes('ready-title'))
})

test('addresses and headers', async (t) => {
  const s = await open(t)
  for (const [from, to] of [['/shop', '/shop/'], ['/shop?kind=home', '/shop/?kind=home'], ['/product/cherry-mug', '/product/cherry-mug/'], ['/index.html', '/'], ['/admin', '/admin/']]) { const r = await s.raw('GET', from); is(r.status, 301); is(r.headers.location, to) }
  for (const url of ['/nothing', '/product/nothing/', '/assets/', '/robots.txt', '/.git/config', '/server/app.js']) { const r = await s.raw('GET', url); is(r.status, 404, url); assert.match(r.text, /slipped off/) }
  const asset = /src="(\/assets\/[^"]+)"/.exec(await s.page('/'))[1]
  assert.match((await s.raw('GET', asset)).headers['cache-control'], /immutable/)
  is((await s.raw('GET', '/icon.svg')).headers['cache-control'], 'no-cache')
  for (const e of ['br', 'gzip']) is((await s.raw('GET', '/shop/', { headers: { 'accept-encoding': e } })).headers['content-encoding'], e)
  const css = await s.raw('GET', '/admin/shared/tokens.css')
  is(css.status, 200); assert.match(css.headers['content-security-policy'], /script-src 'self';.*frame-ancestors 'none'/); is(css.headers['cache-control'], 'no-store'); is(css.headers['x-robots-tag'], 'noindex')
  for (const f of ['hanken.woff2', 'hanken-ext.woff2', 'serif.woff2']) is((await s.raw('GET', `/admin/shared/${f}`)).status, 200)
  for (const u of ['/', '/api/admin/session', '/icon.svg', '/admin/shared/tokens.css']) is((await s.raw('GET', u)).headers['x-content-type-options'], 'nosniff')
  same((await s.raw('GET', '/healthz')).body, { ok: true })
})

test('restart keeps everything, the first stock comes once', async (t) => {
  const s = await open(t), { dir } = s
  for (const p of (await s.call('GET', '/products')).body.products) await s.call('DELETE', `/products/${p.id}`)
  await s.call('POST', '/tags', { name: 'Kept' })
  await s.close()
  const again = await open(t, { dir, owner: { username: 'other', password: 'something-else-9' } })
  is((await again.signIn(LOGIN)).status, 200) // the environment changes nothing after the first start
  const now = (await again.call('GET', '/products')).body
  is(now.products.length, 0); is(now.deleted.length, 13)
  is((await again.call('GET', '/tags')).body.tags[0].name, 'Kept')
  is(readdirSync(join(dir, 'backups')).length, 1)
})

test('clearing up: products after 30 days, loose photos after a day', async (t) => {
  const s = await open(t), { dir } = s
  const p = (await s.call('GET', '/products/1')).body, q = (await s.call('GET', '/products/2')).body
  const loose = (await s.upload(await picture().jpeg().toBuffer())).body, young = (await s.upload(await picture().jpeg().toBuffer())).body
  for (const x of [p, q]) await s.call('DELETE', `/products/${x.id}`)
  await s.close()
  const db = new DatabaseSync(join(dir, 'ceila.db')), ago = (d) => new Date(Date.now() - d * 864e5).toISOString()
  db.prepare('UPDATE products SET deleted_at = ? WHERE id = ?').run(ago(31), p.id)
  db.prepare('UPDATE products SET deleted_at = ? WHERE id = ?').run(ago(29), q.id)
  db.prepare('UPDATE photos SET loose_since = ? WHERE id = ?').run(ago(1.1), loose.id)
  db.close()
  const again = await open(t, { dir })
  same((await again.call('GET', '/products')).body.deleted.map((x) => x.id), [q.id])
  const there = (id) => existsSync(join(dir, 'photos', `${id}.webp`)) || existsSync(join(dir, 'photos', `${id}-600.webp`))
  same([p.photos[0].id, loose.id, young.id, q.photos[0].id].map(there), [false, false, true, true])
})
