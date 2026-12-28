// A small mail server for the tests, on this machine only: with a certificate of its own, made for the test and thrown away.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import tls from 'node:tls'

export const MAILBOX = { name: 'Ceila', address: 'shop@example.com', password: 'only-for-tests p@ss"1', host: 'localhost' }
let made
/** null where there is no openssl. */
export function certificate() {
  if (made !== undefined) return made
  const dir = mkdtempSync(join(tmpdir(), 'ceila-cert-'))
  try {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost', '-keyout', join(dir, 'key'), '-out', join(dir, 'cert')], { stdio: 'ignore' })
    made = { key: readFileSync(join(dir, 'key')), cert: readFileSync(join(dir, 'cert')) }
  } catch { made = null } finally { rmSync(dir, { recursive: true, force: true }) }
  return made
}
/** Takes emails into inbox. say: { rcpt, data, ... } answers instead of the usual ones; drop: closes the line after it has the whole email. direct: TLS from the first byte. */
export async function mailServer({ direct = false, starttls = true, login = MAILBOX } = {}) {
  const pair = certificate(), s = { inbox: [], tries: 0, plain: 0, say: {}, drop: false, hold: null }, sockets = new Set()
  const talk = (socket, secure) => {
    let mode = 'line', buffer = '', mail = {}, authed = false
    sockets.add(socket); socket.on('close', () => sockets.delete(socket)); socket.on('error', () => {})
    const say = (t) => socket.write(`${t}\r\n`)
    const auth = (text) => { const [, user, pass] = Buffer.from(text, 'base64').toString().split('\0'); authed = user === login.address && pass === login.password; say(authed ? '235 ok' : `535 5.7.8 ${pass} is wrong for ${user}`) }
    const line = async (l) => {
      const c = l.toUpperCase()
      if (mode === 'auth') { mode = 'line'; return auth(l) }
      if (c.startsWith('EHLO')) { s.helo = l.slice(5); return say(`250-test\r\n${secure ? '250-AUTH PLAIN\r\n' : starttls ? '250-STARTTLS\r\n' : ''}250 8BITMIME`) }
      if (c === 'STARTTLS' && !secure && starttls) { say('220 go'); socket.removeAllListeners('data'); return talk(new tls.TLSSocket(socket, { isServer: true, ...pair }), true) }
      if (c === 'STARTTLS') return say('502 not here')
      if (c.startsWith('AUTH PLAIN')) { if (!secure) s.plain++; if (l.length > 11) return auth(l.slice(11)); mode = 'auth'; return say('334 ') }
      if (c.startsWith('MAIL')) { s.tries++; if (!authed) return say('530 no'); mail = { from: /<(.*?)>/.exec(l)[1], to: [] }; return say(s.say.mail || '250 ok') }
      if (c.startsWith('RCPT')) { mail.to.push(/<(.*?)>/.exec(l)[1]); return say(s.say.rcpt || '250 ok') }
      if (c === 'DATA') { if (s.say.data) return say(s.say.data); mode = 'data'; return say('354 go') }
      if (c === 'QUIT') { say('221 bye'); return socket.end() }
      return say('250 ok')
    }
    socket.on('data', async (d) => {
      buffer += d.toString('latin1')
      for (;;) {
        const end = mode === 'data' ? buffer.indexOf('\r\n.\r\n') : buffer.indexOf('\r\n')
        if (end < 0) return
        const text = buffer.slice(0, end); buffer = buffer.slice(end + (mode === 'data' ? 5 : 2))
        if (mode === 'data') { mode = 'line'; if (s.hold) await s.hold; s.inbox.push({ ...mail, raw: Buffer.from(text, 'latin1').toString() }); if (s.drop) return socket.destroy(); say(s.say.sent || '250 taken') } else await line(text)
      }
    })
    if (direct || !secure) say('220 test')
  }
  const server = direct ? tls.createServer(pair, (c) => talk(c, true)) : net.createServer((c) => talk(c, false))
  server.on('tlsClientError', () => {})
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  s.port = server.address().port
  s.close = () => { for (const c of sockets) c.destroy(); return new Promise((ok) => server.close(ok)) }
  s.tls = { ca: pair.cert }
  return s
}
/** The parts of an email, put back into readable text. */
export function opened(raw) {
  const plain = (t, how) => (/quoted-printable/i.test(how) ? Buffer.from(t.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString() : /base64/i.test(how) ? Buffer.from(t, 'base64').toString() : t)
  const [head] = raw.split('\r\n\r\n'), mark = /boundary="([^"]+)"/.exec(head)?.[1]
  const parts = Object.fromEntries(raw.split(`--${mark}`).slice(1, -1).map((p) => { const i = p.indexOf('\r\n\r\n'), h = p.slice(0, i); return [/text\/(\w+)/.exec(h)[1], plain(p.slice(i + 4), h)] }))
  return { head: head.replace(/\r\n\s+/g, ' '), ...parts }
}
