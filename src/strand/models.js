// Every object on a strand, modelled in code.
//
// Units: a pearl bead is 1 wide. The thread runs along x, y is up, z comes towards the viewer.
// Charms hang from 0,0 downwards. A model is { parts: [{ geometry, material }], hw, hh } where hw and hh are
// the half sizes along and across the thread; `material` is a key resolved by materials.js ("metal" follows the design).
import {
  BufferAttribute, BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, LatheGeometry, Matrix4,
  ShapePath, SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { LETTERS } from './letters.js'

const { PI, sin, cos, abs, min, max, pow, sqrt, exp, sign } = Math
const V = (x, y, z) => new Vector3(x, y, z)
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/* ---------- helpers ---------- */

const move = (g, x, y, z) => (g.translate(x, y, z), g)
const mat = new Matrix4()

/** Only position, normal, colour (shade) and ball survive: every part of a pool shares the same layout. */
function finish(g, { shade = null, ball = null } = {}) {
  if (g.index === null) g = mergeVertices(g)
  g.deleteAttribute('uv')
  const p = g.attributes.position
  const n = p.count
  const c = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const s = shade ? shade(p.getX(i), p.getY(i), p.getZ(i)) : 1
    c[i * 3] = lerp(0.62, 1, s); c[i * 3 + 1] = lerp(0.4, 1, s); c[i * 3 + 2] = lerp(0.4, 1, s)
  }
  g.setAttribute('color', new BufferAttribute(c, 3))
  if (ball) {
    const b = new Float32Array(n * 4); const f = new Float32Array(n)
    for (let i = 0; i < n; i++) { b.set(ball.slice(0, 4), i * 4); f[i] = ball[4] ?? 1 }
    g.setAttribute('ball', new BufferAttribute(b, 4))
    g.setAttribute('flatness', new BufferAttribute(f, 1))
  }
  return g
}
const join = (list, opts) => {
  list = list.map((g) => { g = g.index ? g : mergeVertices(g); g.deleteAttribute('uv'); return g })
  return finish(list.length > 1 ? mergeGeometries(list) : list[0], opts)
}

/** A grid of points (u along, v across) as an indexed surface with smooth normals. */
function grid(fn, nu, nv, { closeU = false, closeV = false } = {}) {
  const pos = []; const idx = []; const p = V()
  const cu = closeU ? nu : nu + 1; const cv = closeV ? nv : nv + 1
  for (let i = 0; i < cu; i++) for (let j = 0; j < cv; j++) { fn(i / nu, j / nv, p); pos.push(p.x, p.y, p.z) }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * cv + j; const b = ((i + 1) % cu) * cv + j
    const c = ((i + 1) % cu) * cv + ((j + 1) % cv); const d = i * cv + ((j + 1) % cv)
    idx.push(a, b, d, b, c, d)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** A wire along points. `radius(t)` makes it swell and taper; the ends are closed round. */
function wire(points, radius, { segments = 40, radial = 14, closed = false } = {}) {
  const rad = typeof radius === 'function' ? radius : () => radius
  // Catmull-Rom through the points, sampled evenly
  const raw = []
  const at = (i) => points[closed ? (i + points.length) % points.length : min(points.length - 1, max(0, i))]
  const spans = closed ? points.length : points.length - 1
  for (let s = 0; s < spans; s++) for (let k = 0; k < 16; k++) {
    const t = k / 16; const [a, b, c, d] = [at(s - 1), at(s), at(s + 1), at(s + 2)]
    const f = (m) => 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t ** 3)
    raw.push(V(f('x'), f('y'), f('z')))
  }
  raw.push(at(spans).clone())
  const len = [0]
  for (let i = 1; i < raw.length; i++) len.push(len[i - 1] + raw[i].distanceTo(raw[i - 1]))
  const total = len[len.length - 1]
  const sample = (t) => {
    const d = t * total; let i = 1
    while (i < len.length - 1 && len[i] < d) i++
    return raw[i - 1].clone().lerp(raw[i], (d - len[i - 1]) / (len[i] - len[i - 1] || 1))
  }
  const centre = []; for (let i = 0; i <= segments; i++) centre.push(sample(i / segments))
  const frames = []
  let up = null
  for (let i = 0; i <= segments; i++) {
    const a = centre[closed ? (i - 1 + segments) % segments : max(0, i - 1)]
    const b = centre[closed ? (i + 1) % segments : min(segments, i + 1)]
    const T = b.clone().sub(a).normalize()
    if (!up) up = abs(T.z) < 0.9 ? V(0, 0, 1) : V(1, 0, 0)
    const B = T.clone().cross(up).normalize(); const N = B.clone().cross(T).normalize(); up = N
    frames.push([T, N, B])
  }
  const cap = closed ? 0 : 4
  const rows = segments + cap * 2
  return grid((u, v, out) => {
    let k = Math.round(u * rows) - cap; let push = 0; let shrink = 1
    if (k < 0) { const a = (-k / cap) * PI / 2; push = -sin(a); shrink = cos(a); k = 0 }
    if (k > segments) { const a = ((k - segments) / cap) * PI / 2; push = sin(a); shrink = cos(a); k = segments }
    const [T, N, B] = frames[k]; const r = rad(k / segments); const a = v * 2 * PI
    out.copy(centre[k]).addScaledVector(T, push * r).addScaledVector(N, cos(a) * r * max(shrink, 1e-4)).addScaledVector(B, sin(a) * r * max(shrink, 1e-4))
  }, rows, radial, { closeV: true })
}

