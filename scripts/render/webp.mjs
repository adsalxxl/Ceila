// .render/out/*.png -> public/products and public/pieces as webp, with the shadow softened and warmed from black to wine.
// node scripts/render/webp.mjs [name ...]
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = new URL('../../', import.meta.url)
const src = new URL('.render/out/', root)
const only = process.argv.slice(2)
const list = [...readdirSync(src).filter((f) => f.endsWith('.png')), ...(existsSync(new URL('piece/', src)) ? readdirSync(new URL('piece/', src)).map((f) => 'piece/' + f) : [])]
  .map((f) => f.replace('.png', '')).filter((n) => !only.length || only.some((o) => n.startsWith(o)))

for (const name of list) {
  const piece = name.startsWith('piece/'); const limit = piece ? 16e3 : 90e3
  const { data: p, info } = await sharp(fileURLToPath(new URL(name + '.png', src))).toColourspace('srgb').ensureAlpha().raw({ depth: 'uchar' }).toBuffer({ resolveWithObject: true })
  const w = info.width, h = info.height
  // Pure shadow is black with some alpha: soften it, let it end cleanly before the edge of the picture, make it wine.
  const dark = new Uint8Array(w * h); let row = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) { dark[i] = p[i * 4 + 3] < 245 && Math.max(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]) < 14 ? 1 : 0; row[i] = dark[i] ? p[i * 4 + 3] : 0 }
  const R = Math.max(1, Math.round(w / 120))
  for (const step of [1, w, 1, w]) { // four box passes, only among shadow pixels
    const next = new Float32Array(w * h)
    for (let y = 0; y < h; y++) for (let u = 0; u < w; u++) {
      const i = y * w + u; if (!dark[i]) continue; let n = 0, t = 0; const at = step === 1 ? u : y, end = step === 1 ? w : h
      for (let k = -R; k <= R; k++) { if (at + k < 0 || at + k >= end) { n++; continue } const j = i + k * step; if (dark[j]) { t += row[j]; n++ } }
      next[i] = t / n
    }
    row = next
  }
  for (let i = 0; i < w * h; i++) {
    const q = i * 4, a = p[q + 3]
    if (dark[i]) {
      const u = (i % w) / w, v = Math.floor(i / w) / h; const e = Math.min(1, Math.min(u, 1 - u, v, 1 - v) / 0.08)
      p[q] = 92; p[q + 1] = 12; p[q + 2] = 34; const k = Math.max(0, row[i] - 14) * 0.62 * e * e * (3 - 2 * e); p[q + 3] = Math.round(k / 2) * 2
    } else if (a > 247) p[q + 3] = 255
    else if (a) { const m = Math.max(p[q], p[q + 1], p[q + 2]); if (m < 70) { const k = 1 - m / 70; p[q] += k * 80; p[q + 1] += k * 10; p[q + 2] += k * 30 } p[q + 3] = Math.round(a / 4) * 4 }
  }
  // Pale glass and soft focus leave grain in the alpha, which does not compress: even it out among such pixels only.
  const even = () => {
    const glass = (i) => p[i * 4 + 3] > 0 && p[i * 4 + 3] < 250 && !dark[i]; const next = new Map()
    for (let y = 3; y < h - 3; y++) for (let u = 3; u < w - 3; u++) {
      const i = y * w + u; if (!glass(i)) continue; const t = [0, 0, 0, 0]; let n = 0, all = 0
      for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const j = i + a * w + b; all++; if (glass(j)) { n++; for (let c = 0; c < 4; c++) t[c] += p[j * 4 + c] } }
      if (n / all > 0.7) next.set(i, t.map((c) => c / n)) // inside only: outlines stay sharp
    }
    for (const [i, t] of next) p[i * 4 + 3] = Math.round(t[3] / 6) * 6
  }
  let out, quality = 90, evened = false, size = w
  for (; ; quality -= 5) {
    out = await sharp(p, { raw: { width: w, height: h, channels: 4 } }).resize(size).webp({ quality, alphaQuality: 88, smartSubsample: true, effort: 5 }).toBuffer()
    if (out.length <= limit * 1.06) break
    if (quality <= 60) { // softness and glass cost bytes: first even them out, then a slightly smaller picture rather than a coarse one
      if (!evened) { even(); evened = true } else size = Math.round(size * 0.9)
      if (size < w * 0.6) break
      quality = 80
    }
  }
  const file = new URL(piece ? `public/pieces/${name.slice(6)}.webp` : `public/products/${name}.webp`, root)
  mkdirSync(new URL('.', file), { recursive: true }); writeFileSync(file, out); console.log(name, Math.round(out.length / 1024) + ' KB', 'q' + quality, size + 'px')
}
