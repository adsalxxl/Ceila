// Checks the home hero, the necklace and the flight of the logo at every size, in about a minute.
//   node scripts/check-hero.mjs [http://localhost:8080] [--out DIR] [--only 390x844,1440x900]
// Without an address it starts a server of its own (scripts/serve.mjs). Pictures of every size and name go to --out (default: a temporary folder).
// Fails on: words touched by a piece, a shadow or a prop; name or charm cut off; sideways scroll; gaps or overlaps along
// the strand; script errors; the wordmark not on its place after the flight, or the beads not back on the necklace.
import { mkdirSync, mkdtempSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const args = process.argv.slice(2)
const opt = (name) => { const i = args.indexOf(name); return i < 0 ? null : args.splice(i, 2)[1] }
const outDir = opt('--out') || mkdtempSync(join(tmpdir(), 'hero-'))
const only = opt('--only')
let base = args.find((a) => a.startsWith('http'))
let server
if (!base) {
  server = await (await import('./serve.mjs')).serve()
  base = server.base
}
mkdirSync(outDir, { recursive: true })

const SIZES = ['320x568', '360x740', '390x844', '430x932', '768x1024', '820x1180', '844x390', '1024x768', '1280x640', '1440x900', '1920x1080', '2560x1300'].filter((s) => !only || only.split(',').includes(s))
const NAMES = ['', 'mia', 'layla', 'alexandrina']
// One browser per worker: pages of the same browser take each other's frames away.
const open = () => chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-background-timer-throttling'] })
const WORKERS = Math.min(6, Math.max(2, availableParallelism() - 1))
const failures = []

// Runs in the page: everything that is wrong with the picture as it stands.
const look = (name) => {
  const wrong = []
  const hero = document.querySelector('[data-hero]')
  const { neck } = window.__hero
  const probe = neck.probe()
  const W = document.documentElement.clientWidth
  if (document.documentElement.scrollWidth > W || document.body.scrollWidth > W) wrong.push(`sideways scroll: ${document.documentElement.scrollWidth} in ${W}`)

  // Along the strand
  const row = probe.row.filter((p) => !p.charm && p.g > 0.001 && !p.out)
  let worst = 0
  for (let i = 1; i < row.length; i++) worst = Math.max(worst, Math.abs(row[i].s - row[i - 1].s - (row[i].len + row[i - 1].len) / 2))
  if (worst > 0.03) wrong.push(`gap or overlap along the strand: ${worst.toFixed(3)} of a pearl`)
  if (probe.row.some((p) => p.g > 0.001 && p.g < 0.999)) wrong.push('the strand has not settled')
  const box = document.querySelector('[data-loop]').getBoundingClientRect(), end = hero.getBoundingClientRect()
  // On the screen too: neighbours of the visible part neither apart nor on top of each other.
  for (let i = 1; i < row.length; i++) {
    const a = row[i - 1], b = row[i]
    if (box.top + a.y < 0 || box.top + b.y < 0) continue
    const d = Math.hypot(a.x - b.x, a.y - b.y) / probe.unit, want = (a.len + b.len) / 2
    if (d < want * 0.93 || d > want * 1.03) { wrong.push(`${a.key} and ${b.key} are ${d.toFixed(2)} apart instead of ${want.toFixed(2)}`); break }
  }
  const letters = row.filter((p) => p.key.startsWith('letter-'))
  const text = letters.map((p) => p.key.slice(7)).join('')
  if (text !== (name || 'ceila')) wrong.push(`the necklace says "${text}"`)
  for (const p of probe.row.filter((q) => q.charm || q.key.startsWith('letter-'))) {
    if (p.out) continue
    const u = probe.unit, x = box.left + p.x - p.cx * u, y = box.top + p.y - p.cy * u
    if (x < 1 || x + p.w * u > W - 1 || y < 0 || y + p.h * u > Math.min(end.bottom, innerHeight) + 1) wrong.push(`${p.key} is cut off (${[x, y, x + p.w * u, y + p.h * u].map(Math.round)})`)
  }

  // Words: the pixels of canvas and props below each line of text.
  const covered = document.querySelector('.head').classList.contains('has-ground')
  const lines = []
  const add = (el, what, limit, pad = 2) => { const r = document.createRange(); r.selectNodeContents(el); for (const b of r.getClientRects()) if (b.width > 1) lines.push([what, b, limit, pad]) }
  document.querySelectorAll('.hero h1 span').forEach((e) => add(e, 'headline', 0.1))
  if (!covered) document.querySelectorAll('.head-nav a, .head-btn').forEach((e) => { if (getComputedStyle(e).visibility !== 'visible') return; if (e.matches('a')) add(e, `link "${e.textContent}"`, 0.35); else lines.push([`button ${e.dataset.open}`, e.querySelector('svg').getBoundingClientRect(), 0.35, 2]) })
  lines.push(['name field', document.querySelector('.name-bar').getBoundingClientRect(), 0.45, 1])
  const tag = document.querySelector('.swap-tag:not(.is-done)')
  if (tag) { const b = tag.getBoundingClientRect(); lines.push(['swap tag', b, 0.6, 0]); if (b.right > W || b.bottom > end.bottom) wrong.push('swap tag is cut off') }
  const test = document.createElement('canvas'), g = test.getContext('2d', { willReadFrequently: true })
  const things = [neck.canvas, ...document.querySelectorAll('.prop')].filter((e) => e.checkVisibility({ visibilityProperty: true }) && (e.width || e.naturalWidth))
  for (const [what, b, limit, pad] of lines) for (const t of things) {
    const r = t.getBoundingClientRect(), x = b.left - pad, y = b.top + (what === 'headline' ? b.height * 0.16 : 0), w = b.width + 2 * pad, h = what === 'headline' ? b.height * 0.72 : b.height
    if (r.right < x || r.left > x + w || r.bottom < y || r.top > y + h || !r.width) continue
    test.width = Math.max(1, Math.round(w)); test.height = Math.max(1, Math.round(h))
    g.drawImage(t, r.left - x, r.top - y, r.width, r.height)
    const data = g.getImageData(0, 0, test.width, test.height).data
    let most = 0
    for (let i = 3; i < data.length; i += 4) if (data[i] > most) most = data[i]
    if (most / 255 > limit) wrong.push(`${what} is touched by ${t.className} (${(most / 255).toFixed(2)})`)
  }
  for (const s of ['.name-bar', '.hero h1']) { const b = document.querySelector(s).getBoundingClientRect(); if (b.left < 0 || b.right > W || b.bottom > innerHeight + 1 || b.top < 0) wrong.push(`${s} is not whole in the window`) }
  return wrong
}
const marks = () => [...document.querySelectorAll('.head .logo > path')].map((e) => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height, getComputedStyle(e).visibility === 'visible' ? 1 : 0] })
// At rest three times in a row. Headless Chromium at times stops giving frames to a page in which nothing else changes:
// a speck in the corner that blinks keeps them coming.
const settled = (page) => page.evaluate(() => new Promise((done, no) => {
  const t0 = performance.now(), speck = document.body.appendChild(document.createElement('i'))
  speck.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;background:#fcebe9;z-index:99'
  let calm = 0
  const end = (go, v) => { clearInterval(timer); speck.remove(); go(v) }
  const timer = setInterval(() => {
    speck.style.opacity = speck.style.opacity === '1' ? 0.5 : 1
    const s = window.__hero.neck.probe(), f = window.__hero.flight.probe()
    calm = s.asleep && f.p === f.goal ? calm + 1 : 0
    if (calm > 2) return end(done)
    if (performance.now() - t0 > 25000) end(no, new Error(`never at rest: ${JSON.stringify({ asleep: s.asleep, ...f, y: scrollY })}`))
  }, 40)
}))

