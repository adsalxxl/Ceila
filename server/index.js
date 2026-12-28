// Starts the server. Settings come from the environment, see README.md.
import { join, resolve } from 'node:path'
import { buildApp } from './app.js'
import { onVolume, stepDown } from './step-down.js'

const { env } = process, live = env.NODE_ENV === 'production'
const dir = resolve(env.DATA_DIR || (live ? '/data' : join(import.meta.dirname, '../.data')))
stepDown(dir)
if (live && !onVolume(dir)) console.error(`WARNING: NO VOLUME AT ${dir}. Everything the owner saves will be LOST with the next deploy. Mount a persistent volume at ${dir} and start again.`)
// Links in emails and after an order lead here. Never taken from a request: whoever asks could write any address into it.
const site = env.SITE_URL && URL.parse(env.SITE_URL)
if (env.SITE_URL && !(site && /^https?:$/.test(site.protocol))) console.error('WARNING: SITE_URL is not an address like https://ceila.saltimedia.com and is not used.')
const app = await buildApp({ dir, owner: { username: env.ADMIN_USERNAME, password: env.ADMIN_PASSWORD }, secure: live, trustCf: env.TRUST_CF === '1', log: true, ...(site && /^https?:$/.test(site.protocol) ? { site: site.origin } : {}) })
for (const s of ['SIGTERM', 'SIGINT']) process.once(s, async () => {
  setTimeout(() => process.exit(1), 8000).unref() // whoever is still loading had time enough
  await app.close()
  process.exit(0)
})
console.log(`Ceila is at ${await app.listen({ port: +(env.PORT || (live ? 80 : 8080)), host: '0.0.0.0' })}`)
