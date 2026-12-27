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
