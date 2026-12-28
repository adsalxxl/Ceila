// Shops an owner could have made, for scripts/check-pages.mjs and for looking at them. All names, numbers and addresses are invented.
//   node scripts/shops.mjs busy [port]     starts that shop and says where it is; Ctrl+C ends it and takes everything with it
import { starter, withName, recoloured, encode, withPiece, isLetter } from '../src/lib/design.js'
import { addDays, dayIn } from '../server/days.js'

const LONG = 'Pearl and cherry charm with an unusually long name for the very smallest of phones'.slice(0, 80)
const find = async (call) => { const { products } = await call('GET', '/products'); return (slug) => products.find((p) => p.slug === slug) }

export const SHOPS = {
  async dressed(call) {
    const by = await find(call), tag = async (name) => (await call('POST', '/tags', { name })).id
    const gift = await tag('Gift'), cherry = await tag('Cherry'), arabic = await tag('هدية')
    await tag('Never used')
    const set = (slug, body) => call('PATCH', `/products/${by(slug).id}`, body)
    await set('cherry-bag-charm', { tagIds: [gift, cherry, arabic] })
    await set('heart-necklace', { tagIds: [gift], soldOut: true })
    await set('cherry-earrings', { tagIds: [gift, cherry] })
    await set('name-bracelet', { soldOut: true })
    await set('cherry-mug', { hidden: true })
    await call('PATCH', '/beads', { pieces: { pearl: 2 } })
    await call('PATCH', '/settings', {
      contact: { email: 'hello@example.com', phone: '+44 20 7946 0000', whatsapp: '+44 7700 900000', address: '1 Example Street\nLondon', hours: 'Monday to Friday, 9 to 5' },
      social: Object.fromEntries(['instagram', 'facebook', 'tiktok', 'snapchat', 'pinterest', 'youtube', 'x', 'telegram'].map((n) => [n, 'example'])),
      shipping: { price: 4.5, note: 'Two to four days' },
    })
  },
  async empty(call) {
    for (const p of (await call('GET', '/products')).products) await call('DELETE', `/products/${p.id}`)
  },
  /** One product without a photo, with an Arabic name. */
  async single(call) {
    await SHOPS.empty(call)
    await call('POST', '/products', { name: 'سوار لؤلؤ مع حبات زجاجية حمراء', categoryId: 'bracelet', price: 24.5, brief: 'وصف قصير', onHome: true, handmade: true })
  },
  /** Arabic, and Arabic mixed with English, wherever the owner can write. */
  async arabic(call) {
    const by = await find(call), id = async (path, name) => (await call('POST', path, { name })).id
    const rings = await id('/categories', 'خواتم وأساور'), gift = await id('/tags', 'هديّة'), mixed = await id('/tags', 'New جديد')
    await call('PATCH', '/categories/necklace', { name: 'قلادات Necklaces' })
    await call('PATCH', `/products/${by('cherry-bag-charm').id}`, { name: 'تعليقة كرز زُجاجيّة للحقيبة', brief: 'حبّتا كرز من الزجاج وورقة ذهبية اللون.', text: 'حبّتا كرز من الزجاج مع ورقة ذهبية اللون، على مشبك يُناسب معظم أحزمة الحقائب.\n\nالطول ١٢ سم تقريبًا (12 cm).', made: 'زجاج، ومعدن ذهبي اللون', fits: 'معظم الحقائب', categoryId: rings, tagIds: [gift, mixed], handmade: true })
    await call('PATCH', `/products/${by('heart-necklace').id}`, { name: 'Glass heart قلادة القلب', brief: 'A heart on a chain, قلب أحمر.', text: 'A cherry-red glass heart. قلادة بقلب زجاجي أحمر، 45 cm.', made: 'Glass, زجاج', fits: 'هدية لصديقة, or for you', tagIds: [gift] })
    await call('PATCH', `/products/${by('name-bracelet').id}`, { name: 'سوار باسمكِ', tagIds: [mixed] })
    await call('PATCH', `/products/${by('bow-bag-charm').id}`, { name: 'תליון פפיון עם פנינים', brief: 'פפיון זהוב עם חרוזי פנינה.' })
    await call('PATCH', '/settings', { contact: { whatsapp: '+44 7700 900000', address: 'شارع المثال ١٢، الطابق 3\nدمشق', hours: 'السبت – الخميس، 9:00 to 17:00' }, shipping: { price: 4.5, note: 'التوصيل خلال ٢ إلى ٤ أيام (2 to 4 days).' } })
  },
  async many(call) {
    const { products } = await call('GET', '/products')
    const more = []
    for (const name of ['Hair clips', 'Rings', 'Anklets', 'Key rings', 'Brooches and pins for coats']) more.push((await call('POST', '/categories', { name })).id)
    const tags = []
    for (let n = 1; n <= 12; n++) tags.push((await call('POST', '/tags', { name: `Tag number ${n}` })).id)
    for (let n = 0; n < 47; n++) {
      const { id } = await call('POST', `/products/${products[n % 13].id}/copy`)
      await call('PATCH', `/products/${id}`, { name: n % 9 ? `Piece ${n + 1}` : LONG, hidden: false, customisable: false, price: 10 + n / 4, categoryId: more[n % 5], tagIds: [tags[n % 12]], onHome: n > 44, ...(n % 7 ? {} : { photos: [] }) })
    }
    await call('PATCH', '/settings', { shipping: { price: 0 } })
  },
  /** For round 3: a product with eight photos of every shape, four pieces on the strand, a bar, and links with words and without. */
  async album(call, { photo }) {
    const by = await find(call), photos = []
    for (const [n, [w, h]] of [[1600, 1200], [900, 1600], [1600, 900], [1200, 1200], [1000, 1500], [2000, 700], [1200, 900], [700, 1500]].entries()) photos.push({ id: (await photo(w, h, `hsl(${n * 40}, 45%, ${45 + n * 4}%)`)).id })
    await call('PATCH', `/products/${by('cherry-bag-charm').id}`, { photos })
    await call('PUT', '/home', { featured: ['cherry-bag-charm', 'name-bracelet', 'lily-bag-charm', 'heart-necklace'].map((s) => by(s).id) })
    await call('POST', '/news', { kind: 'bar', title: 'Free gift wrap this week', button: { text: 'To the shop', link: '/shop/' }, look: 'cherry' })
    await call('PATCH', '/settings', { contact: { email: 'hello@example.com', phone: '+44 20 7946 0000' }, social: { instagram: 'example', facebook: { url: 'example', says: true, text: 'صفحتنا على فيسبوك' }, tiktok: { url: 'example', icon: false, says: true, text: '@example' }, youtube: 'example' } })
  },
  /** Open for orders, with everything round 2 brought: 90 days of sales and visits, orders in every state, sales, coupons, news, stock. */
  async busy(call, { send, sql }) {
    const by = await find(call), id = (slug) => by(slug).id, today = dayIn('Asia/Damascus'), day = (n) => addDays(today, n)
    let seed = 7
    const rnd = (n) => { seed = (seed * 16807) % 2147483647; return seed % n } // the same shop every time
    const tag = async (name) => (await call('POST', '/tags', { name })).id
    const gift = await tag('Gift'), cherry = await tag('Cherry')
    const set = (slug, body) => call('PATCH', `/products/${id(slug)}`, body), count = (slug, n) => call('POST', '/stock', { productId: id(slug), count: n, why: 'counted' })
    await call('PATCH', '/settings', {
      contact: { email: 'hello@example.com', phone: '+44 20 7946 0000', whatsapp: '+44 7700 900000', address: '1 Example Street\nLondon', hours: 'Monday to Friday, 9 to 5' }, social: { instagram: 'example' },
      shipping: { price: 4.5, note: 'Two to four days' }, orders: { open: true, says: 'We will call or write to you to arrange payment and delivery.' },
    })
    await set('cherry-bag-charm', { sale: { kind: 'price', value: 18, until: day(6) }, tagIds: [gift, cherry], keptIn: 'Drawer 1', featured: true })
    await set('name-bracelet', { sale: { kind: 'percent', value: 15, until: null }, featured: true, tagIds: [gift] })
    await set('pearl-bow-earrings', { sale: { kind: 'percent', value: 25, until: day(0) }, keptIn: 'Box B', low: 3 })
    await set('jewellery-box', { sale: { kind: 'price', value: 30, until: day(-3) }, featured: true, keptIn: 'Top shelf' })
    for (const slug of ['heart-necklace', 'pearl-cherry-necklace', 'lily-bag-charm']) await set(slug, { featured: true })
    await set('cherry-earrings', { keptIn: 'Box B', tagIds: [cherry] })
    for (const [slug, n] of Object.entries(Object.fromEntries(['cherry-bag-charm', 'heart-necklace', 'bow-bag-charm', 'pearl-bow-earrings', 'cherry-earrings', 'cherry-mug', 'jewellery-box', 'glass-bead-bracelet'].map((slug) => [slug, 200])))) await count(slug, n)
    await call('POST', '/stock', { productId: id('cherry-mug'), change: -1, why: 'broken' })
    await call('POST', '/coupons', { code: 'SPRING10', kind: 'percent', value: 10, until: day(20), note: 'For the market in spring' })
    await call('POST', '/coupons', { code: 'WELCOME', kind: 'amount', value: 5, least: 30, times: 50, note: 'On the card in every parcel' })
    await call('POST', '/coupons', { code: 'FREESHIP', kind: 'free-shipping', from: day(5), until: day(12) })
    await call('POST', '/coupons', { code: 'LASTYEAR', kind: 'percent', value: 20, until: day(-30) })
    await call('POST', '/news', { kind: 'bar', title: 'Free gift wrap this week', text: 'Tell us in the note.', button: { text: 'To the shop', link: '/shop/' }, until: day(6), look: 'cherry' })
    await call('POST', '/news', { kind: 'popup', title: 'A little something for you', text: 'Take 10% off your first strand.\nThe code works in the bag.', coupon: 'SPRING10', button: { text: 'Make yours', link: '/make/' }, until: day(20), look: 'blush' })
    await call('POST', '/news', { kind: 'bar', title: 'Closed for the holidays', from: day(30), until: day(37), look: 'blush' })

    // Strands with a name on them, as a shopper would make them
    const strand = (base, name, { colour, charm } = {}) => {
      let d = withName(starter(base), name).design
      if (colour) d = recoloured(d, d.pieces.findIndex(isLetter), colour)
      return encode(charm ? withPiece(d, charm)?.design || d : d)
    }
    const NAMES = ['LAYLA', 'NOUR', 'MAYA', 'SARA', 'LINA', 'HALA', 'DIMA', 'RAMA', 'YARA', 'EMMA'], PLAIN = ['cherry-bag-charm', 'heart-necklace', 'cherry-earrings', 'bow-bag-charm', 'cherry-mug', 'glass-bead-bracelet', 'pearl-bow-earrings', 'jewellery-box']
    // Sales of the past 170 days, written down by the owner; more towards today
    for (let n = 170; n > 0; n--) {
      if (rnd(170) > 200 - n && rnd(3)) continue
      const lines = []
      for (let k = 0; k <= rnd(2); k++) lines.push(rnd(4) ? { productId: id(PLAIN[Math.min(rnd(8), rnd(8))]), qty: 1 + +!rnd(5) } : { productId: id('name-bracelet'), design: strand('bracelet', NAMES[rnd(10)]), qty: 1 })
      const uncounted = lines.map((l) => ({ ...l, price: undefined }))
      try { await call('POST', '/orders', { lines: uncounted, name: rnd(3) ? '' : 'At the market', day: day(-n), state: 'done', paid: true }) } catch (e) { if (!/no_stock/.test(e.message)) throw e }
    }
    await call('POST', '/orders', { lines: [{ text: 'Brooch from the old collection', qty: 1, price: 15 }], name: 'At the market', day: day(-2) })
    // The beads were counted yesterday
    for (const [part, n] of Object.entries({ 'pearl:white': 900, 'pearl:blush': 200, 'glass:cherry': 240, 'glass:blush': 180, 'spacer:gold': 60, 'heart:cherry': 40, 'cherry:cherry': 12, 'bow:gold': 9, 'star:gold': 4 })) await call('POST', '/stock', { part, count: n, why: 'counted', keptIn: part.startsWith('pearl') ? 'Tin 1' : 'Tin 2', low: 20 })
    for (const l of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') await call('POST', '/stock', { part: `letter:white:${l}`, count: 6 + rnd(14), why: 'counted', keptIn: 'Letter case', low: 4 })
    await call('POST', '/stock', { part: 'pearl:white', change: 300, why: 'came' })
    // Orders from the store, each from an address of its own, then moved to their days
    const people = [
      ['Layla Example', '+44 7700 900101', '2 Example Street\nLondon', 'Please wrap it, it is a present.', [{ slug: 'name-bracelet', design: strand('bracelet', 'LAYLA'), qty: 1 }, { slug: 'cherry-bag-charm', qty: 1 }], 'SPRING10', 0, null],
      ['سارة مثال', '+963 900 000 102', 'شارع المثال ١٢، الطابق ٣\nدمشق', 'أرجو الاتصال مساءً', [{ design: strand('necklace', 'SARA', { colour: 'blush' }), qty: 1 }], null, 0, null],
      ['Nour Example', '+44 7700 900103', '4 Example Street\nLeeds', '', [{ slug: 'heart-necklace', qty: 2 }, { slug: 'cherry-earrings', qty: 1 }], 'WELCOME', 0, null],
      ['Maya Example', '+44 7700 900104', '5 Example Street\nYork', '', [{ slug: 'name-bag-charm', design: strand('bag-charm', 'MAYA', { charm: 'star' }), qty: 6 }], null, 1, 'making'],
      ['Dima Example', '+44 7700 900105', '6 Example Street\nBath', 'Black ribbon if you have it', [{ slug: 'pearl-phone-strap', design: strand('phone-strap', 'DIMA'), qty: 1 }, { slug: 'pearl-bow-earrings', qty: 1 }], 'SPRING10', 2, 'making'],
      ['Rama Example', '+44 7700 900106', '7 Example Street\nLondon', '', [{ slug: 'cherry-mug', qty: 2 }], null, 4, 'sent'],
      ['Emma Example', '+44 7700 900107', '8 Example Street\nHull', '', [{ slug: 'pearl-cherry-necklace', design: strand('necklace', 'EMMA'), qty: 1 }], 'SPRING10', 9, 'done'],
      ['Hala Example', '+44 7700 900108', '9 Example Street\nDerby', '', [{ slug: 'glass-bead-bracelet', qty: 1 }], null, 12, 'cancelled'],
      ['Lina Example', '+44 7700 900109', '10 Example Street\nLondon', '', [{ design: strand('bracelet', 'LINA'), qty: 2 }, { slug: 'cherry-bag-charm', qty: 1 }], 'WELCOME', 20, 'done'],
      ['Yara Example', '+44 7700 900110', '11 Example Street\nLondon', '', [{ slug: 'cherry-earrings', qty: 1 }], null, 41, 'done'],
    ]
    for (const [n, [name, phone, address, note, lines, coupon, ago, state]] of people.entries()) {
      const from = `198.51.100.${n + 1}`, { total } = await send('/check', { lines, coupon }, from)
      const { number } = await send('/orders', { lines, coupon, name, email: `shopper.${n + 1}@example.com`, phone, address, note, total, key: `an-order-for-the-checks-${n}` }, from)
      if (state) await call('PATCH', `/orders/${number}`, { state, ...(state === 'done' || state === 'sent' ? { paid: true } : {}), ...(n === 3 ? { ownNote: 'Star beads are on their way' } : {}) })
      if (ago) sql('UPDATE orders SET day = ?, at = ? WHERE number = ?', day(-ago), `${day(-ago)}T1${n % 10}:24:00.000Z`, number)
    }
    // Counted this morning: the bow is nearly gone, the mug quite, the glass bracelet is down to its last pieces
    for (const [slug, n] of Object.entries({ 'cherry-bag-charm': 11, 'heart-necklace': 8, 'bow-bag-charm': 1, 'pearl-bow-earrings': 3, 'cherry-earrings': 14, 'cherry-mug': 0, 'jewellery-box': 5, 'glass-bead-bracelet': 3 })) await count(slug, n)
    // Visits: a year of them, weekends are busier
    for (let n = 400; n >= 0; n--) {
      const d = day(-n), visits = Math.round((14 + (400 - n) / 9 + rnd(18)) * ([0, 6].includes(new Date(d).getUTCDay()) ? 1.5 : 1))
      const rows = [['*', visits], ['/', Math.round(visits * 0.8)], ['/shop/', Math.round(visits * 0.6)], ['/make/', Math.round(visits * 0.25)], ...(n < 100 ? [...PLAIN, 'name-bracelet', 'pearl-cherry-necklace'].map((slug, k) => [`product/${id(slug)}`, 1 + rnd(12 - k)]) : [])]
      sql(`INSERT INTO views (day, page, n) VALUES ${rows.map(() => '(?, ?, ?)')} ON CONFLICT DO UPDATE SET n = excluded.n`, ...rows.flatMap(([page, k]) => [d, page, k]))
    }
  },
}

if (import.meta.main) {
  const [name = 'busy', port = 0] = process.argv.slice(2)
  if (!Object.hasOwn(SHOPS, name)) { console.error(`There is no shop "${name}". Take one of: ${Object.keys(SHOPS).join(', ')}`); process.exit(1) }
  const { serve } = await import('./serve.mjs'), { base, owner, close } = await serve(SHOPS[name], { port: Number(port) })
  console.log(`${base}  ${base}/admin/  user ${owner.username}, password ${owner.password}`)
  for (const s of ['SIGINT', 'SIGTERM']) process.once(s, async () => { await close(); process.exit(0) })
}
