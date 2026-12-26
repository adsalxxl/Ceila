// Develops props and photographs from scripts/studio/out/ into public/studio/, and lists what is still missing.
//   node scripts/studio/develop.mjs props | light | products
import fs from 'node:fs'
import sharp from 'sharp'
import { unmix, grade, lift, print, GROUND } from './cut.mjs'
const root = new URL('../../', import.meta.url).pathname, raw = root + 'scripts/studio/out/', pub = root + 'public/studio/', what = process.argv[2]
const save = async (img, file, max, o = {}) => { let b; for (let q = 88; q >= 36; q -= 4) { b = await img.clone().webp({ quality: q, effort: 6, smartSubsample: true, ...o }).toBuffer(); if (b.length <= max) break } fs.writeFileSync(file, b); return Math.round(b.length / 1024) + ' kB' }
if (what === 'props') {
  fs.mkdirSync(pub + 'props', { recursive: true })
  for (const f of fs.readdirSync(raw + 'props').filter((f) => f.endsWith('.json') && (!process.argv[3] || process.argv[3].split(',').includes(f.slice(0, -5))))) {
    const n = f.slice(0, -5), { width: w, height: h } = await sharp(`${raw}props/${n}.png`).metadata()
    const shade = await (await unmix(`${raw}props/${n}.table.png`, w, h, 2, .06)).png().toBuffer()
    console.log(n, w, h, await save(sharp(await sharp(shade).composite([{ input: await (await print(`${raw}props/${n}.png`, w, h)).png().toBuffer() }]).png().toBuffer()), `${pub}props/${n}.webp`, 88000, { alphaQuality: 92 }))
  }
}

// soft light of a window with bars, falling across the table from the upper left: 1 = full light
export function daylight(w, h, deep = 1) {
  const out = new Float32Array(w * h), st = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w, v = y / h, d = u * .62 + v, c = u - v * .55              // d runs down the beam, c across it
    const beam = st(.02, .34, c + .52) * (1 - st(.66, 1.12, c)), bar = 1 - .55 * Math.exp(-(((c - .18) / .055) ** 2)) - .40 * Math.exp(-(((d - .92) / .07) ** 2)) * beam
    const fall = 1 - .42 * st(.35, 1.6, d); out[y * w + x] = 1 - deep * (1 - Math.max(0, Math.min(1, .30 + .70 * beam * bar * fall)))
  }
  return out
}
if (what === 'light') {
  const w = 1000, h = 1000, f = daylight(w, h), o = Buffer.alloc(w * h * 3); let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - .5
  for (let i = 0; i < w * h; i++) { const t = 1 - f[i]; o[i * 3] = 255 - t * 26 + rnd(); o[i * 3 + 1] = 255 - t * 62 + rnd(); o[i * 3 + 2] = 255 - t * 60 + rnd() }
  console.log('light', await save(sharp(o, { raw: { width: w, height: h, channels: 3 } }).blur(9), pub + 'light.webp', 30000))
}
if (what === 'products') {
  fs.mkdirSync(pub + 'products', { recursive: true }); const only = process.argv[3], dir = process.argv[4] || pub + 'products/'
  for (const f of fs.readdirSync(raw + 'products').filter((f) => /\.mask\.png$/.test(f) && (!only || f.startsWith(only)))) {
    const n = f.replace('.mask.png', ''), read = (p, ch) => sharp(p).toColourspace('srgb').raw({ depth: 'float' }).toBuffer({ resolveWithObject: true })
    const a = await read(`${raw}products/${n}.png`), m = await read(`${raw}products/${n}.mask.png`), W = a.info.width, H = a.info.height, ca = a.info.channels
    const p = new Float32Array(a.data.buffer, a.data.byteOffset, W * H * ca), q = new Float32Array(m.data.buffer, m.data.byteOffset, W * H * m.info.channels), cm = m.info.channels
    // the lit table is the brightest table there is: the 97th percentile of what is no object
    const g = [0, 1, 2].map((c) => { const v = []; for (let i = 0; i < W * H; i += 37) if (q[i * cm + cm - 1] < 1) v.push(p[i * ca + c]); v.sort((x, y) => x - y); return v[(v.length * .8) | 0] })
    const f0 = daylight(W, H, .55), o = Buffer.alloc(W * H * 3); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - .5
    for (let i = 0; i < W * H; i++) {
      const k = q[i * cm + cm - 1] / 255, t = [0, 1, 2].map((c) => p[i * ca + c]), r = grade(t.map((v, c) => v / g[c])), d = 1 - f0[i], e = 1 - .55 * k, L = [1 - d * .10 * e, 1 - d * .24 * e, 1 - d * .235 * e]
      for (let c = 0; c < 3; c++) o[i * 3 + c] = Math.max(0, Math.min(255, Math.round(((1 - k) * r[c] * GROUND[c] + k * lift(t[c])) * L[c] * (c ? 1.012 : 1.01) + rnd())))
    }
    console.log(n, W, H, await save(sharp(o, { raw: { width: W, height: H, channels: 3 } }), dir + n + '.webp', 118000))
  }
}
