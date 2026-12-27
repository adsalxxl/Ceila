import { test } from 'node:test'
import { cents, couponOff, saleRuns, sums, withSale } from '../src/lib/prices.js'
import { addDays, dayIn, isDay } from '../server/days.js'
import { is, same } from './help.js'

test('money: whole hundredths, half up, never below nothing', () => {
  is(cents(24.555), 2456); is(cents(0.1 + 0.2), 30)
  is(withSale(2400, null), 2400); is(withSale(3550, { kind: 'percent', value: 15 }), 3018); is(withSale(2499, { kind: 'percent', value: 50 }), 1250); is(withSale(1, { kind: 'percent', value: 99 }), 0)
  is(withSale(2400, { kind: 'price', value: 1800 }), 1800); is(withSale(1500, { kind: 'price', value: 1800 }), 1500)
  const sale = { kind: 'percent', value: 10, until: '2027-01-31' }
  is(saleRuns(sale, 2400, '2027-01-31'), true); is(saleRuns(sale, 2400, '2027-02-01'), false); is(saleRuns({ ...sale, until: null }, 2400, '2099-01-01'), true)
  is(saleRuns({ kind: 'price', value: 2400, until: null }, 2400, '2027-01-01'), false); is(saleRuns(null, 2400, '2027-01-01'), false)
  is(couponOff({ kind: 'percent', value: 10 }, 4818, 450), 482); is(couponOff({ kind: 'amount', value: 9000 }, 4818, 450), 4818); is(couponOff({ kind: 'percent', value: 100 }, 4818, 450), 4818)
  is(couponOff({ kind: 'free-shipping' }, 4818, 450), 450); is(couponOff({ kind: 'free-shipping' }, 4818, null), 0); is(couponOff(null, 4818, 450), 0)
  same(sums([{ price: 1800, qty: 2 }, { price: 3018, qty: 1 }], { coupon: { kind: 'percent', value: 10 }, shipping: 450 }), { goods: 6618, off: 662, shipping: 450, total: 6406 })
  same(sums([{ price: 1800, qty: 1 }], { coupon: { kind: 'amount', value: 5000 }, shipping: 450 }), { goods: 1800, off: 1800, shipping: 450, total: 450 })
  same(sums([{ price: 1800, qty: 1 }], { coupon: { kind: 'free-shipping' }, shipping: 450 }), { goods: 1800, off: 450, shipping: 450, total: 1800 })
  same(sums([{ price: 1800, qty: 1 }]), { goods: 1800, off: 0, shipping: null, total: 1800 })
  same(sums([], { shipping: 450 }), { goods: 0, off: 0, shipping: null, total: 0 })
})

test('days are those of the shop', () => {
  is(dayIn('Asia/Damascus', new Date('2027-01-31T20:59:59Z')), '2027-01-31'); is(dayIn('Asia/Damascus', new Date('2027-01-31T21:00:00Z')), '2027-02-01')
  is(dayIn('America/New_York', new Date('2027-01-31T21:00:00Z')), '2027-01-31')
  is(addDays('2027-02-28', 1), '2027-03-01'); is(addDays('2027-01-01', -1), '2026-12-31')
  for (const [v, ok] of [['2027-01-31', true], ['2027-02-29', false], ['2028-02-29', true], ['2027-1-1', false], ['31.01.2027', false], [null, false], [20270131, false]]) is(isDay(v), ok, String(v))
})
