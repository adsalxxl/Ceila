import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bad, clock, is, open, picture, same } from './help.js'

const catalogue = async (s) => JSON.parse((await s.raw('GET', '/catalogue/x.js')).text.slice('window.CEILA='.length))
const PLAIN = '/products/1', STRAND = '/products/7' // the cherry bag charm for 24, the name bracelet for 31

test('a sale: percentage or price, what fits and what does not', async (t) => {
  clock(t, '2027-01-28T10:00:00Z')
  const s = await open(t), sale = (path, sale) => s.call('PATCH', path, { sale })
  const a = (await sale(PLAIN, { kind: 'price', value: 18, until: '2027-01-31' })).body
  same([a.price, a.now, a.onSale, a.sale], [24, 18, true, { kind: 'price', value: 18, until: '2027-01-31' }])
  const b = (await sale(STRAND, { kind: 'percent', value: 15, until: null })).body
  same([b.price, b.now, b.onSale], [31, 26.35, true])
  for (const [path, body, field] of [
    [PLAIN, { kind: 'price', value: 24 }, 'sale'], [PLAIN, { kind: 'price', value: 30 }, 'sale'], [PLAIN, { kind: 'price', value: 0 }, 'sale'], [PLAIN, { kind: 'percent', value: 0 }, 'sale'], [PLAIN, { kind: 'percent', value: 100 }, 'sale'],
    [PLAIN, { kind: 'percent', value: 12.5 }, 'sale'], [PLAIN, { kind: 'half' }, 'sale'], [PLAIN, 'cheap', 'sale'], [PLAIN, { kind: 'percent', value: 10, until: '2027-02-30' }, 'sale'], [STRAND, { kind: 'price', value: 20 }, 'sale'],
  ]) bad(await sale(path, body), 400, 'invalid', field)
  is((await s.call('GET', PLAIN)).body.now, 18)
  // A price below the sale price, and a piece that becomes customisable
  bad(await s.call('PATCH', PLAIN, { price: 17 }), 400, 'invalid', 'price')
  bad(await s.call('PATCH', PLAIN, { customisable: true }), 400, 'invalid', 'sale')
  is((await s.call('PATCH', PLAIN, a)).status, 200) // a whole product sent back
  const copy = (await s.call('POST', `${PLAIN}/copy`)).body
  same([copy.sale, copy.now, copy.stock, copy.featured, copy.tagIds], [null, 24, null, false, []])
  is((await sale(PLAIN, null)).body.now, 24)
  const made = (await s.call('POST', '/products', { name: 'New', categoryId: 'home', price: 10, stock: 4, low: 1, keptIn: 'Drawer 2', sale: { kind: 'percent', value: 20 }, featured: true })).body
  same([made.now, made.stock, made.low, made.keptIn, made.featured, made.tagIds], [8, 4, 1, 'Drawer 2', true, ['on-sale']])
  is((await s.call('PATCH', `/products/${made.id}`, { stock: 90 })).body.stock, 4) // only under Stock
  for (const [field, v] of [['stock', -1], ['stock', 1.5], ['low', -1], ['keptIn', 'x'.repeat(61)], ['featured', 1]]) bad(await s.call('POST', '/products', { name: 'New', categoryId: 'home', price: 10, [field]: v }), 400, 'invalid', field)
})

