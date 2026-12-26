// The line the thread rests on, and how far apart two pieces have to sit on it so that they touch but never cut.
// Everything here is in page pixels with y pointing up (0 is the top edge of the canvas) and knows nothing of three.js.

const { PI, abs, min, max, hypot, atan2, cos, sin, cosh, sign } = Math
export const clamp = (x, a, b) => min(b, max(a, x))
export const lerp = (a, b, t) => a + (b - a) * t
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

/** A polyline that can be walked by length. s = 0 is the point `zero`, positive to the right. Open ends run on straight. */
export class Curve {
  constructor(points, { closed = false, zero = null } = {}) {
    this.p = points; this.closed = closed
    this.l = [0]
    for (let i = 1; i < points.length; i++) this.l.push(this.l[i - 1] + hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
    this.length = this.l[this.l.length - 1]
    let z = 0
    if (zero === null) points.forEach((q, i) => { if (q[1] < points[z][1] - 1e-6) z = i })
    else z = zero
    this.zero = this.l[z]
  }
  at(s) {
    let d = s + this.zero; const { l, p, length } = this
    if (this.closed) d = ((d % length) + length) % length
    const n = l.length - 1
    let a = 0, b = n
    if (d <= 0) b = 1; else if (d >= length) a = n - 1
    else while (b - a > 1) { const m = (a + b) >> 1; if (l[m] <= d) a = m; else b = m }
    if (b === a) b = a + 1
    const t = (d - l[a]) / (l[b] - l[a] || 1)
    return { x: lerp(p[a][0], p[b][0], t), y: lerp(p[a][1], p[b][1], t), a: atan2(p[b][1] - p[a][1], p[b][0] - p[a][0]) }
  }
}

/** The hero: hangs from the top edge at cx - a and cx + a, lowest point `deep` below it. Wide: a catenary. Deep: a U. */
export function hanging(cx, a, deep, roundness = 2.5, n = 260) {
  const r = deep / a; const u = smooth(0.75, 1.35, r)
  let c = 1 // catenary parameter for this sag, by bisection
  { let lo = 0.12, hi = 60; for (let i = 0; i < 50; i++) { c = (lo + hi) / 2; if (c * (cosh(1 / c) - 1) > r) lo = c; else hi = c } }
  const pts = []
  for (let i = 0; i <= n; i++) {
    const t = -PI / 2 + (i / n) * PI
    // the U: a rounded box without a lid
    const ux = sign(sin(t)) * abs(sin(t)) ** (2 / roundness); const uy = -(abs(cos(t)) ** (2 / roundness))
    const x = sin(t); const y = c * (cosh(x / c) - 1) / r - 1
    pts.push([cx + a * lerp(x, ux, u), deep * lerp(y, uy, u)])
  }
  return new Curve(pts)
}

/** A closed loop of a given length lying on the table; 0,0 is its middle. `narrow` pulls the top together like a drop. */
export function loop(length, aspect, { p = 2.25, narrow = 0, n = 300 } = {}) {
  const make = (k) => {
    const pts = []
    for (let i = 0; i <= n; i++) {
      const t = PI / 2 - (i / n) * 2 * PI // from the top, over the left side, along the bottom, back to the top
      const c = -cos(t), s = sin(t)
      const y = sign(s) * abs(s) ** (2 / p); const x = sign(c) * abs(c) ** (2 / p)
      const up = (y + 1) / 2
      pts.push([x * aspect * k * (1 - narrow * up ** 1.6), y * k])
    }
    return pts
  }
  const one = new Curve(make(1), { closed: true })
  return new Curve(make(length / one.length), { closed: true })
}

/** Half the reach of a piece in a direction, seen from its middle. Exact for rounded boxes, so for every bead. */
export function reach(hw, hh, p, angle, dir) {
  const c = abs(cos(dir - angle)) * hw, s = abs(sin(dir - angle)) * hh
  if (p === 2) return hypot(c, s)
  const q = p / (p - 1)
  return (c ** q + s ** q) ** (1 / q)
}
