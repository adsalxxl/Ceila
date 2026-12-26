import data from '../data/products.json' with { type: 'json' }

export const products = data.products
export const bySlug = Object.fromEntries(products.map((p) => [p.slug, p]))

const whole = new Intl.NumberFormat('en-US', { style: 'currency', currency: data.currency, maximumFractionDigits: 0 })
const cents = new Intl.NumberFormat('en-US', { style: 'currency', currency: data.currency })
export const money = (n) => (Number.isInteger(n) ? whole : cents).format(n)

// Real sizes of the photographs, so they are never shown wider than they are.
export const PHOTOS = {
  'cherry-bag-charm': [528, 888],
  'lily-bag-charm': [460, 682],
  'cherry-mug': [400, 491],
  'jewellery-box': [514, 383],
}

const stills = () => (typeof __STILLS__ === 'undefined' ? globalThis.__STILLS__ : __STILLS__) || { products: [], pieces: [] }
export const hasStill = (file) => stills().products.includes(file)
export const hasPiece = (file) => stills().pieces.includes(file)

/** All pictures of a product, the main one first: { src, width, height, photo } */
export function pictures(p) {
  const out = []
  if (p.image === 'render') {
    for (const n of [1, 2]) if (hasStill(`${p.slug}-${n}.webp`)) out.push({ src: `/products/${p.slug}-${n}.webp`, width: 1200, height: 1500 })
  }
  if (PHOTOS[p.slug]) out.push({ src: `/photos/${p.slug}.webp`, width: PHOTOS[p.slug][0], height: PHOTOS[p.slug][1], photo: true })
  return out
}
