// Emails to customers, against a mail server on this machine. Nothing leaves it.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { SITE_COLOURS } from '../server/letter-colours.js'
import { PAUSES } from '../server/mail.js'
import { encode, fromProduct, withName } from '../src/lib/design.js'
import { bad, is, open, same, shopper } from './help.js'
import { MAILBOX, certificate, mailServer, opened } from './smtp.js'

const CHERRY = { slug: 'cherry-bag-charm', qty: 1 }, skip = !certificate() && 'openssl is not there to make a certificate'
const until = async (what, ms = 4000) => { for (const end = Date.now() + ms; Date.now() < end;) { const got = await what(); if (got) return got; await new Promise((ok) => setTimeout(ok, 15)) } assert.fail(`waited in vain: ${what}`) }
async function selling(t, { smtp, on = true, log, dir } = {}) {
  const post = smtp || await mailServer(); if (!smtp) t.after(() => post.close())
  const s = await open(t, { trustCf: true, dir, log, mailServer: { tls: post.tls, direct: [] } })
  s.post = post; if (process.env.SAY) s.app.log.error = console.log; s.box = { ...MAILBOX, port: post.port }
  if (!dir) {
    await s.call('PATCH', '/settings', { orders: { open: true, says: 'We call you to arrange payment.' }, shipping: { price: 4.5, note: 'Sent within 3 days' }, contact: { email: 'hello@example.com', whatsapp: '+44 7700 900000' } })
    if (on) { is((await s.call('POST', '/mail/test', { ...s.box, to: 'me@example.com' })).status, 200); is((await s.call('PUT', '/mail', { ...s.box, on: true })).body.on, true); post.inbox.length = 0 }
  }
  let n = 0
  s.order = (o = {}) => s.ask('/orders', shopper({ lines: [CHERRY], total: 28.5, email: `shopper${++n}@example.com`, ...o }), { from: `192.0.2.${100 + n}` })
  s.mail = async (r) => (await s.call('GET', `/orders/${r.body.number}`)).body.mail
  s.sql = (text, ...v) => { const db = new DatabaseSync(join(s.dir, 'ceila.db')); try { return db.prepare(text)[/^SELECT/.test(text) ? 'all' : 'run'](...v) } finally { db.close() } }
  s.hurry = () => s.sql("UPDATE mails SET next_at = '2000-01-01' WHERE state = 'waiting'")
  return s
}

