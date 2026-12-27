// Turns the raw renders of sprites.py into public/studio/sprites/*.webp and src/necklace/sprites.json.
//   node scripts/studio/cut.mjs            converts what is there and lists what is missing
import fs from 'node:fs'
import sharp from 'sharp'
const root = new URL('../../', import.meta.url).pathname, raw = root + 'scripts/studio/out/sprites/', out = root + 'public/studio/sprites/'
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(root + 'src/necklace', { recursive: true })
export const GROUND = [0xF6, 0xD3, 0xD1]
const UNIT = 160

/** how the shade on the table is graded, everywhere: rosy instead of grey, and red light under glass a little stronger */
export function grade(r) {
  const glow = Math.max(1, r[0] / Math.max(.05, r[1])), k = glow > 1.06 ? (1 / glow) ** .45 * 1.06 ** .45 : 1
  return [r[0] < 1 ? r[0] ** .56 : r[0], r[1] ** .94 * k, r[2] ** .92 * k]
}
/** the print: things on the table a touch brighter, like a well exposed photograph; the same for sprites, props and products */
export const lift = (v) => 255 * (1 - (1 - Math.min(1, v / 255)) ** 1.24)
const LUT = Buffer.from(Array.from({ length: 256 }, (_, i) => Math.round(lift(i))))
export async function print(file, w, h) {
  const { data, info } = await sharp(file).resize(w, h, { kernel: 'lanczos3', fit: 'fill' }).ensureAlpha().raw({ depth: 'uchar' }).toBuffer({ resolveWithObject: true })
  for (let i = 0; i < data.length; i++) if (i % 4 !== 3) data[i] = LUT[data[i]]
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
}
/** picture of a shaded table -> transparent layer that gives the same shade over any pale ground */
export async function unmix(file, w, h, blur = 1.6, floor = .03) {
  const { data, info } = await sharp(file).removeAlpha().resize(w, h, { kernel: 'cubic' }).blur(blur).toColourspace('srgb').raw({ depth: 'float' }).toBuffer({ resolveWithObject: true })
  const px = new Float32Array(data.buffer, data.byteOffset, data.length / 4), n = info.width * info.height, W = info.width, H = info.height
  // the empty table, from the top left corner where no shadow falls
  const g = [0, 1, 2].map((c) => { let s = 0, k = 0; for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) { s += px[(y * W + x) * 3 + c]; k++ } return s / k })
  const al = new Float32Array(n), pre = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    const t = grade([0, 1, 2].map((c) => px[i * 3 + c] / g[c])).map((v, c) => v * GROUND[c]), x = i % W, y = (i / W) | 0
    const lack = Math.max(...t.map((v, c) => 1 - v / GROUND[c]))        // red light takes green and blue away, so this holds for the glow too
    const a = Math.min(1, Math.max(lack * 1.7, 0)), edge = Math.min(1, x / 30, y / 30, (W - 1 - x) / 30, (H - 1 - y) / 30), k = a * a + 1e-6
    al[i] = Math.max(0, a - floor) / (1 - floor) * edge
    for (let c = 0; c < 3; c++) pre[i * 4 + c] = k * Math.max(0, Math.min(255, a < .01 ? [170, 84, 88][c] : (t[c] - GROUND[c] * (1 - a)) / a))
    pre[i * 4 + 3] = k
  }
  // the colour of the shade is smoothed over its neighbourhood and runs on where there is none: no steps where shadows overlap
  for (const R of [5, 5]) for (const [step, len, lines, next] of [[1, W, H, W], [W, H, W, 1]]) for (let l = 0; l < lines; l++) for (let c = 0; c < 4; c++) {
    const row = new Float64Array(len + 1); for (let q = 0; q < len; q++) row[q + 1] = row[q] + pre[(l * next + q * step) * 4 + c]
    for (let q = 0; q < len; q++) { const a = Math.max(0, q - R), b = Math.min(len, q + R + 1); pre[(l * next + q * step) * 4 + c] = (row[b] - row[a]) / (b - a) }
  }
  const o = Buffer.alloc(n * 4)
  for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) o[i * 4 + c] = Math.round(pre[i * 4 + c] / pre[i * 4 + 3]); o[i * 4 + 3] = Math.round(255 * al[i]) }
  return sharp(o, { raw: { width: W, height: H, channels: 4 } })
}
const small = async (img, file, max, alpha) => { let b; for (let q = 86; q >= 30; q -= 8) { b = await img.clone().webp({ quality: q, alphaQuality: alpha ?? Math.max(82, q), effort: 4, smartSubsample: true }).toBuffer(); if (b.length <= max) break } fs.writeFileSync(file, b); return b.length }

