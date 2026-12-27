// The API of docs/backend.md, under /api/admin.
import multipart from '@fastify/multipart'
import * as check from './check.js'
import { Problem } from './problem.js'
import { MAX_BYTES, drop, takeIn } from './photos.js'

const originOf = (req) => { const o = URL.parse(req.headers.origin || ''); return !!o && /^https?:$/.test(o.protocol) && o.host === req.headers.host }

export async function api(app, { shop, dir, sessions, tries, changed }) {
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
  app.patch('/settings', async (req) => shop.editSettings(check.settings(req.body)))
  app.get('/beads', async () => shop.beads())
  app.patch('/beads', async (req) => { shop.editBeads(check.beads(req.body)); return shop.beads() })

  app.all('/*', open, async () => { throw new Problem(404, 'not_found', 'There is nothing at this address.') })
}