test('the settings: off at first, on only after a test, the password never comes back and lies in no backup', { skip }, async (t) => {
  const seen = [], s = await selling(t, { on: false, log: { stream: { write: (x) => seen.push(x) } } }), get = async () => (await s.call('GET', '/mail')).body, answers = []
  const put = async (o) => { const r = await s.call('PUT', '/mail', { ...s.box, ...o }); answers.push(r.text); return r }, send = async (o) => { const r = await s.call('POST', '/mail/test', { ...s.box, to: 'me@example.com', ...o }); answers.push(r.text); return r }
  same(await get(), { on: false, name: 'Ceila', address: '', host: 'smtp.hostinger.com', port: 465, hasPassword: false, tested: false })
  bad(await put({ on: true }), 400, 'not_tested', 'on'); is((await get()).address, '')
  bad(await put({ password: '' }), 400, 'invalid', 'password')
  for (const [k, v] of [['address', 'shop'], ['host', 'http://x'], ['host', '127.0.0.1'], ['host', ''], ['port', 0], ['port', '465'], ['name', ''], ['password', 'a\r\nb']]) bad(await put({ [k]: v }), 400, 'invalid', k)
  is((await put({ on: false })).body.tested, false)
  // What goes wrong, each in words and at its field
  const words = async (o, field, says) => { const r = await send(o); bad(r, 400, 'mail_failed', field); assert.match(r.body.error.message, says) }
  await words({ password: 'wrong-one' }, 'password', /does not accept this address/)
  await words({ host: 'nowhere.invalid' }, 'host', /no server called nowhere\.invalid/)
  await words({ port: 1 }, 'port', /does not answer on port 1/)
  s.post.say = { rcpt: '550 no such user' }; await words({}, 'to', /refuses to send to this address/); s.post.say = {}
  bad(await send({ to: 'me' }), 400, 'invalid', 'to'); is(s.post.inbox.length, 0); is((await get()).tested, false)
  // It works: then it can be switched on, with the password that is kept. Not with another server, address or password.
  is((await send({ password: '' })).status, 200); is(s.post.inbox.length, 1); is(s.post.helo, 'ceila.saltimedia.com')
  bad(await put({ on: true, password: 'another' }), 400, 'not_tested', 'on')
  for (const o of [{ host: 'mail.example.com' }, { address: 'other@example.com' }, { port: 587 }]) { bad(await put({ ...o, password: '' }), 400, 'invalid', 'password'); bad(await send({ ...o, password: '' }), 400, 'invalid', 'password') }
  same((await put({ on: true, password: '', name: 'سيلا' })).body, { on: true, name: 'سيلا', address: MAILBOX.address, host: 'localhost', port: s.post.port, hasPassword: true, tested: true })
  // One file, for the program alone; the password is in it and nowhere else
  is(statSync(join(s.dir, 'mail.json')).mode & 0o777, 0o600); assert.ok(readFileSync(join(s.dir, 'mail.json'), 'utf8').includes(JSON.stringify(MAILBOX.password)))
  const { backup, openDb } = await import('../server/db.js'), db = openDb(s.dir); backup(db, s.dir, 'look'); db.close()
  for (const f of readdirSync(s.dir, { recursive: true }).filter((f) => !/mail\.json$/.test(f) && statSync(join(s.dir, f)).isFile())) assert.ok(!readFileSync(join(s.dir, f)).includes(MAILBOX.password), f)
  assert.ok(![...answers, ...seen, JSON.stringify(await get())].join('').match(/only-for-tests|wrong-one|p@ss/)); assert.ok(seen.join('').includes('EAUTH'))
  is((await s.raw('GET', '/mail.json')).status, 404); is((await s.raw('GET', '/photos/../mail.json')).status, 404)
  // Without an address the mailbox is gone, password and all
  is((await s.call('PUT', '/mail', { address: '' })).body.hasPassword, false); assert.ok(!readdirSync(s.dir).includes('mail.json'))
  s.cookie = ''; for (const [m, p] of [['GET', '/mail'], ['PUT', '/mail'], ['POST', '/mail/test'], ['POST', '/orders/CE-AAAA/mail']]) is((await s.call(m, p, m === 'GET' ? undefined : {})).status, 401)
})

test('only over a line that is safe: a strange certificate or no TLS at all gets neither email nor password', { skip }, async (t) => {
  const plain = await mailServer({ starttls: false }), direct = await mailServer({ direct: true }), strange = await mailServer(); for (const p of [plain, direct, strange]) t.after(() => p.close())
  const s = await open(t, { mailServer: { tls: direct.tls, direct: [direct.port] } }), send = (port) => s.call('POST', '/mail/test', { ...MAILBOX, port, to: 'me@example.com' })
  is((await send(direct.port)).status, 200); is(direct.inbox.length, 1)
  const r = await send(plain.port); bad(r, 400, 'mail_failed', 'port'); assert.match(r.body.error.message, /no secure connection/); same([plain.plain, plain.inbox.length], [0, 0])
  const other = await open(t, { mailServer: { direct: [] } }), x = await other.call('POST', '/mail/test', { ...MAILBOX, port: strange.port, to: 'me@example.com' })
  bad(x, 400, 'mail_failed', 'host'); assert.match(x.body.error.message, /certificate/); same([strange.tries, strange.inbox.length], [0, 0])
})

