// npm run set-password: a new password for the owner, for when the old one is lost. Signs out and forgets every device.
import { createInterface } from 'node:readline/promises'
import { join, resolve } from 'node:path'
import { setOwner } from './auth.js'
import { newPassword } from './check.js'
import { openDb } from './db.js'
import { stepDown } from './step-down.js'

const { env } = process
const dir = resolve(env.DATA_DIR || (env.NODE_ENV === 'production' ? '/data' : join(import.meta.dirname, '../.data')))
stepDown(dir)
const db = openDb(dir), had = db.prepare('SELECT username FROM owner').get()
const ask = createInterface({ input: process.stdin, output: process.stdout }), lines = ask[Symbol.asyncIterator]()
const question = async (q) => { process.stdout.write(q); return (await lines.next()).value?.trim() ?? '' }
try {
  const username = await question(had ? `User name (Enter keeps "${had.username}"): ` : 'User name: ')
  const password = newPassword(await question('New password: '))
  if (!username && !had) throw new Error('A user name is needed.')
  await setOwner(db, { username, password })
  db.exec('DELETE FROM sessions; DELETE FROM devices')
  console.log('\nSaved. Sign in with the new password.')
} catch (e) {
  console.error(`\nNothing was changed. ${e.message}`)
  process.exitCode = 1
}
ask.close()
db.close()