test('a sale and its tag end at midnight in the shop’s time zone, without a restart', async (t) => {
  const at = clock(t, '2027-01-31T20:59:00Z')
  const s = await open(t)
  await s.call('PATCH', PLAIN, { sale: { kind: 'price', value: 18, until: '2027-01-31' } })
  await s.call('POST', '/news', { kind: 'bar', title: 'Last day', until: '2027-01-31' }); await s.call('POST', '/news', { kind: 'popup', title: 'From tomorrow', from: '2027-02-01' })
  const one = await catalogue(s), page = await s.raw('GET', '/shop/'), cherry = one.products[0]
  same([cherry.price, cherry.now, cherry.onSale, cherry.sale, cherry.tagIds, one.today], [24, 18, true, { kind: 'price', value: 18, until: '2027-01-31' }, ['on-sale'], '2027-01-31'])
  same(one.tags, [{ id: 'on-sale', name: 'On sale' }]); is(one.news.bar.title, 'Last day'); is(one.news.popup, null)
  assert.ok(page.text.includes('value="on-sale"'))
  at('2027-01-31T21:00:00Z')
  const next = await s.raw('GET', '/shop/', { headers: { 'if-none-match': page.headers.etag } }), two = await catalogue(s)
  is(next.status, 200); assert.ok(!next.text.includes('on-sale'))
  same([two.products[0].now, two.products[0].onSale, two.products[0].sale, two.tags, two.today], [24, false, null, [], '2027-02-01'])
  is(two.news.bar, null); is(two.news.popup.title, 'From tomorrow')
  same((await s.call('GET', PLAIN)).body.sale, { kind: 'price', value: 18, until: '2027-01-31' }) // she still sees what it was
  is((await s.call('PATCH', PLAIN, { price: 15 })).status, 200) // and it is in nobody's way
  // Another time zone, another midnight
  await s.call('PATCH', PLAIN, { price: 24 }); await s.call('PATCH', '/settings', { timeZone: 'America/New_York' })
  is((await s.call('GET', PLAIN)).body.onSale, true)
  bad(await s.call('PATCH', '/settings', { timeZone: 'Mars/Base' }), 400, 'invalid', 'timeZone')
})

test('"On sale" looks after itself', async (t) => {
  const s = await open(t), tags = async () => (await s.call('GET', '/tags')).body.tags
  const gift = (await s.call('POST', '/tags', { name: 'Gift' })).body.id
  same((await tags()).map((x) => x.id), [gift])
  for (const name of ['On sale', 'ON SALE', ' on  sale ', 'On-Sale', 'onsale']) bad(await s.call('POST', '/tags', { name }), 409, 'reserved', 'name')
  bad(await s.call('PATCH', `/tags/${gift}`, { name: 'On sale' }), 409, 'reserved', 'name')
  await s.call('PATCH', PLAIN, { sale: { kind: 'percent', value: 10 }, tagIds: [gift] }); await s.call('PATCH', '/products/2', { sale: { kind: 'percent', value: 10 }, hidden: true })
  same(await tags(), [{ id: 'on-sale', name: 'On sale', count: 1, auto: true }, { id: gift, name: 'Gift', count: 1 }])
  same((await s.call('GET', PLAIN)).body.tagIds, ['on-sale', gift]); same((await s.call('GET', '/products/2')).body.tagIds, [])
  bad(await s.call('PATCH', '/tags/on-sale', { name: 'Cheap' }), 409, 'reserved'); bad(await s.call('DELETE', '/tags/on-sale'), 409, 'reserved')
  same((await s.call('PATCH', '/products/3', { tagIds: ['on-sale', gift] })).body.tagIds, [gift]) // not given by hand
  assert.match(await s.page('/product/cherry-bag-charm/'), /href="\/shop\/\?tag=on-sale"/)
  await s.call('PATCH', PLAIN, { hidden: true })
  same((await tags()).map((x) => x.id), [gift])
})

test('the parts of the home page: any order, and only what is switched on', async (t) => {
  const s = await open(t), put = (parts) => s.call('PUT', '/home', { parts })
  const marks = { featured: 'class="strand"', ready: 'id="ready-title"', handmade: 'id="hand-title"', make: 'id="make-title"' }
  const seen = async () => { const html = await s.page('/'); return Object.entries(marks).map(([id, m]) => [id, html.indexOf(m)]).filter(([, at]) => at > 0).sort((a, b) => a[1] - b[1]).map(([id]) => id) }
  same(await seen(), ['ready', 'handmade', 'make']) // nothing is featured yet
  await s.call('PUT', '/home', { featured: [1, 2, 3] }); same(await seen(), ['featured', 'ready', 'handmade', 'make'])
  const mine = [['make', true], ['ready', true], ['featured', true], ['handmade', false]].map(([id, on]) => ({ id, on }))
  same((await put(mine)).body.parts, mine); same(await seen(), ['make', 'ready', 'featured'])
  same((await s.call('PUT', '/home', { featured: [2] })).body.parts, mine) // the rest stays
  const none = mine.map((p) => ({ ...p, on: false })); await put(none); same(await seen(), []); assert.ok((await s.page('/')).includes('data-hero'))
  for (const wrong of [[], mine.slice(1), [...mine.slice(1), mine[1]], [...mine, mine[0]], mine.map((p) => p.id), [{ id: 'x', on: true }, ...mine.slice(1)], [{ id: 'make', on: 1 }, ...mine.slice(1)], 'make', null]) bad(await put(wrong), 400, 'invalid', 'parts')
  same((await s.call('GET', '/home')).body.parts, none)
})

