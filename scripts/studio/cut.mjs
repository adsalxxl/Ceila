// Turns the raw renders of sprites.py into public/studio/sprites/*.webp and src/necklace/sprites.json.
//   node scripts/studio/cut.mjs            converts what is there and lists what is missing
import fs from 'node:fs'
import sharp from 'sharp'
const root = new URL('../../', import.meta.url).pathname, raw = root + 'scripts/studio/out/sprites/', out = root + 'public/studio/sprites/'
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(root + 'src/necklace', { recursive: true })
export const GROUND = [0xF6, 0xD3, 0xD1]
const UNIT = 160

/** picture of a shaded table -> transparent layer that gives the same shade over any pale ground */
export async function unmix(file, w, h, blur = 1.6) {
  const { data, info } = await sharp(file).removeAlpha().resize(w, h, { kernel: 'cubic' }).blur(blur).toColourspace('srgb').raw({ depth: 'float' }).toBuffer({ resolveWithObject: true })
  const px = new Float32Array(data.buffer, data.byteOffset, data.length / 4), n = info.width * info.height, W = info.width, H = info.height
  // the empty table, from the top left corner where no shadow falls
  const g = [0, 1, 2].map((c) => { let s = 0, k = 0; for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) { s += px[(y * W + x) * 3 + c]; k++ } return s / k })
  const o = Buffer.alloc(n * 4)
  for (let i = 0; i < n; i++) {
    const t = [0, 1, 2].map((c) => px[i * 3 + c] / g[c] * GROUND[c]), x = i % W, y = (i / W) | 0
    const lack = Math.max(...t.map((v, c) => 1 - v / GROUND[c])), glow = Math.max(...t.map((v, c) => (v - GROUND[c]) / (255 - GROUND[c])))
    let a = Math.min(1, Math.max(lack * 1.55, glow * 1.3, 0)); const soft = Math.min(1, Math.max(0, (a - .012) / .03))
    const edge = Math.min(1, x / 12, y / 12, (W - 1 - x) / 12, (H - 1 - y) / 12)
    for (let c = 0; c < 3; c++) o[i * 4 + c] = a < .004 ? [150, 70, 80][c] : Math.max(0, Math.min(255, Math.round((t[c] - GROUND[c] * (1 - a)) / a)))
    o[i * 4 + 3] = Math.round(255 * a * soft * edge)
  }
  return sharp(o, { raw: { width: W, height: H, channels: 4 } })
}
const small = async (img, file, max) => { let b; for (let q = 88; q >= 40; q -= 6) { b = await img.clone().webp({ quality: q, alphaQuality: Math.max(80, q), effort: 6, smartSubsample: true }).toBuffer(); if (b.length <= max) break } fs.writeFileSync(file, b); return b.length }

const r2 = (v) => +v.toFixed(2)
const metas = fs.readdirSync(raw).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))
const pieces = {}, heavy = []
const one = async (key) => {
  const m = JSON.parse(fs.readFileSync(raw + key + '.json')), k = UNIT / m.px, s = await sharp(raw + key + '.png').metadata(), w = Math.round(s.width * k), h = Math.round(s.height * k), letter = key.startsWith('letter-')
  const p = { w, h, cx: r2(m.cx * k), cy: r2(m.cy * k), len: m.len }
  const size = await small(sharp(raw + key + '.png').resize(w, h, { kernel: 'lanczos3', fit: 'fill' }), out + key + '.webp', letter ? 13500 : 19500); if (size > (letter ? 14e3 : 20e3)) heavy.push(`${key} ${size}`)
  if (m.shadow) {
    const q = await sharp(raw + key + '.shadow.png').metadata(), sw = Math.round(q.width * 2 * k), sh = Math.round(q.height * 2 * k), name = letter ? 'letter' : key
    await small(await unmix(raw + key + '.shadow.png', sw, sh), out + name + '.shadow.webp', 9000); p.shadow = { w: sw, h: sh, dx: r2(m.shadow.dx * k), dy: r2(m.shadow.dy * k) }
  }
  if (m.glyph) p.glyph = Object.fromEntries(Object.entries(m.glyph).map(([a, v]) => [a, r2(v * k)]))
  pieces[key] = p
}
if (process.argv[1].endsWith('cut.mjs')) {
  const q = [...metas]; await Promise.all(Array.from({ length: 6 }, async () => { while (q.length) await one(q.pop()) }))
  const ls = pieces['letter-c']?.shadow; for (const [k, p] of Object.entries(pieces)) if (k.startsWith('letter-') && ls) { p.shadow = ls; p.shadowFile = 'letter' }
  const variants = {}; for (const k of Object.keys(pieces).sort()) { const m = k.match(/^(pearl-\w+)-[bcd]$/); if (m) (variants[m[1]] ??= [m[1]]).push(k) }
  const sorted = Object.fromEntries(Object.keys(pieces).sort().map((k) => [k, pieces[k]]))
  fs.writeFileSync(root + 'src/necklace/sprites.json', '{\n  "unit": ' + UNIT + ',\n  "variants": ' + JSON.stringify(variants) + ',\n  "pieces": {\n' + Object.entries(sorted).map(([k, p]) => `    ${JSON.stringify(k)}: ${JSON.stringify(p)}`).join(',\n') + '\n  }\n}\n')
  console.log(Object.keys(pieces).length, 'pieces;', heavy.length ? 'too heavy: ' + heavy.join(', ') : 'all within weight')
}
