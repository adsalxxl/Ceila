// A still of the hero, only for judging the pictures together: node scripts/studio/hero-test.mjs out.png (never committed)
import fs from 'node:fs'
import sharp from 'sharp'
const root = new URL('../../', import.meta.url).pathname, st = root + 'public/studio/', { pieces } = JSON.parse(fs.readFileSync(root + 'src/necklace/sprites.json')), W = 1408, H = 1160, U = 54, k = U / 160
const P = 'pearl-white', v = (i) => ['', '-b', '-c', '-d'][(i * 7 + (i >> 2)) % 4], h = [P, P, 'glass-cherry', P, P, 'spacer-gold', 'glass-blush', 'spacer-gold', P, P, 'small-pearl-white']   // from the side towards the name
const up = [P, P, P, P, 'spacer-gold', 'glass-blush', 'glass-cherry', P, P, P, P, P, P, P], side = [...[...h].reverse(), ...up], name = [...'ceila'].map((c) => 'letter-' + c)
// loop: from the middle of the name to beyond the top edge
const C = [[704, 852], [860, 835], [985, 765], [1075, 655], [1108, 520], [1075, 395], [985, 290], [880, 215], [818, 110], [830, -40]], Q = []
for (let i = 0; i < C.length - 1; i++) for (let s = 0; s < 40; s++) { const t = s / 40, p = [-1, 0, 1, 2].map((d) => i + d < 0 ? [2 * C[0][0] - C[1][0], C[1][1]] : C[Math.min(C.length - 1, i + d)]); Q.push([0, 1].map((a) => .5 * (2 * p[1][a] + (p[2][a] - p[0][a]) * t + (2 * p[0][a] - 5 * p[1][a] + 4 * p[2][a] - p[3][a]) * t * t + (3 * p[1][a] - p[0][a] - 3 * p[2][a] + p[3][a]) * t ** 3))) }
const at = (s) => { const m = s < 0; s = Math.abs(s); for (let i = 1; i < Q.length; i++) { const dx = Q[i][0] - Q[i - 1][0], dy = Q[i][1] - Q[i - 1][1], d = Math.hypot(dx, dy); if (s <= d) { const x = Q[i - 1][0] + dx * s / d, y = Q[i - 1][1] + dy * s / d, a = Math.atan2(dy, dx); return m ? [2 * C[0][0] - x, y, -a] : [x, y, a] } s -= d } return [0, -500, 0] }
const list = []; let s = 0; const len = (id) => pieces[id].len * U
name.forEach((n, i) => { const [x, y, a] = at((i - 2) * len(n)); list.push([n, x, y, a]) })
for (const d of [1, -1]) { s = 2.5 * len('letter-c'); side.forEach((id, i) => { const n = id === P ? P + v(i + (d > 0 ? 3 : 0)) : id, [x, y, a] = at(d * (s + len(id) / 2)); s += len(id); list.push([n, x, y, a]) }) }
const shades = [], tops = [], sprite = async (id, x, y, a) => {
  const p = pieces[id], sh = p.shadow, d = st + 'sprites/', w = p.w * k, hh = p.h * k
  shades.push({ input: await sharp(`${d}${p.shadowFile || id}.shadow.webp`).resize(Math.round(sh.w * k)).toBuffer(), left: Math.round(x + sh.dx * k), top: Math.round(y + sh.dy * k) })
  const deg = a * 180 / Math.PI, r = await sharp(await sharp(`${d}${id}.webp`).png().toBuffer()).rotate(deg, { background: '#0000' }).toBuffer({ resolveWithObject: true }), ox = p.cx - p.w / 2, oy = p.cy - p.h / 2, rx = ox * Math.cos(a) - oy * Math.sin(a), ry = ox * Math.sin(a) + oy * Math.cos(a)
  tops.push({ input: await sharp(r.data).resize(Math.round(r.info.width * k)).toBuffer(), left: Math.round(x - (r.info.width / 2 + rx) * k), top: Math.round(y - (r.info.height / 2 + ry) * k) })
}
const [, , , , ] = process.argv
await sprite('cherry-cherry', 704, 876, 0); { const [x, y] = at(4.1 * U); await sprite('bow-gold', x, y + 6, -.1) }
for (const l of list.filter((l) => l[2] > -40)) await sprite(l[0], l[1], l[2], Math.max(-1.2, Math.min(1.2, l[3])))
const prop = async (n, x, y, w, rot = 0) => { let i = sharp(await sharp(`${st}props/${n}.webp`).png().toBuffer()); if (rot) i = sharp(await i.rotate(rot, { background: '#0000' }).png().toBuffer()); return { input: await i.resize(Math.round(w)).toBuffer(), left: Math.round(x), top: Math.round(y) } }
const props = await Promise.all([prop('dish', -330, 560, 690), prop('spool', -80, 40, 400), prop('ribbon-1', 1010, -150, 640), prop('ribbon-2', -190, 1010, 560), prop('cherries-1', 1130, 640, 460), prop('cherries-2', 1230, 420, 330), prop('beads-1', 150, 60, 240), prop('beads-2', 1090, 330, 200)])
// sharp cannot place outside the canvas: work on a larger table and cut
const M = 500, big = (l) => l.map((o) => ({ ...o, left: o.left + M, top: o.top + M })).filter((o) => o.left >= 0 && o.top >= 0)
const all = await sharp({ create: { width: W + 2 * M, height: H + 2 * M, channels: 3, background: '#F9DDD9' } }).composite([...big(props), ...big(shades), ...big(tops)]).png().toBuffer()
await sharp(await sharp(all).extract({ left: M, top: M, width: W, height: H }).png().toBuffer()).composite([{ input: await sharp(st + 'light.webp').resize(W, H, { fit: 'fill' }).toBuffer(), blend: 'multiply' }]).png().toFile(process.argv[2])
