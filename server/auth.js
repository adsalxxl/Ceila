// One owner account: password by scrypt, sessions as random tokens of which only the hash is kept, and limits on tries.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { isIPv6 } from 'node:net'
import { now } from './db.js'
import { Problem } from './problem.js'
import { PASSWORD_MIN } from './check.js'

const derive = promisify(scrypt)
const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }
const DAYS = 30
export const COOKIE = 'ceila_session'

async function hash(password) {
  const salt = randomBytes(16)
  return `${salt.toString('base64')}.${(await derive(password.normalize('NFKC'), salt, 32, COST)).toString('base64')}`
}
async function matches(password, stored) {
  const [salt, key] = stored.split('.').map((s) => Buffer.from(s, 'base64'))
  return timingSafeEqual(await derive(password.normalize('NFKC'), salt, 32, COST), key)
}
const NOBODY = `${randomBytes(16).toString('base64')}.${randomBytes(32).toString('base64')}`

export async function setOwner(db, { username, password }) {
  const had = db.prepare('SELECT username FROM owner').get()
  const hashed = await hash(password)
  db.prepare('INSERT INTO owner (id, username, password) VALUES (1, ?, ?) ON CONFLICT (id) DO UPDATE SET username = excluded.username, password = excluded.password').run(username || had?.username || 'owner', hashed)
}
/** The account of the first start. Changes in the environment do nothing later. */
export async function firstOwner(db, { username, password }, log) {
  if (db.prepare('SELECT 1 FROM owner').get()) return
  if (!username || !password) return log.warn('No owner account yet: set ADMIN_USERNAME and ADMIN_PASSWORD, or run "npm run set-password".')
  if (password.length < PASSWORD_MIN) return log.warn(`No owner account yet: ADMIN_PASSWORD needs at least ${PASSWORD_MIN} characters.`)
  await setOwner(db, { username: username.trim(), password })
}

// Tries: a window per address and one for everybody together. In memory: a restart forgives.
const WINDOW = 15 * 60e3, EACH = 8, ALL = 100
export function tries() {
  const seen = new Map()
  const live = (k) => { const e = seen.get(k); if (e && e.until <= Date.now()) { seen.delete(k); return null } return e }
  return {
    /** Counted before the password is looked at, so that many tries at once are counted too. */
    take(address) {
      if (seen.size > 5000) for (const k of [...seen.keys()]) live(k)
      for (const [k, most] of [[address, EACH], ['*', ALL]]) {
        const e = live(k)
        if (e && e.n >= most) {
          const wait = Math.ceil((e.until - Date.now()) / 1000)
          throw new Problem(429, 'too_many', `Too many tries. Wait ${Math.ceil(wait / 60)} minutes and try again.`, { retryAfter: wait })
        }
      }
      for (const k of [address, '*']) { const e = live(k); if (e) e.n++; else seen.set(k, { n: 1, until: Date.now() + WINDOW }) }
    },
    forgive(address) { seen.delete(address); const all = seen.get('*'); if (all) all.n-- },
  }
}
export function addressOf(req, trustCf) {
  const ip = (trustCf && req.headers['cf-connecting-ip']) || req.ip
  // One home has a whole /64 of IPv6 addresses.
  return isIPv6(ip) && !ip.startsWith('::') ? ip.split(':').slice(0, 4).join(':') : ip
}

const digest = (token) => createHash('sha256').update(token).digest('hex')
const tokenOf = (req) => new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]{43})(?:;|$)`).exec(req.headers.cookie || '')?.[1]
const cookie = (value, age, secure) => `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`

export function sessions(db, { secure }) {
  const name = () => db.prepare('SELECT username FROM owner').get()?.username ?? null
  return {
    name,
    who(req) {
      const token = tokenOf(req)
      if (!token || !db.prepare('SELECT 1 FROM sessions WHERE token = ? AND expires_at > ?').get(digest(token), now())) return null
      return name()
    },
    async right(username, password) {
      const owner = db.prepare('SELECT username, password FROM owner').get()
      const ok = await matches(password, owner?.password || NOBODY) // the same work whoever is asked for
      return ok && !!owner && (username === undefined || username.trim().toLowerCase() === owner.username.toLowerCase())
    },
    start(reply) {
      const token = randomBytes(32).toString('base64url')
      db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now())
      db.prepare('INSERT INTO sessions (token, expires_at) VALUES (?, ?)').run(digest(token), new Date(Date.now() + DAYS * 864e5).toISOString())
      reply.header('set-cookie', cookie(token, DAYS * 86400, secure))
    },
    end(req, reply) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(digest(tokenOf(req) || ''))
      reply.header('set-cookie', cookie('', 0, secure))
    },
    async change(req, password) {
      const hashed = await hash(password)
      db.prepare('UPDATE owner SET password = ?').run(hashed)
      db.prepare('DELETE FROM sessions WHERE token <> ?').run(digest(tokenOf(req) || ''))
    },
  }
}
