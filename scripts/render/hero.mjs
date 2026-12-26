// The two hero stills, taken from the live strand itself so that it can take over without a jump.
// Needs the dev server: npm run dev -- --port 5199   then: node scripts/render/hero.mjs [http://localhost:5199]
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
const base = process.argv[2] || 'http://localhost:5199'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] })
await Promise.all([['hero-still', 1440, 900, [0, -144, 364, -144], 1.34, 663], ['hero-still-phone', 390, 844, [76, 0, 375, 0], 2, 469]].map(async ([name, width, height, insets, ratio, clear]) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: ratio })
  await page.goto(`${base}/strand-lab.html?bare&still&home&ratio=${ratio}&insets=${insets}&clear=${clear}`)
  await page.waitForFunction('window.__ready')
  const data = await page.evaluate(async () => { const u = new Uint8Array(await (await window.strand.still(0.7)).arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s) })
  const file = Buffer.from(data, 'base64'); writeFileSync(new URL(`../../public/products/${name}.webp`, import.meta.url), file); console.log(name, Math.round(file.length / 1024) + ' KB')
}))

// The picture for shared links: the same strand over the shop's own headline and logo.
{
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  await page.goto(`${base}/strand-lab.html?bare&still&home&ratio=2&insets=0,-120,216,-120&clear=430`); await page.waitForFunction('window.__ready')
  const strand = await page.evaluate(async () => { const b = await window.strand.still(0.9); return new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b) }) })
  await page.goto(base); await page.evaluate(async (strand) => {
    const logo = document.querySelector('.head-logo').innerHTML, words = document.querySelector('.hero h1').innerHTML
    document.body.innerHTML = `<div style="position:fixed;inset:0;z-index:99;background:var(--blush);color:var(--cherry)"><img src="${strand}" style="position:absolute;inset:0;width:1200px;height:630px"><div class="head-logo" id="share-logo" style="position:absolute;left:64px;bottom:58px">${logo}</div><div class="hero" style="position:absolute;inset:auto 64px 50px auto;display:block;padding:0;min-block-size:0"><h1 style="font-size:49px;line-height:1.2">${words}</h1></div></div>`
    const svg = document.querySelector('#share-logo svg'); svg.style.cssText = 'height:118px;width:auto;display:block'; await document.fonts.ready; await document.querySelector('img').decode()
  }, strand)
  const file = await page.screenshot({ type: 'jpeg', quality: 88 }); writeFileSync(new URL('../../public/social.jpg', import.meta.url), file); console.log('social', Math.round(file.length / 1024) + ' KB')
}
await browser.close()