test('the home page: which pieces and in which order', async (t) => {
  const s = await open(t), first = (await s.call('GET', '/home')).body
  const parts = ['featured', 'ready', 'handmade', 'make'].map((id) => ({ id, on: true }))
  same(first, { featured: [], ready: [1, 3, 6, 8, 9, 10], parts })
  same((await s.call('PUT', '/home', { featured: [6, 2, 9], ready: [9, 1] })).body, { featured: [6, 2, 9], ready: [9, 1], parts })
  is((await s.call('GET', '/products/2')).body.featured, true); is((await s.call('GET', '/products/3')).body.onHome, false)
  const c = await catalogue(s); same([c.featured, c.ready], [['heart-necklace', 'lily-bag-charm', 'cherry-earrings'], ['cherry-earrings', 'cherry-bag-charm']])
  await s.call('PATCH', '/products/12', { featured: true, onHome: true }); await s.call('PATCH', '/products/2', { featured: false }); await s.call('PATCH', '/products/6', { hidden: true })
  same((await s.call('GET', '/home')).body, { featured: [6, 9, 12], ready: [9, 1, 12], parts })
  same((await catalogue(s)).featured, ['cherry-earrings', 'cherry-mug'])
  same((await s.call('PUT', '/home', { featured: [] })).body, { featured: [], ready: [9, 1, 12], parts })
  for (const [k, ids] of [['featured', Array.from({ length: 13 }, (_, n) => n + 1)], ['ready', [1, 2, 3, 4, 5, 6, 7]], ['featured', [1, 1]], ['ready', [999]], ['featured', ['1']]]) bad(await s.call('PUT', '/home', { [k]: ids }), 400, 'invalid', k)
  await s.call('PUT', '/home', { featured: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] })
  bad(await s.call('PATCH', '/products/13', { featured: true }), 400, 'invalid', 'featured')
})

test('coupons: made, changed, their states', async (t) => {
  clock(t, '2027-03-10T10:00:00Z')
  const s = await open(t), add = async (b) => (await s.call('POST', '/coupons', b))
  const a = (await add({ code: ' spring 10 ', kind: 'percent', value: 10 })).body
  same(a, { id: a.id, code: 'SPRING10', kind: 'percent', value: 10, from: null, until: null, least: null, times: null, on: true, note: '', used: 0, state: 'runs' })
  bad(await add({ code: 'Spring10', kind: 'amount', value: 5 }), 409, 'exists', 'code')
  const state = async (b) => (await add({ code: `C${Math.random().toString(36).slice(2, 10)}`, kind: 'amount', value: 2.5, ...b })).body.state
  is(await state({ until: '2027-03-10' }), 'runs'); is(await state({ until: '2027-03-09' }), 'over'); is(await state({ from: '2027-03-11' }), 'waits'); is(await state({ on: false }), 'off')
  is((await add({ code: 'هدية', kind: 'free-shipping' })).body.value, 0)
  for (const [field, b] of [['code', { code: 'ab' }], ['code', { code: '<b>x</b>' }], ['kind', { kind: 'gift' }], ['value', { value: 0 }], ['value', { value: 101 }], ['value', { value: undefined }], ['value', { kind: 'amount', value: -1 }], ['until', { from: '2027-03-10', until: '2027-03-01' }], ['times', { times: 0 }], ['least', { least: '30' }]]) bad(await add({ code: 'FINE', kind: 'percent', value: 5, ...b }), 400, 'invalid', field)
  is((await s.call('GET', '/coupons')).body.coupons.length, 6)
  const b = (await s.call('PATCH', `/coupons/${a.id}`, { on: false, least: 30 })).body; same([b.on, b.least, b.state, b.value], [false, 30, 'off', 10])
  bad(await s.call('PATCH', `/coupons/${a.id}`, { kind: 'amount' }), 400, 'invalid', 'value')
  is((await s.call('PATCH', `/coupons/${a.id}`, { kind: 'amount', value: 7.5 })).body.value, 7.5)
  is((await s.call('PATCH', `/coupons/${a.id}`, b)).status, 200)
  is((await s.call('DELETE', `/coupons/${a.id}`)).status, 204); bad(await s.call('DELETE', `/coupons/${a.id}`), 404, 'not_found'); bad(await s.call('PATCH', '/coupons/x', {}), 404, 'not_found')
})

