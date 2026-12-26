// Turns the raw renders of fittings.py into public/studio/sprites/*.webp and src/necklace/fittings.json.
import fs from 'node:fs'
import sharp from 'sharp'
const root = new URL('../../', import.meta.url).pathname, raw = root + 'scripts/studio/out/fittings/', out = root + 'public/studio/sprites/'
fs.mkdirSync(root + 'scripts/studio/out/sprites', { recursive: true }) // cut.mjs looks into it
const { print, unmix } = await import('./cut.mjs')
const UNIT = 160, r2 = (v) => +v.toFixed(2), pieces = {}
for (const f of fs.readdirSync(raw).filter((n) => n.endsWith('.json')).sort()) {
  const key = f.slice(0, -5), m = JSON.parse(fs.readFileSync(raw + f)), k = UNIT / m.px
  const s = await sharp(raw + key + '.png').metadata(), w = Math.round(s.width * k), h = Math.round(s.height * k)
  const q = await sharp(raw + key + '.shadow.png').metadata(), sw = Math.round(q.width * 2 * k), sh = Math.round(q.height * 2 * k)
  await (await print(raw + key + '.png', w, h)).webp({ quality: 84, alphaQuality: 90, smartSubsample: true }).toFile(out + key + '.webp')
  await (await unmix(raw + key + '.shadow.png', sw, sh)).webp({ quality: 70, alphaQuality: 100 }).toFile(out + key + '.shadow.webp')
  pieces[key] = { w, h, cx: r2(m.cx * k), cy: r2(m.cy * k), len: 0, shadow: { w: sw, h: sh, dx: r2(m.shadow.dx * k), dy: r2(m.shadow.dy * k) } }
}
fs.writeFileSync(root + 'src/necklace/fittings.json', '{\n' + Object.entries(pieces).map(([k, p]) => `  ${JSON.stringify(k)}: ${JSON.stringify(p)}`).join(',\n') + '\n}\n')
console.log(Object.keys(pieces).join(' '))
