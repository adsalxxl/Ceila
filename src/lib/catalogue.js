import data from '../data/products.json' with { type: 'json' }

export const products = data.products
export const bySlug = Object.fromEntries(products.map((p) => [p.slug, p]))

const whole = new Intl.NumberFormat('en-US', { style: 'currency', currency: data.currency, maximumFractionDigits: 0 })
const cents = new Intl.NumberFormat('en-US', { style: 'currency', currency: data.currency })
export const money = (n) => (Number.isInteger(n) ? whole : cents).format(n)

// Which photographs exist: written by vite.config.js from public/studio/products.
const stills = () => (typeof __STILLS__ === 'undefined' ? globalThis.__STILLS__ : __STILLS__) || []

/** A photograph on the table, 4:5: { src, small (600 wide), width, height }, or null while it is not taken yet. */
export const shot = (name, small = false) => (stills().includes(`${name}.webp`) ? { src: `/studio/products/${name}.webp`, small: `/studio/small/${name}.webp`, width: small ? 800 : 1200, height: small ? 1000 : 1500 } : null)
/** All pictures of a product, the main one first. */
export const pictures = (p) => [1, 2].map((n) => shot(`${p.slug}-${n}`, p.image === 'photo')).filter(Boolean)
