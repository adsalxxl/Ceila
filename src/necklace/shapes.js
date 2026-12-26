// The designed curves a strand lies on. Pure numbers, no DOM: the server draws the first picture with them, the canvas goes on.
//
// A curve is given for its right half as cubic Béziers in widths of the loop: x to the right, y down, (0,0) = middle of the name.
// `flat` (0..1) spreads the bottom for long names. Everything else is by arc length, measured in units (one pearl).

const mix = (a, b, t) => a + (b - a) * t

// `k` pearls across the loop, `hold` share of the width a name may take, `half(flat)` the segments.
const LOOPS = {
  // Desktop and low windows: swells early, comes in below the header.
  wide: { k: 15.2, half: (f) => [[0, 0], [mix(0.27, 0.37, f), 0], [0.5, mix(-0.17, -0.09, f)], [0.5, -0.36], [0.5, -0.57], [0.235, -0.63], [0.205, -0.86], [0.185, -1.01], [0.2, -1.2], [0.24, -1.5]] },
  // Tablets.
  mid: { k: 15.2, half: (f) => [[0, 0], [mix(0.27, 0.37, f), 0], [0.5, mix(-0.17, -0.09, f)], [0.5, -0.42], [0.5, -0.72], [0.25, -0.82], [0.205, -1.09], [0.18, -1.24], [0.2, -1.5], [0.24, -1.9]] },
  // Phones held upright: long arms, closing where the header leaves room.
  tall: { k: 14.6, half: (f) => [[0, 0], [mix(0.27, 0.37, f), 0], [0.5, mix(-0.17, -0.09, f)], [0.5, -0.46], [0.5, -0.82], [0.24, -0.93], [0.165, -1.2], [0.135, -1.32], [0.14, -1.55], [0.2, -2.1]] },
}
const HOLD = 0.76

const bez = (a, b, c, d, t) => { const m = 1 - t; return m * m * m * a + 3 * m * m * t * b + 3 * m * t * t * c + t * t * t * d }

export const STEP = 0.25 // units between two samples
export const REACH = 60 // units from the middle to either end
export const N = Math.round((REACH / STEP) * 2) + 1
export const MID = (N - 1) / 2

/** Points at equal arc length along one arm, from the middle outwards; straight on after the end. */
function walk(points, unit, out, dir) {
  let px = points[0], py = points[1], n = 1, need = STEP * unit
  const put = (x, y) => { const i = MID + dir * n; out.x[i] = x; out.y[i] = y; n++ }
  for (let j = 2; j < points.length && n <= MID; j += 2) {
    const qx = points[j], qy = points[j + 1]
    let len = Math.hypot(qx - px, qy - py)
    while (len >= need && n <= MID) {
      const t = need / len
      px += (qx - px) * t; py += (qy - py) * t
      len -= need; need = STEP * unit
      put(px, py)
    }
    need -= len; px = qx; py = qy
  }
  const l = points.length
  const dx = points[l - 2] - points[l - 4], dy = points[l - 1] - points[l - 3], d = Math.hypot(dx, dy) || 1
  while (n <= MID) { px += (dx / d) * STEP * unit; py += (dy / d) * STEP * unit; put(px, py) }
}

const blank = (unit) => ({ x: new Float64Array(N), y: new Float64Array(N), unit })

/** The hero's loop. `width` in px, `name` the length of the name in units. */
export function loop(shape, width, name) {
  const def = LOOPS[shape] || LOOPS.wide
  const flat = Math.min(1, Math.max(0, (name - 6) / 8.5))
  const unit = Math.min(width / def.k, (HOLD * width) / Math.max(1, name))
  const seg = def.half(flat)
  const out = blank(unit)
  for (const dir of [1, -1]) {
    const pts = []
    for (let s = 0; s + 3 < seg.length; s += 3) {
      for (let i = s ? 1 : 0; i <= 60; i++) {
        const t = i / 60
        const x = bez(seg[s][0], seg[s + 1][0], seg[s + 2][0], seg[s + 3][0], t)
        const y = bez(seg[s][1], seg[s + 1][1], seg[s + 2][1], seg[s + 3][1], t)
        // Laid down by hand: the two arms are not each other's mirror image.
        const own = Math.min(1, Math.max(0, (-y - 0.3) * 3)) * 0.013 * Math.sin(y * 7.5 + (dir > 0 ? 0.4 : 2.6))
        pts.push((dir * x + own) * width, y * width)
      }
    }
    walk(pts, unit, out, dir)
  }
  return out
}

