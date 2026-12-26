// The three given photographs as 4:5 pictures: cropped, a little lighter, their white point moved towards the blush of the table. Nothing is added.
// The originals are 400 to 514 px wide, so 800 x 1000 is the most that makes sense; there is no close second view.
import fs from 'node:fs'
import sharp from 'sharp'
const root = new URL('../../', import.meta.url).pathname, out = root + 'public/studio/products/'; fs.mkdirSync(out, { recursive: true })
for (const [file, slug, left, top, width, height, gain] of [['handmade-charm', 'lily-bag-charm', 0, 90, 460, 575, 1.10], ['mug', 'cherry-mug', 4, 0, 393, 491, 1.12], ['jewelry-box', 'jewellery-box', 118, 0, 306, 383, 1.16]]) {
  const b = await sharp(`${root}images/${file}.png`).removeAlpha().extract({ left, top, width, height }).resize(800, 1000, { kernel: 'lanczos3', fit: 'fill' }).gamma(1.15)
    .linear([gain, gain * .975, gain * .965], [6, 3, 4]).modulate({ saturation: .94 }).sharpen({ sigma: 1.1, m1: .4, m2: 1.2 }).webp({ quality: 82, effort: 6 }).toBuffer()
  fs.writeFileSync(`${out}${slug}-1.webp`, b); console.log(slug, Math.round(b.length / 1024) + ' kB')
}
