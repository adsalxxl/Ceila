// Letters for the beads. c e i l a are the outlines of images/logo.svg, untouched; the other 21 come from the companion face.
// DM Serif Display (SIL Open Font License 1.1), chosen for its weight, terminals and x-height next to the logo.
//   node scripts/studio/glyphs.mjs DMSerifDisplay-Regular.ttf   writes scripts/studio/glyphs.json (units of one pearl, y up, box centred on 0,0)
import fs from 'node:fs'
import opentype from 'opentype.js'
const root = new URL('../../', import.meta.url).pathname
const FACE = process.argv[2]; if (!FACE) throw new Error('give the path of DM Serif Display as ttf')
const svg = fs.readFileSync(root + 'images/logo.svg', 'utf8')
const d = svg.match(/ d="(m 65[^"]+)"/)[1]

// svg path -> contours of absolute M L C commands
function parse(d) {
  const tok = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g); let i = 0, x = 0, y = 0, sx = 0, sy = 0, c = '', out = [], cur
  const n = () => +tok[i++]
  while (i < tok.length) {
    if (/[a-zA-Z]/.test(tok[i])) c = tok[i++]
    const r = c === c.toLowerCase(), C = c.toUpperCase(), ox = r ? x : 0, oy = r ? y : 0
    if (C === 'Z') { x = sx; y = sy; continue }
    if (C === 'M') { x = ox + n(); y = oy + n(); sx = x; sy = y; out.push(cur = [['M', x, y]]); c = r ? 'l' : 'L' }
    else if (C === 'L') { x = ox + n(); y = oy + n(); cur.push(['L', x, y]) }
    else if (C === 'H') { x = ox + n(); cur.push(['L', x, y]) }
    else if (C === 'V') { y = oy + n(); cur.push(['L', x, y]) }
    else if (C === 'C') { const p = [n(), n(), n(), n(), n(), n()].map((v, k) => v + (k % 2 ? oy : ox)); x = p[4]; y = p[5]; cur.push(['C', ...p]) }
    else throw new Error('command ' + c)
  }
  return out
}
const [c, e, a, iStem, eHole, aHole, l] = parse(d)
const k = 0.5522847498, [ex, ey, rx, ry] = [96.770981, 35.288448, 4.1780615, 3.9022329]
const dot = [['M', ex + rx, ey], ['C', ex + rx, ey + k * ry, ex + k * rx, ey + ry, ex, ey + ry], ['C', ex - k * rx, ey + ry, ex - rx, ey + k * ry, ex - rx, ey], ['C', ex - rx, ey - k * ry, ex - k * rx, ey - ry, ex, ey - ry], ['C', ex + k * rx, ey - ry, ex + rx, ey - k * ry, ex + rx, ey]]
const logo = { c: [c], e: [e, eHole], i: [iStem, dot], l: [l], a: [a, aHole] }

export function box(cs) {
  let b = [1e9, 1e9, -1e9, -1e9], x = 0, y = 0
  const add = (px, py) => { b = [Math.min(b[0], px), Math.min(b[1], py), Math.max(b[2], px), Math.max(b[3], py)] }
  for (const q of cs.flat()) {
    const p = q.slice(1)
    if (q[0] === 'C') for (let t = 0; t <= 1; t += 1 / 64) { const m = 1 - t, f = (s, i) => m ** 3 * s + 3 * m * m * t * p[i] + 3 * m * t * t * p[i + 2] + t ** 3 * p[i + 4]; add(f(x, 0), f(y, 1)) }
    x = p.at(-2); y = p.at(-1); add(x, y)
  }
  return b
}
const S = 1.0 / (box(logo.l)[3] - box(logo.l)[1])        // the l is one pearl high, everything else in proportion
const xh = (box(logo.e)[3] - box(logo.e)[1]) * S         // height of the e, overshoot included
const place = (cs, s, src) => {
  const b = box(cs), mx = (b[0] + b[2]) / 2, my = (b[1] + b[3]) / 2, w = (b[2] - b[0]) * s, h = (b[3] - b[1]) * s
  const f = src === 'logo' ? 1 : Math.min(1, Math.sqrt(.88 / ((w / 2 / .495) ** 2 + (h / 2 / .67) ** 2)))      // must stand clear of the rim
  return { src, w: w * f, h: h * f, scale: f, contours: cs.map((q) => q.map(([o, ...p]) => [o, ...p.map((v, i) => +((i % 2 ? my - v : v - mx) * s * f).toFixed(5))])) }
}
const out = {}
for (const [n, cs] of Object.entries(logo)) out[n] = place(cs, S, 'logo')
const font = opentype.loadSync(FACE)
const contours = (ch) => {
  const cs = []; let x, y
  for (const q of font.charToGlyph(ch).getPath(0, 0, 1000).commands) {
    if (q.type === 'M') cs.push([['M', q.x, q.y]])
    else if (q.type === 'L') cs.at(-1).push(['L', q.x, q.y])
    else if (q.type === 'C') cs.at(-1).push(['C', q.x1, q.y1, q.x2, q.y2, q.x, q.y])
    else if (q.type === 'Q') cs.at(-1).push(['C', x + (q.x1 - x) * 2 / 3, y + (q.y1 - y) * 2 / 3, q.x + (q.x1 - q.x) * 2 / 3, q.y + (q.y1 - q.y) * 2 / 3, q.x, q.y])
    if (q.type !== 'Z') { x = q.x; y = q.y }
  }
  return cs
}
const eb = box(contours('e')), fs2 = xh / (eb[3] - eb[1])
for (const ch of 'bdfghjkmnopqrstuvwxyz') out[ch] = place(contours(ch), fs2, 'face')
fs.writeFileSync(root + 'scripts/studio/glyphs.json', JSON.stringify(out))
console.log('x height', xh.toFixed(3), Object.entries(out).map(([n, g]) => `${n} ${g.w.toFixed(2)}x${g.h.toFixed(2)}${g.scale < 1 ? '*' + g.scale.toFixed(2) : ''}`).join('  '))
