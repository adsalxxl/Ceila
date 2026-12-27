// Develops the renders of ribbons.py into public/studio/sale/, each with its own soft shadow inside.   node scripts/studio/ribbons.mjs [name,name]
import fs from 'node:fs'
import sharp from 'sharp'
import { unmix, print } from './cut.mjs'
const root = new URL('../../', import.meta.url).pathname, raw = root + 'scripts/studio/out/ribbons/', out = root + 'public/studio/sale/'
fs.mkdirSync(out, { recursive: true })
// name: width in px of the finished file, quality
const SIZE = { 'corner-sale': [360, 80], 'corner-gone': [360, 80], 'sash-sale': [440, 80], 'sash-gone': [440, 80], 'bar-cherry': [2304, 74], 'bar-blush': [2304, 74], tag: [500, 82], eyelet: [96, 84], loop: [300, 84], tie: [240, 84], frame: [620, 82], dome: [310, 70] }
const only = process.argv[2]?.split(',')
for (const [n, [w, q]] of Object.entries(SIZE)) {
  if ((only && !only.includes(n)) || !fs.existsSync(`${raw}${n}.png`)) continue
  const m = await sharp(`${raw}${n}.png`).metadata(), h = Math.round((m.height * w) / m.width)
  let pic = await (await print(`${raw}${n}.png`, w, h)).png().toBuffer()
  if (n === 'dome') {
    // Only what shines: white, as strong as the reflection is.
    const { data } = await sharp(pic).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    for (let i = 0; i < data.length; i += 4) { const l = Math.max(0, (data[i] * 0.3 + data[i + 1] * 0.6 + data[i + 2] * 0.1 - 24) / 231); data[i + 3] = Math.round(data[i + 3] * Math.min(1, l * 0.72)); data[i] = 255; data[i + 1] = 250; data[i + 2] = 247 }
    pic = await sharp(data, { raw: { width: w, height: h, channels: 4 } }).blur(0.8).png().toBuffer()
  }
  const shade = `${raw}${n}.table.png`
  if (fs.existsSync(shade)) {
    // The ribbon of a corner stands over the edge of its card: the empty table is not in the top left corner of the picture.
    const under = n.startsWith('corner') || n === 'tie' ? await cornerShade(shade, w, h) : await (await unmix(shade, w, h, 2, 0.05)).png().toBuffer()
    pic = await sharp(under).composite([{ input: pic }]).png().toBuffer()
  }
  const b = await sharp(pic).webp({ quality: q, alphaQuality: 90, effort: 6, smartSubsample: true }).toBuffer()
  fs.writeFileSync(`${out}${n}.webp`, b)
  console.log(n, w, h, `${(b.length / 1024).toFixed(1)} kB`)
}
/** The shade on the card alone, measured against the card far from the ribbon. */
async function cornerShade(file, w, h) {
  const { data } = await sharp(file).ensureAlpha().resize(w, h, { kernel: 'cubic' }).blur(1.2).raw().toBuffer({ resolveWithObject: true })
  const at = ((h - 20) * w + w - 20) * 4, ground = [data[at], data[at + 1], data[at + 2]]
  for (let i = 0; i < data.length; i += 4) {
    const lack = Math.max(0, 0.93 - data[i + 1] / ground[1]), a = Math.min(1, lack * 1.25) * (data[i + 3] / 255)
    data[i] = 148; data[i + 1] = 58; data[i + 2] = 78; data[i + 3] = Math.round(255 * a)
  }
  return sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer()
}
