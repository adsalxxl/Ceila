// Emails to customers: the mailbox they are sent from, the table of waiting ones, and sending them. The mailbox lies in a file of its own,
// mail.json in the data folder, readable by the program alone and not part of the database: a copy of the database never holds the password.
// No answer, log or error says the password either; what the server of the mailbox says is put into words of ours.
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import nodemailer from 'nodemailer'
import { tries } from './auth.js'
import { daysAgo, now, tx } from './db.js'
import { letter, testLetter } from './letter.js'
import { Problem } from './problem.js'

const START = { on: false, name: 'Ceila', address: '', password: '', host: 'smtp.hostinger.com', port: 465, tested: '' }
/** Minutes until the next try, after the first, the second and so on; then it is given up. */
export const PAUSES = [1, 5, 30, 120, 360]
const PER_DAY = 5, OLD = 2 // emails to one address within a day; days after which a waiting one is not sent any more
const STUCK = 10 * 60e3, LONGEST = 25e3
const ENDED = 'The order has ended or its details were removed, so nothing was sent.'
const UNSURE = 'The line broke while the email was being handed over. It may have arrived, so it was not sent a second time.'

/** What went wrong, for the owner: { why, field, final }. final: another try would end the same way. */
function inWords(e, { host, port }) {
  const code = String(e?.code || ''), inner = String(e?.cause?.code || e?.cause?.cause?.code || ''), said = `${code} ${inner} ${e?.message || ''}`, answer = Number(e?.responseCode) || 0, at = String(e?.command || '')
  if (e?.unsure) return { why: UNSURE, final: true }
  if (code === 'EAUTH' || answer === 535 || answer === 534) return { why: 'The mail server does not accept this address with this password.', field: 'password' }
  if (/CERT|SELF_SIGNED|UNABLE_TO_VERIFY|ALTNAME|certificate/i.test(said)) return { why: `The certificate of ${host} is not right, so nothing was sent to it. Look at the name of the server once more.`, field: 'host' }
  if (/EDNS|ENOTFOUND|EAI_AGAIN/.test(said)) return { why: `There is no server called ${host}. Look at its name once more.`, field: 'host' }
  if (/ETLS|EPROTO|SSL|STARTTLS/i.test(said)) return { why: `${host} gives no secure connection on port ${port}. Try the other port, 465 or 587.`, field: 'port' }
  if (at.startsWith('RCPT') && answer >= 500) return { why: 'The mail server refuses to send to this address. It may be misspelt.', field: 'to', final: true }
  if (at.startsWith('MAIL') && answer >= 500) return { why: 'The mail server does not let this mailbox send emails.', field: 'address' }
  if (answer >= 500) return { why: 'The mail server refused the email.', field: 'to', final: true }
  if (answer >= 400) return { why: 'The mail server does not take emails at the moment. Try again later.' }
  if (/ECONNREFUSED|ETIMEDOUT|ECONNECTION|ESOCKET|ECONNRESET|EHOSTUNREACH|ENETUNREACH/.test(said)) return { why: `${host} does not answer on port ${port}.`, field: 'port' }
  return { why: 'The email could not be sent.' }
}

