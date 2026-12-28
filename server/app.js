// Puts everything together: one Fastify server for the store, the admin and the API.
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { constants } from 'node:zlib'
import compress from '@fastify/compress'
import statics from '@fastify/static'
import Fastify from 'fastify'
import { api } from './api.js'
import { firstOwner, sessions, tries } from './auth.js'
import { mail as openMail } from './mail.js'
import { nightlyBackup, openDb } from './db.js'
import { pages, store as openStore } from './pages.js'
import { freshPictures } from './pictures.js'
import { Problem } from './problem.js'
import { shopApi } from './public.js'
import { seed } from './seed.js'
import { SITE, shop as openShop } from './shop.js'

const root = resolve(import.meta.dirname, '..')
const KEEP = 'public, max-age=31536000, immutable'
const ADMIN_POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob:; connect-src 'self'; frame-src 'self'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"

export async function buildApp({ dir, dist = join(root, 'dist'), owner = {}, secure = false, trustCf = false, log = false, site = SITE, mailServer }) {
  const app = Fastify({ logger: log && { level: 'warn', ...(log.stream ? { stream: log.stream } : {}) }, genReqId: () => randomUUID(), bodyLimit: 256 * 1024, forceCloseConnections: 'idle', routerOptions: { maxParamLength: 200 } })
  const db = openDb(dir)
  app.addHook('onClose', async () => db.close())
  await seed(db, dir, join(dist, 'studio/products'))
  await freshPictures(db, dir, join(dist, 'studio/products'))
  await firstOwner(db, owner, app.log)
  const mail = openMail({ db, dir, site, log: app.log, ...mailServer })
  const shop = openShop(db, dir, { site, mail }), store = openStore(shop, dist)
  mail.start(shop)
  app.decorate('mail', mail)
  app.addHook('onClose', () => mail.close())

  // Looked at every hour. Clearing up comes first: it may make the room the backup needs. Neither stops the other.
  const housekeeping = async () => {
    for (const job of [shop.tidy, () => nightlyBackup(db, dir)]) try { await job() } catch (e) { app.log.error(e) }
  }
  await housekeeping()
  const clock = setInterval(housekeeping, 3600e3).unref()
  app.addHook('onClose', async () => clearInterval(clock))

  // JSON only, and an empty body is fine where nothing has to be said.
  app.removeAllContentTypeParsers()
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
    try { done(null, body ? JSON.parse(body) : {}) } catch { done(new Problem(400, 'invalid', 'The request could not be read.')) }
  })
  await app.register(compress, { encodings: ['br', 'gzip'], brotliOptions: { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } } })
  app.addHook('onRequest', async (req, reply) => { reply.headers({ 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' }) })

  app.setErrorHandler((e, req, reply) => {
    if (e.statusCode === 403 && !(e instanceof Problem)) return reply.callNotFound() // a folder, not a file
    let p = e
    if (!(e instanceof Problem)) {
      if (e.statusCode === 413 && req.url.startsWith('/api/shop/')) p = new Problem(413, 'too_large', 'This is too much for one order.')
      else if (e.statusCode === 413 || e.code === 'FST_REQ_FILE_TOO_LARGE') p = new Problem(413, 'too_large', 'This file is too large. 15 MB is the most.')
      else if (e.statusCode === 415) p = new Problem(415, 'wrong_type', 'The request has the wrong type.')
      else if (e.statusCode >= 400 && e.statusCode < 500) p = new Problem(e.statusCode, 'invalid', 'The request could not be read.')
      else { req.log.error(e); p = new Problem(500, 'broken', 'Something went wrong on our side. Nothing was saved. Try again in a moment.') }
    }
    const { retryAfter, ...more } = p.more
    if (retryAfter) reply.header('retry-after', retryAfter)
    reply.code(p.status).type('application/json; charset=utf-8').send({ error: { code: p.code, message: p.message, ...more } })
  })

  app.get('/healthz', async (req, reply) => { db.prepare('SELECT 1').get(); return reply.header('cache-control', 'no-store').send({ ok: true }) })
  const devices = sessions(db, { secure, trustCf })
  // Links to orders that do not exist, by address. Nobody can guess one; this only keeps somebody from trying all day.
  const follow = tries({ each: 60, all: Infinity })
  await app.register(api, { prefix: '/api/admin', shop, mail, dir, sessions: devices, tries: tries(), changed: store.forget })
  await app.register(shopApi, { prefix: '/api/shop', shop, mail, sessions: devices, trustCf, follow, changed: store.forget })

  const lost = await pages(app, { store, shop, follow, trustCf })
  app.setNotFoundHandler((req, reply) => (/^\/(api|admin|photos)\//.test(req.url) || !['GET', 'HEAD'].includes(req.method) ? reply.code(404).send({ error: { code: 'not_found', message: 'There is nothing at this address.' } }) : lost(req, reply)))

  await app.register(statics, {
    root: join(dir, 'photos'), prefix: '/photos/', index: false, cacheControl: false,
    setHeaders: (reply) => reply.header('cache-control', KEEP),
  })
  const adminHeaders = { 'cache-control': 'no-store', 'content-security-policy': ADMIN_POLICY, 'x-robots-tag': 'noindex', 'x-frame-options': 'DENY', 'referrer-policy': 'same-origin' }
  const adminFiles = { decorateReply: false, cacheControl: false, setHeaders: (reply) => reply.headers(adminHeaders) }
  await app.register(statics, { ...adminFiles, root: join(root, 'admin'), prefix: '/admin/' })
  await app.register(statics, { ...adminFiles, root: join(dist, 'admin-shared'), prefix: '/admin/shared/', index: false })
  // Only files with a fingerprint in their name are kept for long; everything else is checked again each time.
  await app.register(statics, {
    root: dist, prefix: '/', index: false, decorateReply: false, cacheControl: false, redirect: false,
    setHeaders: (reply, path) => reply.header('cache-control', path.startsWith(join(dist, 'assets')) ? KEEP : 'no-cache'),
  })
  app.get('/admin', async (req, reply) => reply.redirect('/admin/', 301))
  return app
}
