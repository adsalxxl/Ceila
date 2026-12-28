// The API of docs/backend.md and docs/round-2.md, under /api/admin.
import multipart from '@fastify/multipart'
import * as check from './check.js'
import { Problem } from './problem.js'
import { MAX_BYTES, drop, takeIn } from './photos.js'

export const originOf = (req) => { const o = URL.parse(req.headers.origin || ''); return !!o && /^https?:$/.test(o.protocol) && o.host === req.headers.host }

export async function api(app, { shop, mail, dir, sessions, tries, changed }) {
  await app.register(multipart, { limits: { files: 1, fields: 0, parts: 1, fileSize: MAX_BYTES }, throwFileSizeLimit: true })
  app.decorateRequest('user', null)

  app.addHook('onRequest', async (req, reply) => {
    reply.header('cache-control', 'no-store')
    if (req.is404) return
    const read = req.method === 'GET' || req.method === 'HEAD'
    if (!read) {
      if (!originOf(req)) throw new Problem(403, 'wrong_origin', 'This request did not come from the admin.')
      const want = req.routeOptions.config.type || 'application/json'
      if ((req.headers['content-type'] || '').split(';')[0].trim().toLowerCase() !== want) throw new Problem(415, 'wrong_type', `The request has to be ${want}.`)
    }
    req.user = sessions.who(req)
    if (!req.user && !req.routeOptions.config.open) throw new Problem(401, 'signed_out', 'Please sign in again.')
  })
  // Whatever was saved is on the store before the owner gets her answer.
  app.addHook('onSend', async (req, reply) => { if (req.method !== 'GET' && req.method !== 'HEAD' && reply.statusCode < 400) changed() })

  const open = { config: { open: true } }
  app.get('/session', open, async (req) => ({ signedIn: !!req.user, user: req.user }))
  app.post('/session', open, async (req, reply) => {
    const { username, password } = req.body || {}
    if (typeof username !== 'string' || typeof password !== 'string' || !username || !password || password.length > 200) throw new Problem(400, 'invalid', 'Write your user name and your password.')
    const from = sessions.countedAs(req)
    tries.take(from)
    if (!await sessions.right(username, password)) throw new Problem(401, 'wrong_login', 'The user name or the password is not right.')
    tries.forgive(from)
    if (req.user) sessions.end(req, reply)
    reply.removeHeader('set-cookie')
    sessions.start(req, reply)
    return { signedIn: true, user: sessions.name() }
  })
  app.delete('/session', async (req, reply) => { sessions.end(req, reply); return reply.code(204).send() })
  app.put('/password', async (req, reply) => {
    const { current, next } = req.body || {}, from = sessions.countedAs(req)
    const password = check.newPassword(next)
    tries.take(from)
    const says = 'This is not your current password.'
    if (typeof current !== 'string' || current.length > 200 || !await sessions.right(undefined, current)) throw new Problem(400, 'invalid', says, { fields: { current: says } })
    tries.forgive(from)
    await sessions.change(req, password)
    return reply.code(204).send()
  })

  app.get('/products', async () => shop.products())
  app.post('/products', async (req, reply) => reply.code(201).send(shop.addProduct(check.product(req.body, shop.known()))))
  app.put('/products/order', async (req, reply) => { shop.orderProducts(check.idList(req.body)); return reply.code(204).send() })
  app.get('/products/:id', async (req) => shop.product(req.params.id))
  app.patch('/products/:id', async (req) => shop.editProduct(req.params.id, check.product(req.body, { ...shop.known(), before: shop.product(req.params.id) })))
  app.post('/products/:id/copy', async (req, reply) => reply.code(201).send(await shop.copyProduct(req.params.id)))
  app.delete('/products/:id', async (req, reply) => { shop.deleteProduct(req.params.id); return reply.code(204).send() })
  app.post('/products/:id/restore', async (req) => shop.restoreProduct(req.params.id))

  app.post('/photos', { config: { type: 'multipart/form-data' }, bodyLimit: MAX_BYTES + 1e5 }, async (req, reply) => {
    const file = await req.file()
    if (!file || file.fieldname !== 'photo') throw new Problem(400, 'invalid', 'Choose a photo first.')
    const photo = await takeIn(dir, await file.toBuffer())
    let added
    try { added = shop.addPhoto(photo) } catch (e) { await drop(dir, photo.id); throw e } // files without a row would stay for ever
    return reply.code(201).send(added)
  })

  app.get('/categories', async () => ({ categories: shop.categories() }))
  app.post('/categories', async (req, reply) => reply.code(201).send(shop.addCategory(check.nameOnly(req.body))))
  app.put('/categories/order', async (req, reply) => { shop.orderCategories(check.idList(req.body)); return reply.code(204).send() })
  app.patch('/categories/:id', async (req) => shop.renameCategory(req.params.id, check.nameOnly(req.body)))
  app.delete('/categories/:id', async (req, reply) => { shop.deleteCategory(req.params.id); return reply.code(204).send() })

  app.get('/tags', async () => ({ tags: shop.tags() }))
  app.post('/tags', async (req, reply) => { const { fresh, tag } = shop.addTag(check.nameOnly(req.body)); return reply.code(fresh ? 201 : 200).send(tag) })
  app.patch('/tags/:id', async (req) => shop.renameTag(req.params.id, check.nameOnly(req.body)))
  app.delete('/tags/:id', async (req, reply) => { shop.deleteTag(req.params.id); return reply.code(204).send() })

  app.get('/settings', async () => shop.settings())
  app.patch('/settings', async (req) => shop.editSettings(check.settings(req.body, shop.settings())))
  app.get('/beads', async () => shop.beads())
  app.patch('/beads', async (req) => { shop.editBeads(check.beads(req.body)); return shop.beads() })

  app.get('/home', async () => shop.home())
  app.put('/home', async (req) => shop.setHome(check.home(req.body)))

  app.get('/orders', async (req) => shop.orders(check.query(req.query, { state: 'state', find: 'text', before: 'text' })))
  app.post('/orders', async (req, reply) => { const { fresh, order } = shop.writeOrder(check.ownOrder(req.body, shop.today())); return reply.code(fresh ? 201 : 200).send(order) })
  app.get('/orders/:number', async (req) => shop.order(req.params.number))
  app.patch('/orders/:number', async (req) => shop.editOrder(req.params.number, check.orderChange(req.body)))
  app.delete('/orders/:number/details', async (req, reply) => { shop.forgetCustomer(req.params.number); return reply.code(204).send() })

  /** The email about it once more. */
  app.post('/orders/:number/mail', async (req) => { shop.mailAgain(req.params.number); return shop.order(req.params.number) })

  app.get('/mail', async () => mail.settings())
  app.put('/mail', async (req) => mail.edit(check.mail(req.body)))
  app.post('/mail/test', async (req) => {
    const box = check.mail({ ...req.body, on: false }), to = check.mailTo(req.body)
    if (!box.address) throw new Problem(400, 'invalid', 'Write the address of your mailbox.', { fields: { address: 'Write the address of your mailbox.' } })
    delete box.on
    return mail.test(box, to)
  })

  app.get('/stock', async () => shop.stock())
  app.post('/stock', async (req) => shop.changeStock(check.stock(req.body)))
  app.get('/stock/history', async (req) => shop.stockHistory(check.query(req.query, { productId: 'id', part: 'text', before: 'id' })))

  app.get('/coupons', async () => shop.coupons())
  app.post('/coupons', async (req, reply) => reply.code(201).send(shop.addCoupon(check.coupon(req.body))))
  app.patch('/coupons/:id', async (req) => shop.editCoupon(req.params.id, check.coupon(req.body, shop.couponKind(req.params.id))))
  app.delete('/coupons/:id', async (req, reply) => { shop.deleteCoupon(req.params.id); return reply.code(204).send() })

  app.get('/news', async () => shop.news())
  app.post('/news', async (req, reply) => reply.code(201).send(shop.addNews(check.news(req.body))))
  app.patch('/news/:id', async (req) => shop.editNews(req.params.id, check.news(req.body, true)))
  app.delete('/news/:id', async (req, reply) => { shop.deleteNews(req.params.id); return reply.code(204).send() })

  app.get('/numbers', async (req) => shop.numbers(check.query(req.query, { days: 'days' }).days ?? 30))

  app.all('/*', open, async () => { throw new Problem(404, 'not_found', 'There is nothing at this address.') })
}