test('news: the newest that runs, its photo stays, its coupon only while it works', async (t) => {
  const at = clock(t, '2027-03-10T10:00:00Z')
  const s = await open(t), news = async () => (await catalogue(s)).news
  same(await news(), { bar: null, popup: null })
  const photoId = (await s.upload(await picture().jpeg().toBuffer())).body.id
  await s.call('POST', '/coupons', { code: 'HELLO', kind: 'percent', value: 10, until: '2027-03-12' })
  const p = (await s.call('POST', '/news', { kind: 'popup', title: 'Hello <b>', text: 'One\ntwo', button: { text: 'Shop', link: '/shop/?tag=1' }, coupon: 'hello', photoId, look: 'blush' })).body
  is(p.state, 'runs'); is(p.photo.id, photoId)
  await s.call('POST', '/news', { kind: 'bar', text: 'Older' }); const bar = (await s.call('POST', '/news', { kind: 'bar', text: 'Newer', button: { text: 'Write', link: 'wa.me/447700900000' } })).body
  const one = await news()
  same([one.popup.title, one.popup.coupon, one.popup.photo.id, one.popup.look, one.popup.button], ['Hello <b>', 'HELLO', photoId, 'blush', { text: 'Shop', link: '/shop/?tag=1' }])
  same([one.bar.text, one.bar.button.link], ['Newer', 'https://wa.me/447700900000'])
  await s.call('PATCH', `/news/${bar.id}`, { on: false }); is((await news()).bar.text, 'Older')
  // A photo in the news belongs to it: no product takes it, and clearing up leaves it alone.
  bad(await s.call('PATCH', '/products/1', { photos: [{ id: photoId }] }), 400, 'invalid', 'photos')
  bad(await s.call('POST', '/news', { kind: 'bar', text: 'x', photoId }), 400, 'invalid', 'photoId')
  at('2027-05-10T10:00:00Z')
  await s.close(); const again = await open(t, { dir: s.dir })
  is((await again.raw('GET', p.photo.url)).status, 200)
  const two = JSON.parse((await again.raw('GET', '/catalogue/x.js')).text.slice(13)).news; is(two.popup.title, 'Hello <b>'); is(two.popup.coupon, null)
  for (const [field, b] of [['title', { kind: 'popup', title: '' }], ['text', { kind: 'bar' }], ['kind', { kind: 'x', text: 'a' }], ['look', { kind: 'bar', text: 'a', look: 'neon' }], ['button.link', { kind: 'bar', text: 'a', button: { text: 'Go' } }], ['button.text', { kind: 'bar', text: 'a', button: { link: '/shop/' } }],
    ...['javascript:alert(1)', '//evil.test', '/\\evil.test', 'http://x.test', 'data:text/html,x', 'https://a:b@x.test', '/a b'].map((link) => ['button.link', { kind: 'bar', text: 'a', button: { text: 'Go', link } }])]) bad(await again.call('POST', '/news', b), 400, 'invalid', field)
  is((await again.call('DELETE', `/news/${p.id}`)).status, 204); is((await again.call('GET', '/news')).body.news.length, 2)
  at('2027-06-10T10:00:00Z')
  await again.close(); const last = await open(t, { dir: s.dir }); is((await last.raw('GET', p.photo.url)).status, 404)
})
