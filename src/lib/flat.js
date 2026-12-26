// A strand drawn flat: from the pictures of the single pieces where they exist, from plain discs where not.
// Used until the 3D strand is there, where WebGL is missing, and for bag lines without a picture.
import { hasPiece } from './catalogue.js'
import { colourOf, isCharm, isLetter } from './design.js'

const SIZE = { pearl: 1, 'small-pearl': 0.66, glass: 1, spacer: 0.42, letter: 1.06 }
const CHARM = 2.5
const step = (p) => (isCharm(p) ? 0.5 : SIZE[p.id] || 1)

const CURVE = {
  necklace: (w, h) => (t) => [w * (0.03 + 0.94 * t), h * (-0.02 + 0.74 * (1 - Math.pow(Math.abs(2 * t - 1), 2.3)))],
  bracelet: (w, h) => (t) => { const a = Math.PI * (2 * t + 0.5) + Math.PI; const r = Math.min(w * 0.42, h * 0.56); return [w / 2 - r * Math.cos(a), h * 0.43 + r * 0.66 * Math.sin(a)] },
  'phone-strap': (w, h) => (t) => { const a = Math.PI * (2 * t + 0.5) + Math.PI; const r = Math.min(w * 0.3, h * 0.36); return [w / 2 - r * 0.74 * Math.cos(a), h * 0.48 + r * 1.1 * Math.sin(a)] },
  'bag-charm': (w, h) => (t) => [w / 2, h * (0.04 + 0.78 * t)],
}

export function flatStrand(design, w, h, { thread = '#c9a253', select = -1, bead = 0.085 } = {}) {
  const curve = CURVE[design.base](w, h)
  const N = 240
  const pts = Array.from({ length: N + 1 }, (_, i) => curve(i / N))
  const len = [0]
  for (let i = 1; i <= N; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  const total = len[N]
  const at = (d) => {
    let i = len.findIndex((l) => l >= d)
    if (i < 1) i = 1
    const f = (d - len[i - 1]) / (len[i] - len[i - 1] || 1)
    return [pts[i - 1][0] + f * (pts[i][0] - pts[i - 1][0]), pts[i - 1][1] + f * (pts[i][1] - pts[i - 1][1])]
  }
  const need = design.pieces.reduce((n, p) => n + step(p), 0) || 1
  const hang = design.base === 'bag-charm'
  const unit = Math.min((total * (hang ? 0.9 : 0.97)) / need, Math.min(w, h) * (hang ? 0.12 : bead))
  let d = hang ? 0 : (total - need * unit) / 2
  const line = `<path d="M${pts.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L')}" fill="none" stroke="${thread}" stroke-width="${Math.max(1.2, unit * 0.06).toFixed(1)}"/>`
  const drawn = design.pieces.map((p, i) => {
    const size = step(p) * unit
    let [x, y] = at(d + size / 2)
    d += size
    const c = colourOf(p)
    const file = `${p.id}-${p.colour}.webp`
    let s = (isCharm(p) ? CHARM : SIZE[p.id] || 1) * unit
    if (isCharm(p)) y += s * 0.46
    const box = hasPiece(file) ? s * (isCharm(p) ? 1.1 : 1.12) : s
    const body = hasPiece(file)
      ? `<image href="/pieces/${file}" x="${(x - box / 2).toFixed(1)}" y="${(y - box / 2).toFixed(1)}" width="${box.toFixed(1)}" height="${box.toFixed(1)}"/>`
      : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(s / (isCharm(p) ? 3 : 2.04)).toFixed(1)}" fill="${c.hex}"/>`
    const text = isLetter(p) ? `<text x="${x.toFixed(1)}" y="${(y + s * 0.23).toFixed(1)}" font-size="${(s * 0.66).toFixed(1)}" text-anchor="middle" font-family="'Rozha One',serif" fill="#4a0a22">${p.letter}</text>` : ''
    const ring = i === select ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(s * 0.62).toFixed(1)}" fill="none" stroke="#fff1f2" stroke-width="2"/>` : ''
    return `<g data-i="${i}">${body}${text}${ring}</g>`
  })
  return `<svg class="flat" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${line}${drawn.join('')}</svg>`
}
