// Puts everything together: one Fastify server for the store, the admin and the API.
import { randomUUID } from 'node:crypto'
import { join, resolve } from 'node:path'
import { constants } from 'node:zlib'
import compress from '@fastify/compress'
import statics from '@fastify/static'
import Fastify from 'fastify'
import { api } from './api.js'
import { firstOwner, sessions, tries } from './auth.js'
import { nightlyBackup, openDb } from './db.js'
import { Problem } from './problem.js'
import { seed } from './seed.js'
import { shop as openShop } from './shop.js'

const root = resolve(import.meta.dirname, '..')
const ADMIN_POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob:; connect-src 'self'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"

export async function buildApp({ dir, dist = join(root, 'dist'), owner = {}, secure = false, trustCf = false, log = false }) {
  const app = Fastify({ logger: log && { level: 'warn' }, genReqId: () => randomUUID(), bodyLimit: 256 * 1024, forceCloseConnections: 'idle', routerOptions: { maxParamLength: 200 } })
  const db = openDb(dir)
  app.addHook('onClose', async () => db.close())
  await seed(db, dir, join(dist, 'studio/products'))
  await firstOwner(db, owner, app.log)
  const shop = openShop(db, dir)

  // Backups and clearing up: looked at every hour.
  const housekeeping = async () => {
    try { nightlyBackup(db, dir); await shop.tidy() } catch (e) { app.log.error(e) }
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
    let p = e
    if (!(e instanceof Problem)) {
      if (e.statusCode === 413 || e.code === 'FST_REQ_FILE_TOO_LARGE') p = new Problem(413, 'too_large', 'This file is too large. 15 MB is the most.')
      else if (e.statusCode === 415) p = new Problem(415, 'wrong_type', 'The request has the wrong type.')
      else if (e.statusCode >= 400 && e.statusCode < 500) p = new Problem(e.statusCode, 'invalid', 'The request could not be read.')
      else { req.log.error(e); p = new Problem(500, 'broken', 'Something went wrong on our side. Nothing was saved. Try again in a moment.') }
    }
    const { retryAfter, ...more } = p.more
    if (retryAfter) reply.header('retry-after', retryAfter)
    reply.code(p.status).type('application/json; charset=utf-8').send({ error: { code: p.code, message: p.message, ...more } })
  })

  app.get('/healthz', async (req, reply) => { db.prepare('SELECT 1').get(); return reply.header('cache-control', 'no-store').send({ ok: true }) })
  await app.register(api, { prefix: '/api/admin', shop, dir, trustCf, sessions: sessions(db, { secure }), tries: tries(), changed: () => {} })

  await app.register(statics, {
    root: join(dir, 'photos'), prefix: '/photos/', index: false, cacheControl: false,
    setHeaders: (res) => res.setHeader('cache-control', 'public, max-age=31536000, immutable'),
  })
  const adminHeaders = { 'cache-control': 'no-store', 'content-security-policy': ADMIN_POLICY, 'x-robots-tag': 'noindex', 'x-frame-options': 'DENY', 'referrer-policy': 'same-origin' }
  const adminFiles = { decorateReply: false, cacheControl: false, setHeaders: (res) => { for (const [k, v] of Object.entries(adminHeaders)) res.setHeader(k, v) } }
  await app.register(statics, { ...adminFiles, root: join(root, 'admin'), prefix: '/admin/' })
  await app.register(statics, { ...adminFiles, root: join(dist, 'admin-shared'), prefix: '/admin/shared/', index: false })
  app.get('/admin', async (req, reply) => reply.redirect('/admin/', 301))
  return app
}
