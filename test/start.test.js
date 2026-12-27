import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { onVolume } from '../server/step-down.js'
import { is } from './help.js'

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