test('the email: what was ordered, the link, nothing from outside, everything typed escaped', { skip }, async (t) => {
  const s = await selling(t); await s.call('PATCH', '/products/1', { name: '<img src=x onerror=a> سوار' })
  const r = await s.order({ name: 'ليلى', email: 'layla@example.com', note: 'a secret note', address: '2 Hidden Street', lines: [{ ...CHERRY, qty: 2 }, { slug: 'name-bracelet', design: encode(withName(fromProduct('name-bracelet', 'bracelet'), 'LAYLA').design), qty: 1 }], total: 91 })
  is(r.status, 201, r.text); const [m] = await until(() => s.post.inbox.length && s.post.inbox), { head, html, plain } = opened(m.raw)
  same([m.from, m.to], [MAILBOX.address, ['layla@example.com']])
  assert.match(head, new RegExp(`Subject: Your Ceila order ${r.body.number}`)); assert.match(head, /Reply-To: hello@example\.com/); assert.match(head, /From: "?Ceila"? <shop@example\.com>/); assert.match(head, /multipart\/alternative/)
  for (const part of [html, plain]) for (const has of [r.body.number, r.body.link, 'ليلى', 'سوار', 'With the name Layla', '$91', '$4.50', 'We call you to arrange payment.', 'Sent within 3 days', '+44 7700 900000']) assert.ok(part.includes(has), `${has} is missing in ${part}`)
  assert.ok(html.includes('&lt;img src=x onerror=a&gt;') && html.includes('dir="auto"') && !/<img|<link|<script|url\(|src=/.test(html.replaceAll('&lt;img src=x', '')))
  assert.ok(!/secret note|Hidden Street|963/.test(html + plain))
  // Its colours are those of the store
  const tokens = readFileSync(join(import.meta.dirname, '../src/styles/tokens.css'), 'utf8'), value = (n) => { const v = new RegExp(`--${n}:\\s*([^;]+);`).exec(tokens)[1].trim(); return v.startsWith('var(') ? value(v.slice(6, -1)) : v }
  same(SITE_COLOURS, Object.fromEntries([['ground'], ['surface'], ['line'], ['edge', 'line-edge'], ['ink'], ['heading'], ['quiet'], ['action']].map(([k, n = k]) => [k, value(n)])))
  // Somebody else's address must not carry a message in the name
  await s.order({ name: 'Win at www.evil.example now' }); const spam = opened((await until(() => s.post.inbox[1])).raw); assert.ok(!/evil/.test(spam.html + spam.plain)); assert.match(spam.plain, /^Thank you\. /)
})

test('one email for one order, the owner sees what became of it, and may send it again', { skip }, async (t) => {
  const s = await selling(t), order = shopper({ lines: [CHERRY], total: 28.5 }), r = await s.ask('/orders', order)
  await until(() => s.post.inbox.length); await s.ask('/orders', order); await s.ask('/orders', order) // a second tap
  const sent = await until(async () => { const m = await s.mail(r); return m.state === 'sent' && m }); assert.ok(sent.at && sent.again); is(s.post.inbox.length, 1)
  assert.throws(() => s.sql("INSERT INTO mails (order_id, at, next_at) SELECT order_id, at, at FROM mails"), /UNIQUE/)
  is((await s.call('POST', `/orders/${r.body.number}/mail`)).status, 200); await until(() => s.post.inbox.length === 2)
  // Not for an order that has ended, a sale written down, or one without an address
  await until(async () => (await s.mail(r)).state === 'sent'); await s.call('PATCH', `/orders/${r.body.number}`, { state: 'done' }); bad(await s.call('POST', `/orders/${r.body.number}/mail`), 409, 'ended')
  const own = (await s.call('POST', '/orders', { lines: [{ productId: 1, qty: 1 }], email: 'a@example.com' })).body; is(own.mail, null); bad(await s.call('POST', `/orders/${own.number}/mail`), 409, 'no_email')
  // Switched off: nothing is written down, and it says so
  await s.call('PUT', '/mail', { ...s.box, password: '', on: false }); const off = await s.order(); same(await s.mail(off), { state: 'off', at: null, why: '', again: false }); bad(await s.call('POST', `/orders/${off.body.number}/mail`), 409, 'mail_off')
  is(s.sql('SELECT count(*) AS n FROM mails')[0].n, 2); is(s.post.inbox.length, 2)
})

test('an order never waits for an email or fails with it; later tries with growing pauses, then it is given up', { skip }, async (t) => {
  const s = await selling(t); let go; s.post.hold = new Promise((ok) => { go = ok })
  const at = Date.now(), slow = await s.order(); is(slow.status, 201); assert.ok(Date.now() - at < 1500); is((await s.mail(slow)).state, 'waiting'); go(); s.post.hold = null
  await until(async () => (await s.mail(slow)).state === 'sent')
  s.post.say = { rcpt: '451 later' }; const r = await s.order(); assert.ok(PAUSES.every((p, i) => !i || p > PAUSES[i - 1]))
  for (let n = 0; n < PAUSES.length; n++) {
    const row = await until(() => s.sql("SELECT * FROM mails WHERE state = 'waiting' AND tries = ?", n + 1)[0]), pause = (Date.parse(row.next_at) - Date.now()) / 60e3
    assert.ok(Math.abs(pause - PAUSES[n]) < 0.2, `${pause} minutes`); assert.match((await s.mail(r)).why, /does not take emails at the moment/)
    s.hurry(); await s.app.mail.work()
  }
  const m = await s.mail(r); same([m.state, m.again], ['failed', true])
  // Again by hand works; refused for good is not tried a second time
  s.post.say = {}; await s.call('POST', `/orders/${r.body.number}/mail`); await until(async () => (await s.mail(r)).state === 'sent')
  s.post.say = { rcpt: '550 unknown' }; const no = await s.order(); assert.match((await until(async () => { const x = await s.mail(no); return x.state === 'failed' && x })).why, /refuses to send to this address/)
  // The line breaks after the whole email went over: it may have arrived, so there is no second one
  s.post.say = {}; s.post.inbox.length = 0; s.post.drop = true; const lost = await s.order(), x = await until(async () => { const y = await s.mail(lost); return y.state === 'failed' && y }); assert.match(x.why, /may have arrived/); is(s.post.inbox.length, 1)
})

test('waiting emails survive a restart; one that was just going out is not sent twice; an ended order gets none', { skip }, async (t) => {
  const s = await selling(t); s.post.say = { mail: '451 later' }
  const r = await s.order(), going = await s.order(), over = await s.order(), old = await s.order(); await until(() => s.sql("SELECT * FROM mails WHERE tries = 1 AND state = 'waiting'").length === 4)
  await s.close(); s.post.say = {}; s.post.inbox.length = 0
  const of = (x) => s.sql('SELECT id FROM orders WHERE number = ?', x.body.number)[0].id
  s.hurry(); s.sql("UPDATE mails SET state = 'sending', claimed_at = '2020-01-01T00:00:00Z' WHERE order_id = ?", of(going)); s.sql("UPDATE orders SET state = 'cancelled' WHERE id = ?", of(over)); s.sql("UPDATE mails SET at = '2020-01-01T00:00:00Z' WHERE order_id = ?", of(old))
  const next = await selling(t, { smtp: s.post, dir: s.dir }); await until(async () => (await next.mail(r)).state === 'sent')
  await until(async () => (await next.mail(old)).state === 'failed')
  same([(await next.mail(going)).state, (await next.mail(over)).state, next.post.inbox.length], ['failed', 'failed', 1]); assert.match((await next.mail(going)).why, /may have arrived/); assert.match((await next.mail(old)).why, /more than two days/)
  // Two programs side by side share the work, not the emails
  const twin = await selling(t, { smtp: s.post, dir: s.dir }); next.post.inbox.length = 0
  await Promise.all([next.order(), next.order(), next.order()]); await Promise.all([next.app.mail.work(), twin.app.mail.work()]); await until(() => next.post.inbox.length >= 3); await new Promise((ok) => setTimeout(ok, 150)); is(next.post.inbox.length, 3)
})

test('at most five a day to one address, whoever orders', { skip }, async (t) => {
  const s = await selling(t), all = []
  for (let n = 0; n < 6; n++) { all.push(await s.order({ email: n % 2 ? 'Same@example.com' : 'same@example.com' })); await until(async () => (await s.mail(all[n])).state !== 'waiting') }
  is(s.post.inbox.length, 5); const last = await s.mail(all[5]); is(last.state, 'failed'); assert.match(last.why, /5 emails within a day/)
  s.sql("UPDATE mails SET sent_at = '2020-01-01T00:00:00Z' WHERE state = 'sent'"); await s.call('POST', `/orders/${all[5].body.number}/mail`); await until(() => s.post.inbox.length === 6)
})
