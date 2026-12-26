// The two hero stills, taken from the live strand itself so that it can take over without a jump.
// Needs the dev server: npm run dev -- --port 5199   then: node scripts/render/hero.mjs [http://localhost:5199]
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
const base = process.argv[2] || 'http://localhost:5199'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] })
await Promise.all([['hero-still', 1440, 900, [0, -144, 356, -144], 1.34], ['hero-still-phone', 390, 844, [0, -51, 375, -51], 2]].map(async ([name, width, height, insets, ratio]) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: ratio })
  await page.goto(`${base}/strand-lab.html?bare&still&home&ratio=${ratio}&insets=${insets}`)
  await page.waitForFunction('window.__ready')
  const data = await page.evaluate(async () => { const u = new Uint8Array(await (await window.strand.still(0.7)).arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s) })
  const file = Buffer.from(data, 'base64'); writeFileSync(new URL(`../../public/products/${name}.webp`, import.meta.url), file); console.log(name, Math.round(file.length / 1024) + ' KB')
}))
await browser.close()
