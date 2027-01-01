// What the store itself asks: the price of a bag, an order, and "somebody looked at this page". docs/round-2.md, under /api/shop.
import { originOf } from './api.js'
import { addressOf, tries } from './auth.js'
import * as check from './check.js'
import { countryFor } from './phone.js'
import { Problem } from './problem.js'

const MINUTE = 60e3, HOUR = 60 * MINUTE
// Many people can share one address (a mobile network, an office), so each limit leaves room for some of them.
const LIMITS = {
  check: { span: 15 * MINUTE, each: 600, all: 20000 },
  send: { span: 15 * MINUTE, each: 30, all: 1000 }, // tries, also those with a mistake in the form
  guess: { span: HOUR, each: 20, all: 1000 }, // different codes that do not work
  seen: { span: 10 * MINUTE, each: 300, all: 30000 },
}
/** Orders per day: from one address, and of those how many may hold pieces while they are open; and from everywhere together, so that no flood fills the disk. */
export const ORDERS = { each: 30, holding: 5, all: 500 }
const ROBOT = /bot|crawl|spider|slurp|preview|externalhit|headless|lighthouse|monitor|scan|curl|wget|python|java\/|go-http|node|axios|okhttp/i
const wait = (minutes) => `That was a lot at once. Wait ${minutes === 1 ? 'a minute' : `${minutes} minutes`} and try again.`

export async function shopApi(app, { shop, mail, sessions, trustCf, follow, changed }) {
  const limit = Object.fromEntries(Object.entries(LIMITS).map(([k, l]) => [k, tries({ ...l, says: wait })]))
  // Who ordered how much today is only kept in memory, by address, and gone with the day.
  let day = '', senders = new Map(), guessed = new Map()
  const today = () => { const now = shop.today(); if (now !== day) { day = now; senders = new Map() } return now }

  app.addHook('onRequest', async (req, reply) => {
    reply.header('cache-control', 'no-store')
    if (req.is404) return
    if (!originOf(req)) throw new Problem(403, 'wrong_origin', 'This request did not come from the shop.')
    if ((req.headers['content-type'] || '').split(';')[0].trim().toLowerCase() !== 'application/json') throw new Problem(415, 'wrong_type', 'The request has to be application/json.')
  })
  const from = (req) => [addressOf(req, trustCf), '*']

  /** Looks up a code for this visitor. After too many wrong ones the right one is not told either; the same wrong one again is no new guess. */
  const couponFor = (names) => (code) => {
    if (limit.guess.wait(names)) throw 'Too many codes were tried. Wait an hour, or order without one.'
    const coupon = shop.runningCoupon(code), key = `${names[0]} ${code}`
    if (coupon) return coupon
    if (guessed.size > 5000 || guessed.get('since') < Date.now() - HOUR) guessed = new Map()
    if (!guessed.size) guessed.set('since', Date.now())
    if (!guessed.has(key)) { guessed.set(key, true); limit.guess.take(names) }
    throw 'This code does not work. Look at the letters once more, or the coupon has ended.'
  }

  const small = { bodyLimit: 32 * 1024 }
  app.post('/check', small, async (req) => {
    const names = from(req)
    limit.check.take(names)
    const { lines, coupon, pickup } = check.bag(req.body)
    return shop.quote(lines, coupon, couponFor(names), pickup)
  })

  /** Which country the phone field starts with. Its own small answer, because the pages are the same for everybody. */
  app.post('/country', small, async (req) => {
    limit.seen.take(from(req))
    const { contact } = shop.settings()
    return { country: countryFor(trustCf ? req.headers['cf-ipcountry'] : undefined, [contact.phone, contact.whatsapp]) }
  })

  app.post('/orders', small, async (req, reply) => {
    const names = from(req)
    limit.send.take(names)
    const order = check.shopperOrder(req.body), had = shop.answered(order.key)
    if (had) return reply.code(201).send(had)
    if (!shop.settings().orders.open) throw new Problem(409, 'closed', 'Orders are not open yet. Your bag stays as it is.')
    const now = today(), mine = senders.get(names[0]) || []
    if (mine.length >= ORDERS.each || shop.storeOrders(now) >= ORDERS.all) throw new Problem(429, 'too_many', 'We cannot take more orders here today. Write to us, or come back tomorrow.', { retryAfter: 3600 })
    // The first five hold their pieces. Later ones are taken too, but leave the shelf alone until the owner starts on them.
    const placed = shop.placeOrder(order, { hold: shop.openOf(mine) < ORDERS.holding, useCoupon: couponFor(names) })
    senders.set(names[0], [...mine, placed.number])
    changed()
    mail.work() // in the background: the answer does not wait for it
    return reply.code(201).send(placed)
  })

  /** Which of the orders a browser keeps the links of are still on their way. */
  app.post('/following', small, async (req) => {
    const { tokens } = req.body || {}, name = from(req).slice(0, 1)
    if (!Array.isArray(tokens) || tokens.length > 5) throw new Problem(400, 'invalid', 'The request could not be read.')
    limit.seen.take(from(req))
    return { open: tokens.map((token) => {
      const wait = follow.wait(name)
      if (wait) throw new Problem(429, 'too_many', 'That was a lot at once. Wait a quarter of an hour and try again.', { retryAfter: wait })
      const order = shop.followed(token)
      if (!order) follow.take(name)
      return !!order?.lines
    }) }
  })

  app.post('/seen', small, async (req, reply) => {
    try {
      limit.seen.take(from(req))
      const { page, first } = req.body || {}, agent = req.headers['user-agent'] || ''
      if (typeof page === 'string' && agent && !ROBOT.test(agent) && !sessions.who(req)) shop.seen(page, first === true)
    } catch (e) { if (!(e instanceof Problem)) req.log.error(e) }
    return reply.code(204).send()
  })
}