/** Curves for the customiser: the strand fits the box `w` x `h`; `len` is its whole length in units, `name` that of the name, `low` what hangs below it. */
export function fitted(shape, w, h, len, name, low = 0) {
  const pts = [[], []]
  const arm = (fn, n = 90) => { for (let i = 0; i <= n; i++) { const t = i / n; for (const s of [0, 1]) pts[s].push(...fn(t, s ? -1 : 1)) } }
  let unit, half = 0
  if (shape === 'arc') {
    // A piece of the strand, close up: it comes in at one side and leaves at the other, the name in the middle.
    unit = Math.min(h / (low ? 4.6 + low * 0.62 : 5), (w * 0.86) / Math.max(9, name + 1.6))
    const W = w * 0.62, deep = Math.min(h * 0.34, w * 0.2)
    arm((t, s) => [w / 2 + s * W * t * 1.4, (low ? Math.max(1.9 * unit, h / 2 - (low / 2) * unit) : h * 0.5) - deep * (low ? 0.6 : 0.9) * (t * 1.4) ** 2])
  } else if (shape === 'necklace') {
    const f = Math.min(1, Math.max(0, (name - 6) / 8.5)), seg = LOOPS.wide.half(f)
    let W = Math.min(w * 0.86, h * 0.8)
    unit = Math.min(W / 15.2, (HOLD * W) / Math.max(1, name))
    const y0 = h * 0.97 - Math.max(1.1, low + 0.35) * unit
    W = Math.min(W, y0 / 0.8)
    // Every piece stays in the picture, also of a long strand; above it the chain goes on.
    unit = Math.min(unit, W / 15.2, (2 * (Math.min(y0, W * 1.4) * 1.15 + 0.2 * W)) / (len + 0.5))
    for (let k = 0; k + 3 < seg.length; k += 3) arm((t, s) => [w / 2 + s * bez(seg[k][0], seg[k + 1][0], seg[k + 2][0], seg[k + 3][0], t) * W, y0 + bez(seg[k][1], seg[k + 1][1], seg[k + 2][1], seg[k + 3][1], t) * W], 60)
  } else {
    // A closed strand: a ring for the wrist, a drop below a clip or a cord. The longer the name, the lower and wider it lies,
    // so that the letters stay in a row that can be read.
    const drop = shape !== 'bracelet', held = { 'bag-charm': 3.2, 'phone-strap': 4.1 }[shape] || 0.55
    const round = Math.max(9, len + 0.06) // units of thread
    const f = Math.min(1, Math.max(0, (name / round - 0.24) / 0.34)), flat = f * f * (3 - 2 * f)
    const tall = drop ? mix(1.12, 0.66, flat) : mix(0.92, 0.62, flat), q = mix(1, drop ? 1.12 : 1.18, flat), neck = mix(1.15, 0.42, flat)
    // One lap from the middle of the name, in widths of the loop; both arms go all the way round.
    const side = (a) => Math.sin(a) * (drop ? Math.abs(Math.cos(a / 2)) ** neck : 1)
    let widest = 0
    for (let i = 0; i <= 90; i++) widest = Math.max(widest, side((Math.PI * i) / 90))
    const lap = (t) => { const a = 2 * Math.PI * t; return [side(a) / widest / 2, tall * ((1 - Math.cos(a)) / 2) ** q] }
    let c = 0
    for (let i = 1, p = lap(0); i <= 360; i++) { const n = lap(i / 360); c += Math.hypot(n[0] - p[0], n[1] - p[1]); p = n }
    const W = round / c, below = Math.max(0.95, low + 0.25), H = held + W * tall + below // in units
    unit = Math.min((w * 0.92) / (W + 1.3), (h * 0.95) / H, w / 7)
    const y0 = (h + H * unit) / 2 - below * unit
    arm((t, s) => { const [x, y] = lap(t); return [w / 2 + s * x * W * unit, y0 - y * W * unit] }, 360)
    half = round / 2
  }
  const out = blank(unit)
  out.x[MID] = pts[0][0]; out.y[MID] = pts[0][1]
  walk(pts[0], unit, out, 1); walk(pts[1], unit, out, -1)
  out.half = half // of a closed strand: units from the middle of the name to where it is held
  return out
}

/** Reads a curve by arc length, also after it was bent: { x, y, a } at `s` units from the middle. */
export function reader(curve) {
  const { x, y, unit } = curve
  const at = new Float64Array(N)
  for (let i = MID + 1; i < N; i++) at[i] = at[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]) / unit
  for (let i = MID - 1; i >= 0; i--) at[i] = at[i + 1] - Math.hypot(x[i + 1] - x[i], y[i + 1] - y[i]) / unit
  const point = (s) => {
    let i = Math.min(N - 2, Math.max(0, MID + Math.floor(s / STEP)))
    while (i < N - 2 && at[i + 1] < s) i++
    while (i > 0 && at[i] > s) i--
    const t = (s - at[i]) / (at[i + 1] - at[i] || 1)
    return [x[i] + (x[i + 1] - x[i]) * t, y[i] + (y[i + 1] - y[i]) * t]
  }
  return { point, angle(s, r = 0.5) { const a = point(s - r), b = point(s + r); return Math.atan2(b[1] - a[1], b[0] - a[0]) } }
}
