// One owner account: password by scrypt, sessions as random tokens of which only the hash is kept, and limits on tries.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { isIPv6 } from 'node:net'
import { now } from './db.js'
import { Problem } from './problem.js'
import { PASSWORD_MIN } from './check.js'

const derive = promisify(scrypt)
const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }
const DAYS = 30, KNOWN = 365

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

// Tries at a password, in a window of 15 minutes: 8 per device that has signed in before, and that is all that counts for it. Everybody
// else has 8 per address and 1000 together. Those 1000 need 125 addresses at once to use up, and are at most 35 million guesses a
// year: nothing against 10 characters that are not a common password. In memory: a restart forgives.
// The same counting guards the public calls, with other numbers: server/public.js.
const WINDOW = 15 * 60e3, EACH = 8, ALL = 1000
export function tries({ span = WINDOW, each = EACH, all = ALL, says = (minutes) => `Too many tries. Wait ${minutes} minutes and try again.` } = {}) {
  const seen = new Map()
  const live = (k) => { const e = seen.get(k); if (e && e.until <= Date.now()) { seen.delete(k); return null } return e }
  /** Seconds to wait, 0 when there is room. */
  const wait = (names) => Math.max(0, ...names.map((k) => { const e = live(k); return e && e.n >= (k === '*' ? all : each) ? Math.ceil((e.until - Date.now()) / 1000) : 0 }))
  return {
    wait,
    /** Counted before the password is looked at, so that many tries at once are counted too. names: see countedAs. */
    take(names) {
      if (seen.size > 5000) for (const k of [...seen.keys()]) live(k)
      const seconds = wait(names)
      if (seconds) throw new Problem(429, 'too_many', says(Math.ceil(seconds / 60)), { retryAfter: seconds })
      for (const k of names) { const e = live(k); if (e) e.n++; else seen.set(k, { n: 1, until: Date.now() + span }) }
    },
    forgive(names) { for (const k of names) if (k !== '*') seen.delete(k); else if (seen.has(k)) seen.get(k).n-- },
  }
}
export function addressOf(req, trustCf) {
  const ip = (trustCf && req.headers['cf-connecting-ip']) || req.ip
  if (!isIPv6(ip) || ip.startsWith('::')) return ip
  // One home has a whole /64 of IPv6 addresses: the first four groups, with the zeros put back that "::" and a short group leave out.
  const [front, back] = ip.split('::').map((s) => s.split(':'))
  const groups = back ? [...front, ...Array(Math.max(0, 8 - front.length - back.length)).fill('0'), ...back] : front
  return groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':')
}

const digest = (token) => createHash('sha256').update(token).digest('hex')

export function sessions(db, { secure, trustCf }) {
  // With __Host- the browser takes the cookie only from this very address, not from a neighbour under the same domain.
  const [SESSION, DEVICE] = ['ceila_session', 'ceila_device'].map((n) => (secure ? `__Host-${n}` : n))
  const name = () => db.prepare('SELECT username FROM owner').get()?.username ?? null
  const cookie = (which, value, age) => `${which}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`
  /** The hash of what the browser holds; without a cookie one that is never in a table. */
  const held = (req, which) => digest(new RegExp(`(?:^|;\\s*)${which}=([\\w-]{43})(?:;|$)`).exec(req.headers.cookie || '')?.[1] || '')
  const lives = (table, token) => !!db.prepare(`SELECT 1 FROM ${table} WHERE token = ? AND expires_at > ?`).get(token, now())
  function give(reply, table, which, days) {
    const token = randomBytes(32).toString('base64url')
    db.prepare(`DELETE FROM ${table} WHERE expires_at <= ?`).run(now())
    db.prepare(`INSERT INTO ${table} (token, expires_at) VALUES (?, ?)`).run(digest(token), new Date(Date.now() + days * 864e5).toISOString())
    reply.header('set-cookie', cookie(which, token, days * 86400))
  }
  return {
    name,
    who: (req) => (lives('sessions', held(req, SESSION)) ? name() : null),
    /** What a try is counted under. A device that has signed in before, or is signed in, stands alone, so that no stranger can use up its tries. */
    countedAs(req) {
      for (const [table, which] of [['devices', DEVICE], ['sessions', SESSION]]) if (lives(table, held(req, which))) return [held(req, which)]
      return [addressOf(req, trustCf), '*']
    },
    async right(username, password) {
      const owner = db.prepare('SELECT username, password FROM owner').get()
      const ok = await matches(password, owner?.password || NOBODY) // the same work whoever is asked for
      return ok && !!owner && (username === undefined || username.trim().toLowerCase() === owner.username.toLowerCase())
    },
    start(req, reply) {
      give(reply, 'sessions', SESSION, DAYS)
      // Opens nothing by itself: it only says that this device has signed in before.
      db.prepare('DELETE FROM devices WHERE token = ?').run(held(req, DEVICE))
      give(reply, 'devices', DEVICE, KNOWN)
    },
    end(req, reply) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(held(req, SESSION))
      reply.header('set-cookie', cookie(SESSION, '', 0))
    },
    /** Every other device is signed out and forgotten. */
    async change(req, password) {
      const hashed = await hash(password)
      db.prepare('UPDATE owner SET password = ?').run(hashed)
      db.prepare('DELETE FROM sessions WHERE token <> ?').run(held(req, SESSION))
      db.prepare('DELETE FROM devices WHERE token <> ?').run(held(req, DEVICE))
    },
  }
}
