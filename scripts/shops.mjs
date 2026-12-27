// Shops an owner could have made, for scripts/check-pages.mjs. All names and numbers are invented.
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
}