/** A thin sheet of metal or shell with a rounded edge: ribbon, leaf, petal. */
function sheet(fn, nu, nv, thick) {
  const P = V(), A = V(), B = V(), N = V(); const e = 1e-3
  const rows = nv * 2 // go across the front, then back across the reverse
  return grid((u, v, out) => {
    const front = v <= 0.5; const w = front ? v * 2 : 2 - v * 2
    const uu = min(1 - e, max(e, u)); const ww = min(1 - e, max(e, w))
    fn(uu + e, ww, A); fn(uu - e, ww, B); const du = A.clone().sub(B)
    fn(uu, ww + e, A); fn(uu, ww - e, B); N.copy(du.cross(A.sub(B)))
    if (N.lengthSq() < 1e-18) N.set(0, 0, 1); N.normalize()
    fn(u, w, P)
    const edge = sqrt(max(0, 1 - pow(abs(w * 2 - 1), 10))) * sqrt(max(0, 1 - pow(abs(u * 2 - 1), 30)))
    out.copy(P).addScaledVector(N, (front ? 1 : -1) * thick * 0.5 * edge)
  }, nu, rows, { closeV: true })
}

/** A pillow from a flat outline: heart, star. `lift(k)` is the height at k = 0 centre .. 1 edge. */
function pillow(outline, depth, lift, nu = 96, nv = 22) {
  const half = (side) => grid((u, v, out) => {
    const k = sin(v * PI / 2); const o = outline(u * 2 * PI)
    out.set(o[0] * k, o[1] * k, side * depth * lift(k, u))
  }, nu, nv, { closeU: true })
  const f = half(1); const b = half(-1)
  const ix = f.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t }
  const g = mergeVertices(mergeGeometries([f, b].map((x) => { x.deleteAttribute('normal'); return x })), 1e-5)
  g.computeVertexNormals()
  // Outline may run either way round: make the normals point outwards.
  const p = g.attributes.position, n = g.attributes.normal; let s = 0
  for (let i = 0; i < p.count; i++) s += p.getZ(i) * n.getZ(i)
  if (s < 0) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t } g.computeVertexNormals() }
  return g
}

