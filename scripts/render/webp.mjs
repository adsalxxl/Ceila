// .render/out/*.png -> public/products and public/pieces as webp, with the shadow warmed from black to wine.
// node scripts/render/webp.mjs [name ...]      (uses Chromium: CHROMIUM=/path or /usr/bin/chromium)
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const root = new URL('../../', import.meta.url)
const src = new URL('.render/out/', root)
const only = process.argv.slice(2)
const list = [...readdirSync(src).filter((f) => f.endsWith('.png')), ...(existsSync(new URL('piece/', src)) ? readdirSync(new URL('piece/', src)).map((f) => 'piece/' + f) : [])]
  .map((f) => f.replace('.png', '')).filter((n) => !only.length || only.some((o) => n.startsWith(o)))
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] })
const page = await browser.newPage()
await Promise.all(list.map(async (name) => {
  const piece = name.startsWith('piece/'); const limit = piece ? 14e3 : 90e3
  const { data, size, quality } = await page.evaluate(async ([b64, limit]) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode()
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0)
    const d = x.getImageData(0, 0, c.width, c.height); const p = d.data
    for (let i = 0; i < p.length; i += 4) {
      const a = p[i + 3]; if (!a) continue
      const m = Math.max(p[i], p[i + 1], p[i + 2])
      // a shadow is black with some alpha: make it wine, and let it end cleanly
      if (a < 250 && m < 70) { const k = (1 - m / 70); p[i] += k * 88; p[i + 1] += k * 10; p[i + 2] += k * 28; 
        if (m < 12) { // faint far shadow goes, and nothing may reach the edge of the picture
          const n = i / 4, u = (n % c.width) / c.width, v = Math.floor(n / c.width) / c.height; const e = Math.min(u, 1 - u, v * 0.8, (1 - v) * 0.8) / 0.045
          p[i + 3] = Math.max(0, a - 26) * 0.92 * Math.min(1, e) } }
    }
    x.putImageData(d, 0, 0)
    for (let q = 0.9; ; q -= 0.05) {
      const b = await new Promise((r) => c.toBlob(r, 'image/webp', q))
      if (b.size <= limit || q < 0.55) { const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return { data: btoa(s), size: b.size, quality: +q.toFixed(2) } }
    }
  }, [readFileSync(new URL(name + '.png', src)).toString('base64'), limit])
  const out = new URL(piece ? `public/pieces/${name.slice(6)}.webp` : `public/products/${name}.webp`, root)
  mkdirSync(new URL('.', out), { recursive: true }); writeFileSync(out, Buffer.from(data, 'base64')); console.log(name, Math.round(size / 1024) + ' KB', 'q' + quality)
}))
await browser.close()
