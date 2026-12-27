// Every rule about money, once: the server asks here, and the store and the admin show the same (the server's word counts).
// All amounts are whole hundredths, days are "2027-01-31" in the shop's time zone. Pure.

export const cents = (n) => Math.round(n * 100)
/** v percent of an amount, half up. */
const share = (amount, v) => Math.floor((amount * v + 50) / 100)

/** sale: { kind: 'percent' | 'price', value, until } or null; value in percent or hundredths. It runs through its last day. */
export const saleRuns = (sale, price, today) => !!sale && (!sale.until || today <= sale.until) && withSale(price, sale) < price
/** What one piece costs with a sale that runs. A price is a price: rounded per piece, so that it times the number is the sum. */
export const withSale = (price, sale) => (!sale ? price : sale.kind === 'percent' ? share(price, 100 - sale.value) : Math.min(price, sale.value))

/** What a coupon takes off: { kind: 'percent' | 'amount' | 'free-shipping', value }. shipping: the price of it, or null when not decided. */
export function couponOff(coupon, goods, shipping) {
  if (!coupon) return 0
  if (coupon.kind === 'free-shipping') return shipping || 0
  return Math.min(goods, coupon.kind === 'percent' ? share(goods, coupon.value) : coupon.value)
}
/** lines: [{ price, qty }] with today's prices. Shipping counts once, and only when there is something to ship. */
export function sums(lines, { coupon = null, shipping = null } = {}) {
  const goods = lines.reduce((n, l) => n + l.price * l.qty, 0)
  const ship = !goods && !lines.length ? null : shipping
  const off = couponOff(coupon, goods, ship)
  return { goods, off, shipping: ship, total: goods - off + (ship || 0) }
}