const ring = (R, r, axis = 'z', y = 0) => {
  const g = new TorusGeometry(R, r, 14, 40)
  if (axis === 'x') g.rotateY(PI / 2); if (axis === 'y') g.rotateX(PI / 2)
  return move(g, 0, y, 0)
}
const ball = (r, x = 0, y = 0, z = 0, seg = 20) => move(new SphereGeometry(r, seg, seg * 0.7 | 0), x, y, z)
const lathe = (pts, seg = 40) => new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), seg)

/** Light does not reach the hole and the neighbour's side: darker towards the thread. */
const holeShade = (r) => (x) => 1 - 0.9 * smooth(0.5, 1, abs(x) / r)

/* ---------- beads ---------- */

function pearlGeo(r, seed) {
  const g = new SphereGeometry(r, 56, 40); g.rotateZ(PI / 2)
  const p = g.attributes.position; const v = V()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).divideScalar(r)
    // No pearl is a perfect ball: a slow swell of about one per cent, and a small drill hole.
    let k = 1 + 0.009 * sin(v.x * 2.1 + seed) * cos(v.y * 2.7 - seed) + 0.006 * sin(v.z * 3.9 + v.x * 2.3 + seed * 2)
    const a = Math.acos(min(1, abs(v.x))); k -= 0.16 * exp(-pow(a / 0.13, 4))
    p.setXYZ(i, v.x * k * r, v.y * k * r, v.z * k * r)
  }
  g.computeVertexNormals(); fixSeam(g)
  return finish(mergeVertices((g.deleteAttribute('uv'), g), 1e-4), { shade: holeShade(r) })
}
function fixSeam(g) { // average normals of doubled vertices
  const p = g.attributes.position, n = g.attributes.normal; const m = new Map()
  const key = (i) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`
  for (let i = 0; i < p.count; i++) { const k = key(i); const s = m.get(k) ?? m.set(k, V()).get(k); s.x += n.getX(i); s.y += n.getY(i); s.z += n.getZ(i) }
  for (let i = 0; i < p.count; i++) { const s = m.get(key(i)); const l = s.length() || 1; n.setXYZ(i, s.x / l, s.y / l, s.z / l) }
}

function glassBeadGeo(r) {
  const g = grid((u, v, out) => {
    const a = u * PI; const b = v * 2 * PI
    const fat = pow(sin(a), 0.86) // a little fuller than a ball, like pressed glass
    out.set(-cos(a) * r * 0.93, fat * cos(b) * r, -fat * sin(b) * r)
  }, 40, 56, { closeV: true })
  return finish(g, { ball: [0, 0, 0, r], shade: holeShade(r * 0.95) })
}

/** Rondelle: a turned disc with a ring of tiny grains, like the small spacers between pearls. */
function spacerGeos() {
  const disc = lathe([[0.07, -0.11], [0.2, -0.115], [0.245, -0.09], [0.25, -0.05], [0.235, 0], [0.25, 0.05], [0.245, 0.09], [0.2, 0.115], [0.07, 0.11]], 36)
  disc.rotateZ(PI / 2)
  const list = [disc]
  for (let i = 0; i < 14; i++) { const a = i / 14 * 2 * PI; list.push(ball(0.062, 0, cos(a) * 0.268, sin(a) * 0.268, 12)) }
  return join(list)
}

/* Letter bead: an upright cushion with a metal bezel, a domed pearl face and the letter laid in as cherry enamel. */
export const LETTER = { a: 0.49, b: 0.6, p: 2.7, depth: 0.2 }
const cushion = (t, k = 1) => {
  const c = cos(t), s = sin(t); const e = 2 / LETTER.p
  return [sign(c) * pow(abs(c), e) * LETTER.a * k, sign(s) * pow(abs(s), e) * LETTER.b * k]
}
const faceZ = (x, y) => { const q = min(1, sqrt((x / LETTER.a) ** 2 + (y / LETTER.b) ** 2)); return 0.165 + 0.05 * (1 - q * q) }

function letterBody() {
  // bezel: a closed band, rounded outside, with a lip that holds the face front and back
  const prof = [[0.86, 0.13], [0.875, 0.185], [0.91, 0.205], [0.955, 0.195], [0.985, 0.15], [1, 0.08], [1, 0], [1, -0.08], [0.985, -0.15], [0.955, -0.195], [0.91, -0.205], [0.875, -0.185], [0.86, -0.13]]
  const bezel = grid((u, v, out) => {
    const f = v * (prof.length - 1); const i = min(prof.length - 2, f | 0); const t = f - i
    const k = lerp(prof[i][0], prof[i + 1][0], t); const z = lerp(prof[i][1], prof[i + 1][1], t)
    const o = cushion(-u * 2 * PI, k); out.set(o[0], o[1], z)
  }, 88, 36, { closeU: true })
  const face = (side) => {
    const g = grid((u, v, out) => { const o = cushion(side * u * 2 * PI, v * 0.9); out.set(o[0], o[1], side * faceZ(o[0], o[1])) }, 72, 14, { closeU: true })
    return g
  }
  const outward = (g, side) => { // make sure the face looks outwards
    const n = g.attributes.normal; let s = 0; for (let i = 0; i < n.count; i++) s += n.getZ(i)
    if (s * side < 0) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t } g.computeVertexNormals() }
    return g
  }
  const edge = (x, y) => 1 - 0.75 * smooth(0.72, 0.92, pow(pow(abs(x) / LETTER.a, LETTER.p) + pow(abs(y) / LETTER.b, LETTER.p), 1 / LETTER.p))
  return { bezel: finish(bezel), faces: finish(mergeGeometries([outward(face(1), 1), outward(face(-1), -1)]), { shade: edge }) }
}

function letterGeo(ch) {
  const { w, d } = LETTERS[ch]
  const path = new ShapePath()
  for (const [, c, a] of d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    const n = a.trim().split(/\s+/).map(Number)
    if (c === 'M') path.moveTo(n[0], n[1]); if (c === 'L') path.lineTo(n[0], n[1])
    if (c === 'Q') path.quadraticCurveTo(...n); if (c === 'C') path.bezierCurveTo(...n)
  }
  const size = min(0.66, 0.68 / w)
  let g = new ExtrudeGeometry(path.toShapes(false), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.012, bevelOffset: 0.012, bevelSegments: 2, curveSegments: 6 })
  g.scale(size, size, 0.62)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + faceZ(p.getX(i), p.getY(i)) - 0.012)
  const back = g.clone().rotateY(PI)
  g = mergeGeometries([g, back]); g.deleteAttribute('uv')
  return finish(g)
}

/* ---------- charms ---------- */

/** One glass cherry: round shoulders, a dimple where the stem goes in. */
function cherryBody(R, x, y, z, turn = 0) {
  const g = grid((u, v, out) => {
    const a = u * PI; const b = v * 2 * PI
    let r = R * (1 - 0.3 * exp(-pow(a / 0.36, 2)) + 0.035 * exp(-pow((a - 0.85) / 0.4, 2)) - 0.03 * exp(-pow((a - PI) / 0.5, 2)))
    r *= 1 - 0.022 * exp(-pow((b - PI) / 0.35, 2)) * sin(a) // the seam of a real cherry
    out.set(sin(a) * cos(b) * r, cos(a) * r * 0.95, -sin(a) * sin(b) * r)
  }, 56, 72, { closeV: true })
  g.rotateZ(turn); move(g, x, y, z)
  return finish(g, { ball: [x, y, z, R * 1.0], shade: (px, py) => 1 - 0.55 * smooth(0.62, 0.95, (py - y) / R) })
}

function leafGeo() {
  const base = V(-0.07, -0.62, 0.1), c1 = V(-0.55, -0.72, 0.42), c2 = V(-1.0, -1.2, 0.36), tip = V(-1.22, -1.98, 0.02)
  const mid = (t) => { const s = 1 - t; return V().addScaledVector(base, s ** 3).addScaledVector(c1, 3 * s * s * t).addScaledVector(c2, 3 * s * t * t).addScaledVector(tip, t ** 3) }
  const side = V(0.78, -0.52, 0.34).normalize()
  const g = sheet((u, v, out) => {
    const w = 0.37 * pow(sin(PI * pow(u, 0.82)), 0.85) + 0.012
    const s = v * 2 - 1
    const m = mid(u); const T = mid(min(1, u + 0.01)).sub(mid(max(0, u - 0.01))).normalize()
    const S = side.clone().addScaledVector(T, -side.dot(T)).normalize(); const N = S.clone().cross(T).normalize()
    if (N.z < 0) N.negate()
    const vein = 0.011 * sin((u * 9 - abs(s) * 2.2) * PI) * smooth(0.05, 0.3, abs(s)) * smooth(1, 0.7, abs(s)) * sin(PI * u)
    const fold = 0.42 * w * (1 - pow(abs(s), 1.25)) // a deep fold along the middle
    out.copy(m).addScaledVector(S, s * w).addScaledVector(N, -fold + vein + 0.05 * sin(u * 7) * s * w)
  }, 64, 26, 0.05)
  const rib = wire([0, 0.2, 0.4, 0.6, 0.8, 0.97].map((t) => { const p = mid(t); const w = 0.37 * pow(sin(PI * pow(max(t, 0.02), 0.82)), 0.85); return p.add(V(-0.02, 0.0, -0.32 * w)) }), (t) => lerp(0.04, 0.012, t), { segments: 40, radial: 10 })
  return [g, rib]
}

function cherryCharm(colour) {
  const L = { R: 0.7, x: -0.3, y: -2.35, z: 0.22 }; const K = { R: 0.63, x: 0.86, y: -1.72, z: -0.3 }
  const tipL = V(L.x + 0.02, L.y + L.R * 0.62, L.z), tipK = V(K.x - 0.04, K.y + K.R * 0.62, K.z)
  const swell = (t) => 0.062 + 0.05 * exp(-pow(t / 0.13, 2)) + 0.045 * exp(-pow((1 - t) / 0.05, 2))
  const metal = join([
    ring(0.13, 0.042, 'x', -0.13),
    ball(0.115, 0, -0.33, 0),
    wire([V(0, -0.3, 0), V(-0.02, -0.72, 0.06), V(-0.16, -1.25, 0.16), tipL], swell, { segments: 56, radial: 18 }),
    wire([V(-0.01, -0.6, 0.02), V(0.2, -0.86, -0.06), V(0.58, -1.08, -0.2), tipK], (t) => 0.058 + 0.03 * exp(-pow(t / 0.15, 2)) + 0.042 * exp(-pow((1 - t) / 0.06, 2)), { segments: 48, radial: 18 }),
    ...leafGeo(),
  ])
  const fruit = mergeGeometries([cherryBody(L.R, L.x, L.y, L.z, 0.06), cherryBody(K.R, K.x, K.y, K.z, -0.12)])
  return { parts: [{ geometry: metal, material: 'metal' }, { geometry: fruit, material: `glass:${colour}` }], hw: 1.3, height: 3.06, shadow: [[L.x, L.y, L.R], [K.x, K.y, K.R], [-0.65, -1.25, 0.42], [-0.05, -0.8, 0.22]] }
}

function bowGeo() {
  const loop = (s) => sheet((u, v, out) => {
    const a = u * PI; const o = pow(sin(a), 0.85); const w = v * 2 - 1
    const half = 0.13 + 0.36 * pow(sin(a), 1.15)
    const pleat = (1 - sin(a)) * 0.05 * cos(w * 2.5 * PI)
    const x = 0.1 + 1.02 * o + 0.05 * o * w * w
    out.set(s * x, 0.2 * o * o + half * w - 0.06 * sin(a) * w * w, 0.36 * sin(2 * a) + (cos(a) * 0.06) + pleat * (a < PI / 2 ? 1 : -1))
  }, 72, 22, 0.055)
  const tail = (s) => sheet((u, v, out) => {
    const w = v * 2 - 1; const end = 1 + 0.13 * abs(w); const t = u * end
    const half = lerp(0.1, 0.27, smooth(0, 1, u))
    const cx = 0.05 + 0.52 * t + 0.08 * sin(t * PI); const cy = -0.05 - 1.12 * t
    out.set(s * (cx + half * w * 0.92), cy + half * w * 0.38, 0.07 + 0.1 * sin(t * 4.2 + (s > 0 ? 0 : 0.7)) + (1 - u) * 0.03 * cos(w * 2 * PI))
  }, 48, 16, 0.05)
  const knot = grid((u, v, out) => {
    const a = u * PI, b = v * 2 * PI; const r = 1 + 0.05 * cos(b * 7) * sin(a)
    out.set(pow(sin(a), 0.7) * cos(b) * 0.19 * r, cos(a) * 0.235, -pow(sin(a), 0.7) * sin(b) * 0.2 * r + 0.06)
  }, 30, 60, { closeV: true })
  return [loop(1), loop(-1), tail(1), tail(-1), knot]
}

function bowCharm(colour) {
  const g = join([ring(0.13, 0.042, 'x', -0.13), wire([V(0, -0.24, 0), V(0, -0.45, -0.05), V(0, -0.62, -0.05)], 0.05, { segments: 12 }), ...bowGeo().map((x) => move(x, 0, -0.78, 0))])
  return { parts: [{ geometry: g, material: `metal:${colour}` }], hw: 1.16, height: 2.15, shadow: [[-0.68, -0.64, 0.42], [0.68, -0.64, 0.42], [0, -0.8, 0.25], [-0.36, -1.5, 0.25], [0.36, -1.5, 0.25]] }
}

const heartOutline = (t) => {
  const x = 16 * sin(t) ** 3; const y = 13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t)
  const blunt = 1.2 * exp(-pow((t - PI) / 0.35, 2)) // a rounder point
  return [x / 16 * 0.78, (y + blunt) / 16 * 0.78]
}
function heartCharm(colour) {
  const y = -1.14
  const g = pillow(heartOutline, 0.36, (k) => pow(max(0, 1 - pow(k, 2.3)), 0.5), 128, 26)
  move(g, 0, y, 0)
  const metal = join([
    ring(0.13, 0.042, 'x', -0.13),
    wire([V(0, -0.27, 0), V(0, -0.5, 0), V(0, -0.78, 0)], (t) => 0.05 + 0.03 * exp(-pow(t / 0.2, 2)), { segments: 16 }),
    move(lathe([[0.001, 0.09], [0.07, 0.08], [0.13, 0.02], [0.165, -0.06], [0.15, -0.075], [0.1, -0.02], [0.001, 0.02]]), 0, -0.66, 0),
  ])
  return { parts: [{ geometry: metal, material: 'metal' }, { geometry: finish(g, { ball: [0, y - 0.03, 0, 0.74, 0.5] }), material: `glass:${colour}` }], hw: 0.82, height: 1.95, shadow: [[-0.32, -0.95, 0.42], [0.32, -0.95, 0.42], [0, -1.35, 0.42]] }
}

function flowerCharm(colour) {
  const y = -0.98; const petals = []
  for (let i = 0; i < 5; i++) {
    const a = PI / 2 + i / 5 * 2 * PI
    const g = sheet((u, v, out) => {
      // a round petal on a narrow foot, cupped, with two faint folds
      const w = v * 2 - 1; const e = max(0, (u - 0.58) / 0.42)
      const half = 0.335 * (u < 0.58 ? 0.3 + 0.7 * sin(u / 0.58 * PI / 2) : sqrt(max(0, 1 - e * e))) + 0.002
      const r = 0.08 + 0.6 * u
      const cup = 0.15 * u * u + 0.34 * half * w * w + 0.014 * cos(w * 3 * PI) * sin(PI * u)
      out.set(half * w, r, cup + 0.05 * w * u)
    }, 44, 20, 0.07)
    g.rotateZ(a - PI / 2); petals.push(move(g, 0, y, 0))
  }
  const heart = [ball(0.1, 0, y, 0.12, 16)]
  for (let i = 0; i < 7; i++) { const a = i / 7 * 2 * PI; heart.push(ball(0.052, cos(a) * 0.145, y + sin(a) * 0.145, 0.1, 12)) }
  const metal = join([ring(0.13, 0.042, 'x', -0.13), wire([V(0, -0.24, 0), V(0, -0.42, -0.04), V(0, -0.7, -0.05)], 0.045, { segments: 12 }), move(lathe([[0.001, 0], [0.17, 0.005], [0.19, 0.03], [0.17, 0.05], [0.001, 0.05]]).rotateX(PI / 2), 0, y, 0.0), ...heart])
  const shell = join(petals, { shade: (px, py) => 0.35 + 0.65 * smooth(0.12, 0.42, sqrt(px * px + (py - y) ** 2)) })
  return { parts: [{ geometry: shell, material: `pearl:${colour}` }, { geometry: metal, material: 'metal' }], hw: 0.72, height: 1.72, shadow: [[0, y, 0.72]] }
}

function starCharm(colour) {
  const y = -0.88
  const outline = (t) => {
    const q = ((t / (2 * PI)) * 5 + 0.0) % 1; const k = abs(q - 0.5) * 2 // 1 at the tips, 0 in the valleys
    const r = lerp(0.33, 0.62, pow(k, 1.35)) - 0.035 * smooth(0.9, 1, k)
    return [sin(t) * r, cos(t) * r]
  }
  const g = move(pillow(outline, 0.2, (k) => pow(max(0, 1 - pow(k, 1.5)), 0.72), 140, 20), 0, y, 0)
  const m = join([ring(0.13, 0.042, 'x', -0.13), ball(0.07, 0, -0.29, 0, 14), g])
  return { parts: [{ geometry: m, material: `metal:${colour}` }], hw: 0.62, height: 1.5, shadow: [[0, y, 0.5]] }
}

/* ---------- findings: rings, chain, clasps, hooks ---------- */

/** Trigger clasp like the one on the cherry charm. Hangs with its foot ring at 0,0 and stands upwards. */
function claspGeo() {
  const hook = wire([V(0.2, 1.0, 0), V(0.3, 1.25, 0), V(0.38, 1.6, 0), V(0.34, 1.98, 0), V(0.08, 2.24, 0), V(-0.22, 2.16, 0), V(-0.4, 1.86, 0), V(-0.38, 1.6, 0)], (t) => lerp(0.115, 0.075, smooth(0.1, 0.9, t)), { segments: 64, radial: 18 })
  const gate = wire([V(-0.14, 1.05, 0), V(-0.3, 1.3, 0), V(-0.37, 1.62, 0), V(-0.35, 1.8, 0)], (t) => lerp(0.075, 0.055, t), { segments: 24 })
  const barrel = lathe([[0.001, 0.4], [0.1, 0.41], [0.14, 0.45], [0.12, 0.5], [0.16, 0.54], [0.24, 0.6], [0.265, 0.7], [0.235, 0.8], [0.25, 0.9], [0.29, 1.0], [0.27, 1.1], [0.2, 1.16], [0.001, 1.17]], 48)
  const swivel = lathe([[0.001, 0.2], [0.07, 0.21], [0.11, 0.26], [0.085, 0.32], [0.07, 0.4], [0.001, 0.41]], 32)
  const knob = [wire([V(-0.2, 0.98, 0.05), V(-0.42, 0.98, 0.1)], 0.045, { segments: 8 }), ball(0.09, -0.46, 0.98, 0.11, 18)]
  return [hook, gate, barrel, swivel, ...knob, ring(0.15, 0.05, 'z', 0.1)]
}
const linkGeo = () => { const g = new TorusGeometry(0.1, 0.03, 10, 28); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + sign(p.getX(i)) * 0.055); g.computeVertexNormals(); return g }

function earHook() {
  return wire([V(0, 0.02, 0), V(0, 0.25, 0.02), V(0.02, 0.6, 0.12), V(0, 1.05, 0.1), V(0, 1.35, -0.28), V(0, 1.2, -0.72), V(0, 0.75, -0.86), V(0, 0.3, -0.8), V(0, 0.12, -0.9)], 0.042, { segments: 72, radial: 14 })
}

/* ---------- the catalogue ---------- */

const metalOnly = (g, more) => ({ parts: [{ geometry: g, material: 'metal' }], ...more })

const makers = {
  pearl: (c) => ({ parts: [{ geometry: pearlGeo(0.5, 1.3), material: `pearl:${c}` }], hw: 0.5, hh: 0.5, shadow: [[0, 0, 0.5]] }),
  'small-pearl': (c) => ({ parts: [{ geometry: pearlGeo(0.31, 4.1), material: `pearl:${c}` }], hw: 0.31, hh: 0.31, shadow: [[0, 0, 0.31]] }),
  glass: (c) => ({ parts: [{ geometry: glassBeadGeo(0.46), material: `glass:${c}` }], hw: 0.435, hh: 0.46, shadow: [[0, 0, 0.44]] }),
  spacer: (c) => ({ parts: [{ geometry: spacerGeos(), material: `metal:${c}` }], hw: 0.12, hh: 0.33, shadow: [[0, 0, 0.26]] }),
  letter: (c, ch) => {
    const { bezel, faces } = letterBody()
    return { parts: [{ geometry: bezel, material: 'metal' }, { geometry: faces, material: `pearl:${c === 'blush' ? 'faceblush' : 'face'}` }, { geometry: letterGeo(ch), material: 'enamel' }], hw: LETTER.a, hh: LETTER.b, shadow: [[0, 0.1, 0.5], [0, -0.1, 0.5]] }
  },
  cherry: cherryCharm, bow: bowCharm, heart: heartCharm, flower: flowerCharm, star: starCharm,
  // parts of the base, never in PIECES
  link: () => metalOnly(join([linkGeo()]), { hw: 0.115, hh: 0.12, shadow: [[0, 0, 0.13]] }),
  jump: () => metalOnly(join([ring(0.17, 0.042, 'z')]), { hw: 0.17, hh: 0.2, shadow: [[0, 0, 0.17]] }),
  bail: () => metalOnly(join([ring(0.2, 0.045, 'x', -0.13)]), { hw: 0.05, hh: 0.34, shadow: [] }),
  loop: () => metalOnly(join([ring(0.09, 0.034, 'x', -0.045)]), { hw: 0.05, hh: 0.1, shadow: [] }),
  clasp: () => metalOnly(join(claspGeo()), { hw: 0.5, hh: 1.2, shadow: [[0, 0.8, 0.3], [0, 1.7, 0.4]] }),
  crimp: () => metalOnly(join([lathe([[0.001, -0.22], [0.1, -0.21], [0.2, -0.1], [0.22, 0.04], [0.15, 0.14], [0.13, 0.2], [0.17, 0.24], [0.15, 0.29], [0.08, 0.3], [0.05, 0.27]], 40)]), { hw: 0.22, hh: 0.26, shadow: [[0, 0, 0.24]] }),
  hook: () => metalOnly(join([earHook()]), { hw: 0.05, hh: 0.7, shadow: [[0, 0.7, 0.12]] }),
}

const cache = new Map()
/** Shared by every mounted strand; geometries are plain data, each renderer frees its own copy. */
export function model(id, colour = '', letter = '') {
  const key = `${id}|${colour}|${letter}`
  if (!cache.has(key)) cache.set(key, makers[id](colour, letter))
  return cache.get(key)
}
