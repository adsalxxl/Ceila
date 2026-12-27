import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { onVolume, stepDown } from '../server/step-down.js'
import { LOGIN, bad, is, open } from './help.js'

const server = resolve(import.meta.dirname, '../server')
const folder = (t) => { const dir = mkdtempSync(join(tmpdir(), 'ceila-start-')); t.after(() => rmSync(dir, { recursive: true, force: true })); return dir }

test('a data folder without a volume is said loudly in the log, in production, and the shop starts', async (t) => {
  const dir = folder(t), mounts = (...points) => points.map((p) => `36 35 98:0 / ${p} rw,noatime - ext4 /dev/sda1 rw`).join('\n')
  is(onVolume(dir, mounts('/', '/proc', `${dir}-other`)), false)
  is(onVolume(dir, mounts('/', dir)), true)
  is(onVolume(join(dir, '.'), mounts('/', tmpdir())), true)
  for (const NODE_ENV of ['production', 'development']) {
    const run = spawn(process.execPath, [join(server, 'index.js')], { env: { PATH: process.env.PATH, NODE_ENV, DATA_DIR: dir, PORT: '0' } })
    let log = ''
    await new Promise((done) => { for (const out of [run.stdout, run.stderr]) out.on('data', (d) => { log += d; if (log.includes('Ceila is at')) done() }); run.on('exit', done) })
    run.kill()
    assert.match(log, /Ceila is at/)
    is(log.includes(`WARNING: NO VOLUME AT ${dir}`), NODE_ENV === 'production' && !onVolume(dir), log)
  }
})

test('set-password, also after a restore: a new password, every device is signed out and forgotten', async (t) => {
  const s = await open(t), run = spawn(process.execPath, [join(server, 'set-password.js')], { env: { PATH: process.env.PATH, NODE_ENV: 'development', DATA_DIR: s.dir } })
  run.stdin.end('\nanother-good-1\n')
  is(await new Promise((done) => run.on('exit', done)), 0)
  bad(await s.call('GET', '/products'), 401, 'signed_out')
  const db = new DatabaseSync(join(s.dir, 'ceila.db'))
  is(db.prepare('SELECT (SELECT count(*) FROM sessions) + (SELECT count(*) FROM devices) AS n').get().n, 0)
  db.close()
  bad(await s.signIn(), 401, 'wrong_login')
  is((await s.signIn({ ...LOGIN, password: 'another-good-1' })).status, 200)
})

test('giving up root: a link in the data folder is changed itself, not what it points to', (t) => {
  const dir = folder(t), { uid, gid } = { uid: process.getuid(), gid: process.getgid() }
  symlinkSync(join(dir, 'nothing here'), join(dir, 'link')) // following it would fail
  t.mock.method(process, 'getuid', () => 0)
  const calls = ['setgroups', 'setgid', 'setuid'].map((f) => t.mock.method(process, f, () => {}))
  stepDown(dir, uid, gid)
  for (const c of calls) is(c.mock.callCount(), 1)
})