async function check(browser, size) {
  const [width, height] = size.split('x').map(Number)
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: width < 700 ? 2 : 1, hasTouch: width < 1000 })
  const fail = (text) => failures.push(`${size}  ${text}`)
  page.on('pageerror', (e) => fail(`script error: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error') fail(`console: ${m.text()} ${m.location().url || ''}`) })
  try {
    // Where the wordmark belongs: the same header on a page where it never moves.
    await page.goto(`${base}/shop/`)
    await page.evaluate(() => document.fonts.ready)
    const place = await page.evaluate(marks)
    await page.goto(`${base}/?probe`)
    await page.waitForSelector('.is-live', { timeout: 20000 })
    for (const name of NAMES) {
      await page.fill('#hero-name', name)
      await page.waitForTimeout(150)
      await settled(page)
      await page.waitForTimeout(400) // the tag glides
      for (const w of await page.evaluate(look, name)) fail(`"${name}"  ${w}`)
      await page.screenshot({ path: join(outDir, `${size}-${name || 'empty'}.png`) })
    }
    // Over the hero the header stands at the hero's own edges, further down at the column of 1366.
    const out = Math.max(0, (Math.max(0, width - 1366) / 2 + Math.min(44, Math.max(16, width * 0.044))) - Math.max(Math.min(88, Math.max(16, width * 0.044)), (width - 1792) / 2))
    const home = async (when, aside = 0) => {
      const now = await page.evaluate(marks)
      now.forEach((m, i) => { const off = Math.max(...[0, 1, 2, 3].map((k) => Math.abs(m[k] - place[i][k] + (k ? 0 : aside)))); if (!m[4] || off > 0.5) fail(`${when}: letter ${i + 1} of the wordmark is ${m[4] ? `${off.toFixed(2)} px off` : 'missing'}`) })
    }
    await home('her own name', out)
    await page.fill('#hero-name', '')
    await page.evaluate(() => document.activeElement.blur())
    await page.waitForTimeout(100)
    await settled(page)
    const back = async (when) => {
      if ((await page.evaluate(marks)).some((m) => m[4])) fail(`${when}: the wordmark is still in the corner`)
      for (const w of await page.evaluate(look, '')) fail(`${when}: ${w}`)
    }
    await back('emptied field')
    const jump = (part) => page.evaluate((p) => scrollTo({ top: document.querySelector('[data-hero]').offsetHeight * p, behavior: 'instant' }), part)
    await jump(0.7); await page.waitForTimeout(100); await settled(page); await home('after the flight')
    await jump(0.25); await page.waitForTimeout(500); await jump(0.9); await page.waitForTimeout(100); await settled(page); await home('after there and back')
    await jump(0); await page.waitForTimeout(100); await settled(page); await back('back at the top')
    // Turned round and back in the middle of it all
    await page.setViewportSize({ width: height, height: width }); await page.waitForTimeout(80)
    await page.setViewportSize({ width, height }); await page.waitForTimeout(200); await settled(page); await page.waitForTimeout(700); await back('turned and back')
    // Reloaded further down: the wordmark is simply there
    await jump(0.8); await page.reload(); await page.waitForSelector('.is-live'); await page.waitForTimeout(300)
    if (await page.evaluate(() => scrollY > innerHeight * 0.55)) await home('reloaded further down')
  } catch (e) { fail(`stopped: ${e.message.split('\n')[0]}`) }
  await page.close()
}
const queue = [...SIZES]
await Promise.all(Array.from({ length: WORKERS }, async () => {
  const browser = await open()
  while (queue.length) await check(browser, queue.shift())
  await browser.close()
}))
await server?.close()
console.log(failures.length ? failures.join('\n') : 'all well')
console.log(`${SIZES.length} sizes, ${NAMES.length} names, ${failures.length} failures. Pictures: ${outDir}`)
process.exit(failures.length ? 1 : 0)