const r2 = (v) => +v.toFixed(2)
const metas = (fs.existsSync(raw) ? fs.readdirSync(raw) : []).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))
const pieces = {}, heavy = []
const memo = root + 'scripts/studio/out/cut/', self = fs.statSync(new URL(import.meta.url)).mtimeMs; fs.mkdirSync(memo, { recursive: true })
const one = async (key) => {
  const old = memo + key + '.json'      // only what is new is converted again; --all does everything
  if (!process.argv.includes('--all') && fs.existsSync(old) && fs.statSync(old).mtimeMs > Math.max(self, fs.statSync(raw + key + '.json').mtimeMs)) { pieces[key] = JSON.parse(fs.readFileSync(old)); return }
  const m = JSON.parse(fs.readFileSync(raw + key + '.json')), k = UNIT / m.px, s = await sharp(raw + key + '.png').metadata(), w = Math.round(s.width * k), h = Math.round(s.height * k), letter = key.startsWith('letter-')
  const p = { w, h, cx: r2(m.cx * k), cy: r2(m.cy * k), len: m.len }
  const size = await small(await print(raw + key + '.png', w, h), out + key + '.webp', letter ? 13500 : 19500); if (size > (letter ? 14e3 : 20e3)) heavy.push(`${key} ${size}`)
  if (m.shadow) {
    const q = await sharp(raw + key + '.shadow.png').metadata(), sw = Math.round(q.width * 2 * k), sh = Math.round(q.height * 2 * k), name = letter ? 'letter' : key
    await small(await unmix(raw + key + '.shadow.png', sw, sh), out + name + '.shadow.webp', 14000, 100); p.shadow = { w: sw, h: sh, dx: r2(m.shadow.dx * k), dy: r2(m.shadow.dy * k) }
  }
  if (m.glyph) p.glyph = Object.fromEntries(Object.entries(m.glyph).map(([a, v]) => [a, r2(v * k)]))
  pieces[key] = p; fs.writeFileSync(old, JSON.stringify(p))
}
if (process.argv[1].endsWith('cut.mjs')) {
  let before = {}; try { before = JSON.parse(fs.readFileSync(root + 'src/necklace/sprites.json')).pieces } catch {}
  const q = [...metas]; await Promise.all(Array.from({ length: 6 }, async () => { while (q.length) { const k = q.pop(); try { await one(k) } catch (e) { if (before[k]) pieces[k] = before[k]; console.log('not ready:', k, e.message.split('\n')[0]) } } }))
  const ls = pieces['letter-c']?.shadow; for (const [k, p] of Object.entries(pieces)) if (k.startsWith('letter-') && ls) { p.shadow = { ...ls }; p.shadowFile = 'letter' }
  const variants = {}; for (const k of Object.keys(pieces).sort()) { const m = k.match(/^(pearl-\w+)-[bcd]$/); if (m) (variants[m[1]] ??= [m[1]]).push(k) }
  const sorted = Object.fromEntries(Object.keys(pieces).sort().map((k) => [k, pieces[k]]))
  fs.writeFileSync(root + 'src/necklace/sprites.json', '{\n  "unit": ' + UNIT + ',\n  "variants": ' + JSON.stringify(variants) + ',\n  "pieces": {\n' + Object.entries(sorted).map(([k, p]) => `    ${JSON.stringify(k)}: ${JSON.stringify(p)}`).join(',\n') + '\n  }\n}\n')
  console.log(Object.keys(pieces).length, 'pieces;', heavy.length ? 'too heavy: ' + heavy.join(', ') : 'all within weight')
}