/** tls, direct: for the tests, whose server has a certificate and ports of its own. */
export function mail({ db, dir, site, log, tls = {}, direct = [465] }) {
  const file = join(dir, 'mail.json'), limit = tries({ each: 20 })
  let shop = null, running = null, timer = null, closed = false, last = false
  const one = (sql, ...v) => db.prepare(sql).get(...v), run = (sql, ...v) => db.prepare(sql).run(...v)

  const read = () => { try { return { ...START, ...JSON.parse(readFileSync(file, 'utf8')) } } catch (e) { if (e.code !== 'ENOENT') log.error('mail.json could not be read'); return { ...START } } }
  function write(box) {
    const part = `${file}.part`
    rmSync(part, { force: true })
    writeFileSync(part, JSON.stringify(box), { mode: 0o600, flag: 'wx' }); renameSync(part, file)
  }
  /** Which mailbox a test was about. Changes with everything that decides whether an email gets out. */
  const markOf = ({ address, password, host, port }) => createHash('sha256').update(JSON.stringify([address, password, host, port])).digest('hex')
  const works = (box) => !!box.password && box.tested === markOf(box)
  const isOn = () => { const box = read(); return box.on && works(box) }
  const shown = ({ on, name, address, host, port, password, tested }) => ({ on: on && works({ address, password, host, port, tested }), name, address, host, port, hasPassword: !!password, tested: works({ address, password, host, port, tested }) })

  /** What she typed, with the password that is kept where she typed none. It is only ever given to the server it was typed for. */
  function whole(input) {
    const had = read(), same = had.password && ['address', 'host', 'port'].every((k) => had[k] === input[k]), password = input.password || (same ? had.password : '')
    if (!password) { const says = had.password ? 'Type the password once more: the address or the server is another one now.' : 'Type the password of this mailbox.'; throw new Problem(400, 'invalid', says, { fields: { password: says } }) }
    return { ...had, ...input, password }
  }

  async function send(box, message) {
    const secure = direct.includes(box.port)
    // Only listened to for one thing: that the email itself is on its way. From there on a broken line may mean that it arrived.
    let handing = false
    const quiet = () => {}, logger = { trace: quiet, debug: quiet, info: (entry) => { if (entry?.tnx === 'send' || entry?.tnx === 'message') handing = true }, warn: quiet, error: quiet, fatal: quiet }
    const post = nodemailer.createTransport({
      host: box.host, port: box.port, secure, requireTLS: !secure, auth: { user: box.address, pass: box.password }, name: new URL(site).hostname,
      tls: { ...tls, rejectUnauthorized: true, minVersion: 'TLSv1.2' }, connectionTimeout: 10e3, greetingTimeout: 8e3, socketTimeout: 12e3, dnsTimeout: 6e3, disableFileAccess: true, disableUrlAccess: true, logger,
    })
    let late
    try {
      await Promise.race([
        post.sendMail({ from: { name: box.name, address: box.address }, ...message, headers: { 'Auto-Submitted': 'auto-generated' } }),
        new Promise((_, no) => { late = setTimeout(() => no(Object.assign(new Error('late'), { code: 'ETIMEDOUT' })), LONGEST) }),
      ])
    } catch (e) { throw Object.assign(e, { unsure: handing && !e.responseCode }) } finally { clearTimeout(late); post.close() }
  }

  /** Takes the next one that is due, in one step, so that two programs side by side never take the same. */
  const claim = () => one("UPDATE mails SET state = 'sending', tries = tries + 1, claimed_at = ? WHERE id = (SELECT id FROM mails WHERE state = 'waiting' AND next_at <= ? ORDER BY next_at, id LIMIT 1) RETURNING *", now(), now())
  const end = (id, state, why = '') => run('UPDATE mails SET state = ?, why = ?, sent_at = ? WHERE id = ?', state, why, state === 'sent' ? now() : null, id)
  async function deliver(m) {
    const r = one('SELECT * FROM orders WHERE id = ?', m.order_id), order = r?.email && r.track ? shop.followed(r.track) : null
    if (!order?.lines) return end(m.id, 'failed', ENDED)
    if (m.at < daysAgo(OLD)) return end(m.id, 'failed', 'It waited for more than two days, so it was not sent any more.')
    if (one("SELECT count(*) AS n FROM mails m JOIN orders o ON o.id = m.order_id WHERE m.state = 'sent' AND m.sent_at > ? AND lower(o.email) = lower(?)", daysAgo(1), r.email).n >= PER_DAY) return end(m.id, 'failed', `This address got ${PER_DAY} emails within a day already. You can send it again tomorrow.`)
    const box = read(), { contact, orders, shipping, currency } = shop.settings()
    try {
      await send(box, { to: r.email, ...(contact.email ? { replyTo: contact.email } : {}), ...letter({ ...order, name: r.name, link: shop.linkTo(r) }, { site, contact, says: orders.says, note: shipping.note, currency }) })
      end(m.id, 'sent')
    } catch (e) {
      if (closed) return // stays "sending": the next start finds it and says that nobody knows
      const { why, final } = inWords(e, box), pause = PAUSES[m.tries - 1]
      log.warn(`email for ${r.number}, try ${m.tries}: ${String(e?.code || 'error').slice(0, 40)} ${Number(e?.responseCode) || ''}`)
      if (final || pause === undefined) end(m.id, 'failed', why); else run("UPDATE mails SET state = 'waiting', why = ?, next_at = ? WHERE id = ?", why, new Date(Date.now() + pause * 60e3).toISOString(), m.id)
    }
  }
  /** Sends everything that is due, one after the other. Never throws: no order waits for it or fails with it. */
  function work() {
    if (last || !shop) return Promise.resolve()
    return running ??= (async () => {
      try {
        run("UPDATE mails SET state = 'failed', why = ? WHERE state = 'sending' AND claimed_at < ?", UNSURE, new Date(Date.now() - STUCK).toISOString())
        for (let m; !last && isOn() && (m = claim());) await deliver(m)
      } catch (e) { if (!closed) log.error(`emails: ${e?.code || e?.name}${String(e?.stack || '').split('\n').filter((l) => /^\s+at /.test(l)).slice(0, 3).join('')}`) }
    })().finally(() => { running = null })
  }

  return {
    isOn,
    /** For an order from the store, within its own transaction: the email is written down together with the order, or not at all. */
    put(orderId) { if (isOn()) run('INSERT INTO mails (order_id, at, next_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING', orderId, now(), now()) },
    /** What the owner reads beside an order: { state: 'off' | 'none' | 'waiting' | 'sent' | 'failed', at, why, again }. */
    of(r) {
      const on = isOn(), m = one('SELECT * FROM mails WHERE order_id = ? ORDER BY id DESC LIMIT 1', r.id), state = !m ? (on ? 'none' : 'off') : m.state === 'sending' ? 'waiting' : m.state
      return { state, at: m ? m.sent_at ?? m.at : null, why: m?.why || '', again: on && state !== 'waiting' && !!r.email && !!r.track && ['new', 'making', 'sent'].includes(r.state) }
    },
    /** Once more, because the owner wants it. One that waits already is only sent sooner. */
    again(r) {
      if (!isOn()) throw new Problem(409, 'mail_off', 'Email is not set up yet. You find it under More, Email.')
      if (!r.email || !r.track) throw new Problem(409, 'no_email', 'There is no email address with this order.')
      if (!['new', 'making', 'sent'].includes(r.state)) throw new Problem(409, 'ended', 'This order has ended, and its link with it.')
      tx(db, () => {
        if (one("SELECT 1 FROM mails WHERE order_id = ? AND state = 'sending'", r.id)) return
        if (!run("UPDATE mails SET next_at = ? WHERE order_id = ? AND state = 'waiting'", now(), r.id).changes) run('INSERT INTO mails (order_id, by_hand, at, next_at) VALUES (?, 1, ?, ?)', r.id, now(), now())
      })
      work()
    },

    settings: () => shown(read()),
    edit(input) {
      if (!input.address) { rmSync(file, { force: true }); this.stop(); return shown(read()) }
      const box = whole(input)
      if (box.on && !works(box)) { const says = 'Send a test email with these settings first. When it has arrived at the mail server, you can switch this on.'; throw new Problem(400, 'not_tested', says, { fields: { on: says } }) }
      write(box)
      if (box.on) work(); else this.stop()
      return shown(box)
    },
    /** Switched off: what still waits is not sent weeks later, when it is switched on again. */
    stop() { run("UPDATE mails SET state = 'failed', why = 'Sending emails was switched off before this one went out.' WHERE state = 'waiting'") },
    async test(input, to) {
      limit.take(['test'])
      const box = whole(input)
      try { await send(box, { to, ...testLetter({ site }) }) } catch (e) {
        const { why, field } = inWords(e, box)
        log.warn(`test email: ${String(e?.code || 'error').slice(0, 40)} ${Number(e?.responseCode) || ''}`)
        throw new Problem(400, 'mail_failed', why, field ? { fields: { [field]: why } } : {})
      }
      // Only the mark is kept: the settings themselves are saved by the owner.
      write({ ...read(), tested: markOf(box) })
      return { sent: true }
    },

    work,
    start(given) { shop = given; timer = setInterval(work, 20e3).unref(); work() },
    /** Waits for the one that is just going out. */
    async close() { clearInterval(timer); last = true; if (running) await Promise.race([running, new Promise((ok) => setTimeout(ok, 5e3).unref())]); closed = true },
  }
}
