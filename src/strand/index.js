// The strand: beads on a thread that hangs, swings and takes new pieces. See DESIGN.md, "Contract between the two".
//
//   mountStrand(el, { design, view, interactive, onReady, onFail, onSelect, insets, intro, ground })
//     -> { setDesign, setInsets, select, still, destroy }
//
// setInsets({ top, right, bottom, left }) in css pixels from the edges of `el`: the letters, the pieces and the charm
// stay inside what is left. In the hero only the two ends of the strand leave it, upwards to the top edge.
// One canvas unit is one css pixel; y points up and 0 is the top edge.
import {
  AddEquation, Color, CustomBlending, CylinderGeometry, DynamicDrawUsage, InstancedMesh, MaxEquation, Mesh,
  MeshStandardMaterial, NeutralToneMapping, Object3D, OneFactor, OneMinusSrcAlphaFactor,
  PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, WebGLRenderer,
} from 'three'
import { createMaterials, GROUNDS } from './materials.js'
import { model } from './models.js'
import { PIECES } from './pieces.js'
import { clamp, Curve, hanging, lerp, loop, reach, smooth } from './curve.js'

const { PI, abs, min, max, hypot, sin, cos, exp, ceil, floor, round, sign, sqrt } = Math
const FOV = 16
const DEPTH = 1 / (2 * Math.tan((FOV / 2) * PI / 180)) // camera distance in canvas heights
const CHARM = Object.fromEntries(PIECES.map((p) => [p.id, p.kind === 'charm']))
const FIRST = Object.fromEntries(PIECES.map((p) => [p.id, p.colours[0].id]))

/** What dresses the hero on both sides of the letters, from the middle outwards. */
const DRESS = ['spacer', 'pearl:white', 'pearl:white', 'glass:cherry', 'pearl:white', 'small-pearl:blush', 'spacer', 'pearl:blush', 'spacer', 'small-pearl:blush', 'pearl:white', 'pearl:white', 'spacer', 'glass:blush', 'spacer', 'pearl:white']

export function mountStrand(el, options = {}) {
  const { view = 'hero', interactive = true, onReady, onFail, onSelect, intro = true, ground = view === 'tray' ? 'wine' : 'blush' } = options
  let renderer
  try {
    renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' })
  } catch (error) {
    queueMicrotask(() => onFail?.(error))
    return { setDesign() {}, setInsets() {}, select() {}, still: () => Promise.reject(error), destroy() {} }
  }
  const canvas = renderer.domElement
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:pan-y;outline:none'
  canvas.setAttribute('aria-hidden', 'true')
  if (getComputedStyle(el).position === 'static') el.style.position = 'relative'
  el.append(canvas)
  renderer.toneMapping = NeutralToneMapping
  renderer.setClearColor(0, 0)

  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  const scene = new Scene()
  const camera = new PerspectiveCamera(FOV, 1, 10, 10000)
  const materials = createMaterials(renderer, ground)
  scene.environment = materials.surroundings

  let design = normalise(options.design)
  let insets = { top: 0, right: 0, bottom: 0, left: 0, clear: 0, ...options.insets } // clear: from here down (px from the top) neither shadows nor falling pieces go
  let W = 0, H = 0, S = 0, goalS = 0
  let chain = []        // everything on the thread, left to right (or top to bottom)
  let charms = []       // what hangs from it
  let falling = []      // pieces on their way off
  let plan = null       // the line and how it is used
  let selected = -1
  let alive = true, seen = true, frame = 0, last = 0, quiet = 0, clock = 0, spare = 0, ready = false
  let ratio = 1, best = 1, pace = 9, slow = 0, frames = 0

  /* ---------- pools: one instanced mesh per shape and material ---------- */

  const pools = new Map()
  const dummy = new Object3D()
  const tint = new Color()
  function pool(geometry, material, key, order = 0) {
    let q = pools.get(key)
    if (!q) { q = { geometry, material, order, room: 0, n: 0, mesh: null }; pools.set(key, q) }
    if (q.n >= q.room) {
      q.room = max(8, q.room * 2)
      const mesh = new InstancedMesh(geometry, material, q.room)
      mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.frustumCulled = false; mesh.renderOrder = order
      if (material.userData.varied) mesh.setColorAt(0, tint.set('#fff'))
      if (q.mesh) { mesh.instanceMatrix.array.set(q.mesh.instanceMatrix.array); if (mesh.instanceColor) mesh.instanceColor.array.set(q.mesh.instanceColor.array); scene.remove(q.mesh); q.mesh.dispose() }
      q.mesh = mesh; scene.add(mesh)
    }
    return q
  }
  const put = (q, seed = 0) => {
    dummy.updateMatrix(); q.mesh.setMatrixAt(q.n, dummy.matrix)
    // no two pearls are the same: a little warmer, rosier or darker
    if (q.mesh.instanceColor) { const a = sin(seed * 71), b = sin(seed * 137), l = 0.975 + 0.035 * sin(seed * 211); q.mesh.setColorAt(q.n, tint.setRGB(l * (1 + 0.012 * a), l * (1 - 0.018 * a + 0.012 * b), l * (1 - 0.03 * b))) }
    q.n++
  }

  const shade = new Color(GROUNDS[ground].shadow)
  const shadowMaterial = new ShaderMaterial({
    uniforms: { c: { value: shade }, a: { value: ground === 'wine' ? 0.62 : 0.3 }, edge: { value: [-1e6, -1e6 + 1] } }, transparent: true, depthTest: false, depthWrite: false,
    blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor,
    // the plane is flat, so its scale along z is free to carry the strength of the shadow
    vertexShader: 'varying vec2 u; varying float k; varying float y; void main(){ u = uv * 2. - 1.; k = length(instanceMatrix[2].xyz); vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); y = w.y; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'varying vec2 u; varying float k; varying float y; uniform vec3 c; uniform float a; uniform vec2 edge; void main(){ float d = 1. - min(1., length(u)); d = d * d * (3. - 2. * d); gl_FragColor = vec4(c, 1.); \n#include <colorspace_fragment>\n gl_FragColor = vec4(gl_FragColor.rgb, 1.) * d * a * k * smoothstep(edge.x, edge.y, y); }',
  })
  const quad = new PlaneGeometry(2, 2)
  const threadMaterial = new MeshStandardMaterial({ color: ground === 'wine' ? '#d9a9a2' : '#8c2a48', roughness: 0.6 })
  const threadGeometry = new CylinderGeometry(0.03, 0.03, 1, 8, 1, true).rotateZ(PI / 2)
  const haloMaterial = new ShaderMaterial({
    uniforms: { c: { value: new Color('#ffd9de') }, a: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false,
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 u; uniform vec3 c; uniform float a; void main(){ float r = length(u); float w = fwidth(r); float ring = smoothstep(.86 - w, .86 + w, r) * (1. - smoothstep(.93 - w, .93 + w, r)); gl_FragColor = vec4(c, 1.); \n#include <colorspace_fragment>\n gl_FragColor = vec4(gl_FragColor.rgb, 1.) * ring * a; }',
  })
  const halo = new Mesh(quad, haloMaterial); halo.renderOrder = 50; halo.visible = false; scene.add(halo)

  /* ---------- the pieces ---------- */

  let serial = 0
  function item(id, colour, letter, extra) {
    const m = model(id, colour, letter)
    const seed = (++serial * 0.61803) % 1
    return { id, colour, letter, m, hw: m.hw, hh: m.hh, p: id === 'letter' ? 2.7 : 2, sig: `${id}|${colour}|${letter || ''}`, index: -1, grow: 1, show: 1, wait: 0, gone: false, placed: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, ra: 0, a: 0, roll: id === 'letter' || id === 'link' ? 0 : seed * 6.283, seed, ...extra }
  }
  const make = (p, index) => item(p.id, p.colour, p.letter, { index })

  function normalise(d) {
    const pieces = (d?.pieces || []).filter((p) => p && p.id in CHARM && (p.id !== 'letter' || /^[A-Z]$/i.test(p.letter || '')))
      .map((p, i) => ({ id: p.id, colour: p.colour || FIRST[p.id], letter: p.id === 'letter' ? p.letter.toUpperCase() : '', i }))
    return { base: d?.base || 'necklace', metal: d?.metal === 'silver' ? 'silver' : 'gold', pieces }
  }

  /** Longest common run of the old and the new pieces: what stays keeps its place, the rest leaves or arrives. */
  function match(olds, news) {
    const n = olds.length, m = news.length
    const t = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = olds[i].sig === news[j].sig ? t[i + 1][j + 1] + 1 : max(t[i + 1][j], t[i][j + 1])
    const pairs = new Map(); let i = 0, j = 0
    while (i < n && j < m) { if (olds[i].sig === news[j].sig) pairs.set(j++, olds[i++]); else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++ }
    return pairs
  }

  let core = []        // pieces of the design on the thread, including those on their way off
  let hung = []        // charms of the design
  const trims = new Map() // dressing, chain links, clasp: kept by name so that they never jump
  const trim = (name, id, colour = '', extra) => {
    const sig = `${id}|${colour}|`
    let t = trims.get(name); if (!t || t.sig !== sig) { t = item(id, colour, '', extra); trims.set(name, t) }
    t.used = true; return t
  }

  function take(next, animate) {
    const want = next.pieces.map((p) => make(p, p.i))
    const before = [...core, ...hung].filter((q) => !q.gone).sort((a, b) => a.index - b.index)
    const pairs = match(before, want)
    const kept = new Set(pairs.values()); let k = 0
    const now = want.map((w, j) => {
      const o = pairs.get(j); if (o) { o.index = j; return o }
      if (animate) { w.grow = 0; w.show = 0; w.wait = 0.08 * k++ }
      return w
    })
    for (const o of before) if (!kept.has(o)) {
      o.gone = true; o.index = -1
      if (animate && o.placed) falling.push({ ...o, t: 0, vx: (o.seed - 0.5) * 160, vy: 40, vz: 90, spin: (o.seed - 0.5) * 7, mat: o.metal })
      if (!animate || CHARM[o.id]) o.grow = 0
    }
    // leaving pieces keep their place in the row while their gap closes
    const row = []; let j = 0
    const old = core.filter((o) => o.gone && o.grow > 0)
    const position = new Map(core.map((o, i) => [o, i]))
    for (const o of now) { if (CHARM[o.id]) continue; while (j < old.length && position.has(o) && position.get(old[j]) < position.get(o)) row.push(old[j++]); row.push(o) }
    core = [...row, ...old.slice(j)]
    hung = now.filter((o) => CHARM[o.id])
    design = next
  }

  /* ---------- the plan: which line, how large, what goes on it ---------- */

  const standing = (o) => o.id === 'letter' || o.id === 'jump' // on a hanging strand these stay upright, all others turn with the thread
  const width = (o) => (plan?.upright && standing(o) ? o.hh : o.hw) * 2 * o.grow
  const across = (list) => list.reduce((n, o) => n + o.hw * 2 * o.grow, 0)

  function arrange() {
    for (const t of trims.values()) t.used = false
    if (view === 'tray') tray(); else hero()
    for (const [k, t] of trims) if (!t.used) trims.delete(k)
  }

  function hang(o, on, below) { o.on = on; o.below = below }

  function hero() {
    const L = insets.left, R = W - insets.right, bottom = H - insets.bottom, top = insets.top
    const row = core
    const n = hung.length
    const room = max(120, bottom - top), wide = max(160, R - L)
    // The name decides size and centre; other pieces run on up the sides like the dressing does.
    let one = row.findIndex((o) => o.letter), end = row.findLastIndex((o) => o.letter)
    if (one < 0) { one = 0; end = row.length - 1 }
    const name = row.slice(one, end + 1), steady = name.filter((o) => !o.gone)
    const goalCore = steady.some((o) => o.letter) ? steady.reduce((k, o) => k + o.hw * 2, 0) + (n ? 0.1 : 0) : 1
    const drop = n ? 0.5 + max(...hung.map((o) => o.m.height)) : 0.75
    // Size of a pearl: as large as height and width allow, and the whole name on the readable part of the curve.
        const small = smooth(1100, 390, wide) // 1 on a phone: fewer and larger pieces
    let s = min(wide * lerp(0.043, 0.098, small), room * lerp(0.125, 0.14, small))
    s = min(s, 74, lerp(0.66, 1.0, small) * wide / max(1, goalCore), room / (drop + 1.7))
    const cx = (L + R) / 2
    const lineFor = (k) => {
      const cover = goalCore * k / min(wide, W)
      const low = max(bottom - (drop + 0.08) * k, 60), round = lerp(2.35, 3.3, smooth(0.45, 0.95, cover))
      let a = wide / 2 - k * lerp(0.3, 0.68, small)
      let c = hanging(cx, a, low, round)
      // With a header (insets.top) the beads leave at the sides of the screen before they come up to it.
      if (top > 0) for (let i = 0; i < 40 && reachAt(c, -(top + 0.62 * k)) < W / 2 + 0.55 * k; i++) { a *= 1.06; c = hanging(cx, a, low, round) }
      return c
    }
    const reachAt = (c, y) => { let x = 0; for (const p of c.p) if (p[1] <= y) x = max(x, abs(p[0] - cx)); return x }
    // Measured, not assumed: both ends of the name stay on the screen and below the header, whatever the insets are.
    for (let i = 0; i < 24; i++) {
      const q = lineFor(s).at(goalCore * s / 2)
      if (q.x + 0.42 * s < min(W, max(R, W * 0.5)) - 6 && -q.y - 0.62 * s > top) break
      s *= 0.965
    }
    goalS = s; if (!S) S = s
    const curve = lineFor(S)
    // The middle of the row, with room for the ring of the charm.
    const line = [...row]
    let bails = []
    if (n === 1 && steady.length % 2) hang(hung[0], steady[(steady.length - 1) / 2], true)
    else bails = hung.map((o, i) => [trim(`bail${i}`, 'bail'), o])
    // Dressing up to beyond the top edge on both sides.
    const half = curve.length / 2 / S + 3
    const side = (d) => {
      const out = []; let w = 0
      for (let i = 0; w < half && i < 90; i++) { const [id, c] = DRESS[i % DRESS.length].split(':'); const t = trim(`${d}${i}`, id, c || design.metal); out.push(t); w += t.hw * 2 }
      return out
    }
    const left = side('l').reverse(), right = side('r')
    if (!line.length) { line.push(trim('mid', 'pearl', 'white')); name.push(line[0]) }
    chain = [...left, ...line, ...right]
    // Several charms: spread evenly around the middle, each on the nearest gap.
    if (bails.length) {
      const gap = n > 1 ? max(...hung.map((o) => o.hw)) * 2 + 0.25 : 0
      const mid = across(line.slice(0, one)) + across(name) / 2; const base = left.length + one
      let marks = bails.map(([b, o], i) => ({ b, o, s: mid + (i - (n - 1) / 2) * gap }))
      const edges = []; let s0 = -across(left); chain.forEach((o, i) => { edges.push([i, s0]); s0 += o.hw * 2 * o.grow })
      marks = marks.map((m) => ({ ...m, i: edges.reduce((best, e) => (abs(e[1] - m.s) < abs(best[1] - m.s) - 1e-6 ? e : best), edges[base])[0] }))
      for (const m of marks.reverse()) { chain.splice(m.i, 0, m.b); hang(m.o, m.b, false) }
    }
    charms = hung
    const from = chain.indexOf(name[0]), to = chain.indexOf(name[name.length - 1])
    plan = { curve, from, to, stiff: 26, loose: 3.1, tilt: 0.72, limit: 0.75, gravity: true, cx, cy: 0, mode: 'hero' }
  }

  const off = { x: 0, y: 0, cx: 0, cy: 0, how: 1 }, goalOff = { x: 0, y: 0 } // where the middle of the drawing lies, in pearls
  const TRAY = {
    bracelet: { min: 17, p: 2.2, narrow: 0, lo: 1, hi: 1.7, max: 84 },
    necklace: { min: 32, p: 2.15, narrow: 0.24, lo: 0.72, hi: 1.55, max: 64 },
    'phone-strap': { min: 15, p: 2.1, narrow: 0.62, lo: 0.6, hi: 1.05, max: 84, strap: true },
    'bag-charm': { max: 92 },
  }

  /** Lays the design out once at size 1, measures it and works out size and place: whole, centred, as large as fits. */
  function fit() {
    const pad = min(26, W * 0.05)
    const L = insets.left + pad, R = W - insets.right - pad, T = insets.top + pad, B = H - insets.bottom - pad
    const w = max(80, R - L), h = max(80, B - T); const shape = TRAY[design.base] || TRAY.necklace
    const all = [...core, ...hung]; const kept = all.map((o) => o.grow); for (const o of all) o.grow = o.gone ? 0 : 1
    const was = S; const keep = [off.x, off.y]; S = 1; off.x = off.y = off.cx = off.cy = 0
    let best = null
    const tries = design.base === 'bag-charm' ? ['drop', 0, 0.35, 0.6, 0.85] : [clamp(w / h, shape.lo, shape.hi), clamp(w / h * 0.8, shape.lo, shape.hi), clamp(w / h * 1.25, shape.lo, shape.hi)]
    for (const how of tries) {
      tray(how); rest(); const b = bounds(); const s = min(w / (b[2] - b[0]), h / (b[3] - b[1]), shape.max)
      if (!best || s > best.s * (best.how === 'drop' ? 1.2 : 1.02)) best = { s, how, x: -(b[0] + b[2]) / 2, y: -(b[1] + b[3]) / 2 }
    }
    all.forEach((o, i) => { o.grow = kept[i] }); S = was;[off.x, off.y] = keep
    goalS = best.s; off.how = best.how; goalOff.x = best.x; goalOff.y = best.y
    off.cx = (L + R) / 2; off.cy = -(T + B) / 2
    if (!S) S = goalS
  }
  function bounds() {
    const b = [1e9, 1e9, -1e9, -1e9]
    const add = (x, y, r) => { b[0] = min(b[0], x - r); b[1] = min(b[1], y - r); b[2] = max(b[2], x + r); b[3] = max(b[3], y + r) }
    for (const o of chain) add(o.rx, o.ry, o.id === 'link' ? 0.14 : max(o.hw, o.hh) * 0.97)
    for (const c of charms) {
      const o = c.on; if (!o || c.gone) continue; pend(c); const a = c.goal, d = o.id === 'letter' ? 0.75 : 0.36
      const x = o.rx + sin(a) * d, y = o.ry - cos(a) * d
      for (const [sx, sy, r] of c.m.shadow) add(x + cos(a) * sx - sin(a) * sy, y + sin(a) * sx + cos(a) * sy, r + 0.05)
    }
    if (plan.clasp) { const o = plan.clasp.on, a = plan.clasp.a === null ? o.rt + PI / 2 : 0; for (const t of [0.8, 1.8]) add(o.rx - sin(a) * t, o.ry + cos(a) * t, 0.5) }
    if (plan.crown) { const y = max(chain[0].ry, chain[chain.length - 1].ry); plan.crown.crimp ? add((chain[0].rx + chain[chain.length - 1].rx) / 2, y + 1.3, 0.92) : add((chain[0].rx + chain[chain.length - 1].rx) / 2, y, 0.42) }
    return b
  }

  /** The charms directly before and after the letters, as many as have room side by side below them. */
  function besideName(order) {
    const one = order.findIndex((o) => o.letter), end = order.findLastIndex((o) => o.letter); if (one < 0) return []
    let a = one, b = end; while (a > 0 && CHARM[order[a - 1].id]) a--; while (b < order.length - 1 && CHARM[order[b + 1].id]) b++
    const all = [...order.slice(a, one), ...order.slice(end + 1, b + 1)]
    const room = order.slice(one, end + 1).reduce((n, o) => n + (CHARM[o.id] ? 0 : o.hw * 2), 0)
    if (order.slice(one, end + 1).some((o) => CHARM[o.id])) return []
    return all.length < 2 || max(...all.map((o) => o.hw)) * 2 * (all.length - 1) + 0.2 <= room ? all : [order[end + 1] && CHARM[order[end + 1].id] ? order[end + 1] : order[one - 1]]
  }

  function tray(how = off.how) {
    const base = design.base; const shape = TRAY[base] || TRAY.necklace
    const X = off.cx + off.x * S, Y = off.cy + off.y * S
    // thread row: pieces, with a ring where a charm hangs, and chain between two charms that would touch
    const row = []; let clear = -9, x = 0; let links = 0
    const all = [...core, ...hung]
    const order = design.pieces.map((p) => all.find((o) => o.index === p.i)).filter(Boolean)
    const leaving = core.filter((o) => o.gone && o.grow > 0)
    const vertical = base === 'bag-charm'
    const tail = vertical && order.length && CHARM[order[order.length - 1].id] ? order.pop() : null
    // A charm right beside the name belongs to it and hangs from its middle, as in the hero. Moved further away, or in
    // between the letters, it hangs where it was put.
    const middle = vertical ? [] : besideName(order)
    order.forEach((o) => {
      if (middle.includes(o)) return
      if (CHARM[o.id]) {
        while (x - o.hw < clear) { row.push(trim(`g${links++}`, 'link')); x += 0.23 } clear = x + o.hw + 0.12
        const b = trim(`bail${o.index}`, 'bail'); row.push(b); hang(o, b, false)
      } else { row.push(o); x += o.hw * 2 }
    })
    for (const o of leaving) { const i = core.indexOf(o); const next = core.slice(i + 1).find((q) => row.includes(q)); next ? row.splice(row.indexOf(next), 0, o) : row.push(o) }
    if (middle.length) {
      const one = row.findIndex((o) => o.letter), end = row.findLastIndex((o) => o.letter), name = row.slice(one, end + 1)
      if (middle.length === 1 && name.length % 2) hang(middle[0], name[(name.length - 1) / 2], true)
      else {
        const gap = max(...middle.map((o) => o.hw)) * 2 + 0.2, half = across(name) / 2; const spots = []
        middle.forEach((o, k) => {
          const want = half + (k - (middle.length - 1) / 2) * gap; let s = 0, best = 0, off_ = 1e9
          for (let i = 0; i <= name.length; i++) { if (abs(s - want) < off_ - 1e-6) { off_ = abs(s - want); best = i } if (i < name.length) s += name[i].hw * 2 * name[i].grow }
          spots.push([one + best, o])
        })
        for (const [i, o] of spots.reverse()) { const b = trim(`bail${o.index}`, 'bail'); row.splice(i, 0, b); hang(o, b, false) }
      }
    }
    charms = hung

    if (vertical) {
      const clasp = trim('clasp', 'clasp'), jump = trim('jump', 'jump'), end = trim('end', 'jump')
      if (tail) hang(tail, end, false)
      chain = tail ? [jump, ...row, end] : [jump, ...row]
      const drop = how === 'drop'
      const len = chain.reduce((n, o) => n + (drop && standing(o) ? o.hh : o.hw) * 2 * o.grow, 0) * S
      const pts = []; let px = X, py = Y; const n = 160
      // hanging straight, or laid in a lazy wave (sloping by `how`) that ends by turning down, so that the charm lies straight
      for (let i = 0; i <= n; i++) { const t = i / n; pts.push([px, py]); const a = drop ? -PI / 2 : max(-PI / 2, 0.34 * cos(t * PI * 1.35) * (1 - how * 0.4) - how - 1.15 * smooth(0.86, 1, t)); px += cos(a) * len / n; py += sin(a) * len / n }
      plan = { curve: new Curve(pts, { zero: 0 }), from: 0, to: chain.length - 1, start: 0.1, clasp: { o: clasp, on: jump, a: drop ? 0 : null }, mode: drop ? 'drop' : 'laid',
        ...(drop ? { upright: true, stiff: 30, loose: 2.4, tilt: 0, limit: 0, gravity: true } : { stiff: 60, loose: 7, tilt: 0.8, limit: 0.62 }) }
      return
    }

    const body = row.reduce((n, o) => n + o.hw * 2 * o.grow, 0)
    const topW = shape.strap ? 0.7 : 1.75
    const len = max(shape.min, body + topW + (shape.strap ? 1.2 : 2.6))
    const curve = loop(len * S, how, shape); for (const p of curve.p) { p[0] += X; p[1] += Y }
    // chain up both sides, clasp or cord end at the top
    const nl = max(0, floor((len - body - topW) / 2 / 0.232))
    const left = [], right = []
    for (let i = 0; i < nl; i++) { left.push(trim(`a${i}`, 'link')); right.push(trim(`b${i}`, 'link')) }
    chain = [...left.reverse(), ...row, ...right]
    plan = { curve, from: left.length, to: left.length + row.length - 1, stiff: base === 'bracelet' ? 90 : 60, loose: 8, tilt: 0.86, limit: 1.05, outward: true, mode: 'laid',
      crown: shape.strap ? { crimp: trim('crimp', 'crimp') } : { clasp: trim('clasp', 'clasp'), jump: trim('jump', 'jump') } }
  }

  /* ---------- where everything rests ---------- */

  function angleOf(o, a) {
    if (o.id !== 'letter') return a
    if (plan.upright) return 0
    return clamp(a * plan.tilt, -plan.limit, plan.limit)
  }
  const turned = (o, a) => (plan.upright && !standing(o) ? a + PI / 2 : a)
  const need = (a, b, ax, bx, dir) => (reach(a.hw, a.hh, a.p, turned(a, ax), dir) * a.grow + reach(b.hw, b.hh, b.p, turned(b, bx), dir) * b.grow) * S * (a.id === 'letter' && b.id === 'letter' ? 1.012 : 1.0)

  function rest() {
    const { curve, from, to } = plan
    const n = chain.length; if (!n) return
    const set = (o, s) => { const q = curve.at(s); o.s = s; o.rx = q.x; o.ry = q.y; o.rt = q.a; o.ra = angleOf(o, plan.upright ? 0 : q.a) }
    const step = (o, prev, d) => {
      let s = prev.s + d * (width(prev) + width(o)) / 2 * S
      for (let i = 0; i < 4; i++) {
        set(o, s)
        const dx = o.rx - prev.rx, dy = o.ry - prev.ry; const dir = plan.upright ? PI / 2 : Math.atan2(dy, dx)
        const e = need(prev, o, prev.ra, o.ra, dir) - hypot(dx, dy)
        s += d * e; if (abs(e) < 0.001 * S) break
      }
      set(o, s)
    }
    if (plan.start !== undefined) {
      set(chain[0], plan.start * S); for (let i = 1; i < n; i++) step(chain[i], chain[i - 1], 1)
      return
    }
    // Start at the middle of the row and walk both ways; then shift until the row is centred.
    let mid = from, acc = 0; const total = chain.slice(from, to + 1).reduce((k, o) => k + width(o), 0)
    if (to < from) mid = floor(n / 2)
    else while (mid < to && acc + width(chain[mid]) < total / 2) acc += width(chain[mid++])
    let s0 = to < from ? 0 : (acc + width(chain[mid]) / 2 - total / 2) * S
    for (let pass = 0; pass < 2; pass++) {
      set(chain[mid], s0)
      for (let i = mid + 1; i < n; i++) step(chain[i], chain[i - 1], 1)
      for (let i = mid - 1; i >= 0; i--) step(chain[i], chain[i + 1], -1)
      if (to < from) break
      const a = chain[from], b = chain[to]
      s0 -= (a.s - width(a) / 2 * S + b.s + width(b) / 2 * S) / 2
    }
  }

  /** Straight from plan to picture: no motion. */
  function settle() {
    if (view === 'tray') { fit(); Object.assign(off, goalOff) }
    S = goalS || S; arrange(); S = goalS; arrange(); rest()
    for (const o of chain) { o.x = o.rx; o.y = o.ry; o.z = 0; o.vx = o.vy = o.vz = 0; o.a = o.ra; o.grow = o.gone ? 0 : 1; o.show = 1; o.wait = 0; o.placed = true }
    for (const c of charms) { c.grow = 1; c.show = 1; c.wait = 0; c.placed = true; pend(c); c.w = 0; c.tw = 0; c.ang = c.goal; c.tip = 0 }
    core = core.filter((o) => !o.gone); falling = []
  }
  function pend(c) {
    const o = c.on; if (!o) return
    c.goal = plan.outward ? o.rt : 0
    if (c.ang === undefined) { c.ang = c.goal; c.w = 0; c.tip = 0; c.tw = 0 }
  }

  /* ---------- motion ---------- */

  const pointer = { x: -1e4, y: 0, vx: 0, vy: 0, in: false, grab: null, moved: 0 }
  const STEP = 1 / 120

  function tick(dt) {
    let busy = 0
    // sizes: gaps open first, then the piece slides in
    for (const o of core) {
      if (o.gone) { o.grow = max(0, o.grow - dt / 0.28); busy = 1; continue }
      if (o.wait > 0) { o.wait -= dt; busy = 1; continue }
      if (o.grow < 1) { o.grow = min(1, o.grow + dt / 0.26); busy = 1 }
      if (o.show < 1) { if (o.grow > 0.35) o.show = min(1, o.show + dt / 0.42); busy = 1 }
    }
    for (const o of hung) { if (o.wait > 0) { o.wait -= dt; busy = 1 } else if (o.show < 1) { o.grow = 1; const was = o.show; o.show = min(1, o.show + dt / 0.5); if (was < 0.96 && o.show >= 0.96) o.w += (o.seed - 0.3) * 2; busy = 1 } }
    if (core.some((o) => o.gone && o.grow <= 0)) core = core.filter((o) => !(o.gone && o.grow <= 0))
    if (abs(goalS - S) > 0.02) { S += (goalS - S) * (1 - exp(-dt * 7)); busy = 1 } else S = goalS
    if (view === 'tray') for (const k of ['x', 'y']) if (abs(goalOff[k] - off[k]) > 0.002) { off[k] += (goalOff[k] - off[k]) * (1 - exp(-dt * 7)); busy = 1 }
    if (busy || dirty) { arrange(); rest(); dirty = false }

    // while pieces thread on or slip off, a steadying hand holds the line; then it swings free again
    steady += ((busy && core.some((o) => o.gone || o.grow < 1) ? 1 : 0) - steady) * (1 - exp(-dt * (steady > 0.5 ? 5 : 30)))
    const steps = max(1, round(dt / STEP)); const h = dt / steps
    let energy = 0
    const n = chain.length
    for (let k = 0; k < steps; k++) {
      const damp = exp(-(plan.loose + 16 * steady + landing) * h)
      for (let i = 0; i < n; i++) {
        const o = chain[i]
        if (!o.placed) { // new on the thread: start where its neighbours are
          const q = chain[i - 1]?.placed ? chain[i - 1] : chain.slice(i + 1).find((c) => c.placed)
          if (q) { o.x = o.rx + (q.x - q.rx); o.y = o.ry + (q.y - q.ry); o.z = q.z; o.vx = q.vx; o.vy = q.vy; o.vz = q.vz } else { o.x = o.rx; o.y = o.ry }
          o.a = o.ra; o.placed = true
        }
        o.px = o.x; o.py = o.y; o.pz = o.z
        // held by the thread, light near the middle and firm near the ends
        const edge = plan.mode === 'hero' ? 1 + 2.2 * smooth(0.6, 1, abs(o.rx - plan.cx) / (W / 2)) : 1
        const s = plan.stiff * edge * (1 + 9 * steady)
        o.vx += (o.rx - o.x) * s * h; o.vy += (o.ry - o.y) * s * h; o.vz += -o.z * s * 1.4 * h
        o.vx *= damp; o.vy *= damp; o.vz *= damp
        if (pointer.grab?.o === o) { o.vx += (pointer.gx - o.x) * 420 * h; o.vy += (pointer.gy - o.y) * 420 * h; o.vx *= 0.93; o.vy *= 0.93 }
        o.x += o.vx * h; o.y += o.vy * h; o.z += o.vz * h
      }
      // a full thread is stiff: a bead cannot jump out of the line of its neighbours
      for (let i = 1; i < n - 1; i++) {
        const a = chain[i - 1], o = chain[i], b = chain[i + 1]; if (pointer.grab?.o === o) continue
        o.x += ((a.x + b.x) / 2 + o.rx - (a.rx + b.rx) / 2 - o.x) * 0.3
        o.y += ((a.y + b.y) / 2 + o.ry - (a.ry + b.ry) / 2 - o.y) * 0.3
        o.z += ((a.z + b.z) / 2 - o.z) * 0.3
      }
      // it does not stretch and beads do not enter each other
      for (let it = 0; it < 5; it++) for (let j = 1; j < n; j++) {
        const i = it & 1 ? n - j : j
        const a = chain[i - 1], b = chain[i]
        let dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z; const d = hypot(dx, dy, dz) || 1e-3
        const e = (need(a, b, a.a, b.a, plan.upright ? PI / 2 : Math.atan2(dy, dx)) - d) / d * 0.5
        dx *= e; dy *= e; dz *= e
        a.x -= dx; a.y -= dy; a.z -= dz; b.x += dx; b.y += dy; b.z += dz
      }
      for (let i = 0; i < n; i++) {
        const o = chain[i]; const ox = o.vx, oy = o.vy
        o.vx = (o.x - o.px) / h; o.vy = (o.y - o.py) / h; o.vz = (o.z - o.pz) / h
        const lim = 60 * S; o.vx = clamp(o.vx, -lim, lim); o.vy = clamp(o.vy, -lim, lim)
        o.ax = o.vx - ox; o.ay = o.vy - oy
      }
      for (let i = 0; i < n; i++) {
        const o = chain[i], a = chain[max(0, i - 1)], b = chain[min(n - 1, i + 1)]
        const t = plan.upright ? Math.atan2(a.x - b.x, a.y - b.y) * -1 : Math.atan2(b.y - a.y, b.x - a.x)
        const goal = o.id === 'letter' ? (plan.upright ? clamp(t, -0.5, 0.5) * 0.8 : clamp(t * plan.tilt, -plan.limit, plan.limit)) : (plan.upright ? t : t)
        let d = goal - o.a; d -= round(d / (2 * PI)) * 2 * PI; o.a += d * min(1, h * 26)
      }
      // charms swing like the pendulums they are
      for (const c of charms) {
        if (!c.on) continue; pend(c)
        const w0 = plan.gravity ? 38 : 60, cd = plan.gravity ? 1.5 : 6
        c.w += (-(c.ang - c.goal) * w0 - c.w * cd) * h - clamp(c.on.ax || 0, -S, S) / (S * 2.1) * 0.55
        c.tw += (-c.tip * 44 - c.tw * 1.9) * h - clamp(c.on.ay || 0, -S, S) / (S * 6)
        c.ang += c.w * h; c.tip = clamp(c.tip + c.tw * h, -0.5, 0.5)
        const lim = 0.36; if (abs(c.ang - c.goal) > lim) { c.ang = c.goal + sign(c.ang - c.goal) * lim; c.w *= -0.25 }
        energy = max(energy, abs(c.w) * 20, abs(c.tw) * 20, abs(c.ang - c.goal) * 60)
      }
    }
    for (const o of chain) energy = max(energy, abs(o.vx), abs(o.vy), abs(o.vz), abs(o.x - o.rx) < 40 * S ? 0 : 9)
    falling = falling.filter((f) => { f.t += dt; f.vy -= 1700 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z = (f.z || 0) + f.vz * dt; f.a += f.spin * dt; return f.t < 0.34 })
    if (falling.length || pointer.grab) busy = 1
    pointer.vx *= exp(-dt * 12); pointer.vy *= exp(-dt * 12)
    lift += ((selected >= 0 ? 1 : 0) - lift) * (1 - exp(-dt * 12)); if (abs((selected >= 0 ? 1 : 0) - lift) > 0.01) busy = 1
    landing *= exp(-dt * 0.7)
    return busy || energy > 1.2
  }
  let lift = 0, dirty = true, steady = 0, landing = 0

  /* ---------- drawing ---------- */

  const metalOf = (key) => (key === 'metal' ? `metal:${design.metal}` : key)
  function drawModel(m, sig, x, y, z, a, scale, { roll = 0, tip = 0, yaw = 0, seed = 0, shadow = 1 } = {}) {
    dummy.position.set(x, y, z); dummy.scale.setScalar(max(scale, 1e-4)); dummy.rotation.set(0, 0, 0)
    dummy.rotation.order = 'ZYX'; dummy.rotation.set(roll + tip, yaw, a)
    m.parts.forEach((p, i) => { const k = metalOf(p.material); const mt = materials.get(k); put(pool(p.geometry, mt, `${sig}/${i}/${k}`, mt.transparent ? 5 : 1), seed) })
    // shadow on the page behind: down and to the right, away from the key light
    const ca = cos(a), sa = sin(a)
    const gap = view === 'tray' ? 0.16 : 0.3
    if (shadow > 0.02) for (const [sx, sy, r] of m.shadow || []) {
      dummy.position.set(x + (ca * sx - sa * sy) * scale + scale * gap * 0.62 + z * 0.2, y + (sa * sx + ca * sy) * scale - scale * gap - z * 0.3, -S * 0.6)
      dummy.rotation.set(0, 0, 0); const q = r * scale * (view === 'tray' ? 1.62 : 1.9) + abs(z) * 0.3; dummy.scale.set(q, q, shadow)
      put(pool(quad, shadowMaterial, 'shadow', -5))
    }
  }

  const spot = new Map() // piece -> where it is drawn, for clicks
  function draw() {
    for (const q of pools.values()) q.n = 0
    spot.clear()
    const top = 1.6 * S
    halo.visible = false
    const ringAt = (x, y, r) => { halo.visible = lift > 0.02; halo.position.set(x, y, S * 1.2); halo.scale.setScalar(r * lerp(1.25, 1, lift)); haloMaterial.uniforms.a.value = lift }
    chain.forEach((o, i) => {
      if (plan.mode === 'hero' && o.y > top + 60) return
      if (o.gone || o.wait > 0 && o.show === 0) return
      let { x, y, z } = o; let sc = S
      let shadow = 1
      if (o.show < 1) { const e = 1 - (1 - o.show) ** 3; shadow = e * e; y += (1 - e) * 2.4 * S; z += (1 - e) * 2.2 * S; sc *= lerp(0.55, 1, min(1, o.show * 2.2)) * min(1, o.show * 6) }
      const on = o.index >= 0 && o.index === selected
      if (on) { z += lift * S * 0.9; sc *= 1 + 0.1 * lift; ringAt(x, y, S * 0.92) }
      const roll = o.id === 'link' ? (i % 2 ? PI / 2 + 0.25 : 0.25) : o.id === 'letter' ? 0 : o.roll
      const a = turned(o, o.a)
      drawModel(o.m, o.sig, x, y, z, a, sc, { seed: o.seed, shadow, roll: o.id === 'bail' ? 0 : roll, yaw: o.id === 'letter' ? clamp(o.z / S * 0.05, -0.3, 0.3) : 0 })
      if (o.index >= 0) spot.set(o, [[x, y, max(o.hw, o.hh) * S]])
    })
    // thread between beads; chain needs none
    for (let i = 1; i < chain.length; i++) {
      const a = chain[i - 1], b = chain[i]
      if (a.id === 'link' && b.id === 'link' || plan.mode === 'hero' && min(a.y, b.y) > top) continue
      const dx = b.x - a.x, dy = b.y - a.y; const d = hypot(dx, dy)
      dummy.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); dummy.rotation.set(0, 0, Math.atan2(dy, dx)); dummy.scale.set(d, S, S)
      put(pool(threadGeometry, threadMaterial, 'thread', 1))
    }
    for (const c of charms) {
      const o = c.on; if (!o || c.wait > 0 && c.show === 0) continue
      const dir = c.ang - PI / 2 // where the charm points
      let down = o.id === 'bail' ? 0.29 : o.id === 'jump' ? 0.17 : reach(o.hw, o.hh, o.p, o.a, dir)
      if (o.id === 'jump' && plan.upright) down = 0.17
      let sc = S, lx = 0, ly = 0, lz = 0
      if (c.show < 1) { const e = 1 - (1 - c.show) ** 3; ly = -(1 - e) * (insets.clear ? 0.8 : 2.6) * S; lz = (1 - e) * 2 * S; sc *= min(1, c.show * 3) }
      const on = c.index === selected && selected >= 0; if (on) { lz += lift * S * 0.5; sc *= 1 + 0.05 * lift }
      if (o.id === 'letter' || (o.id !== 'bail' && o.id !== 'jump')) {
        drawModel(model('loop'), 'loop', o.x + cos(dir) * down * S, o.y + sin(dir) * down * S, o.z, c.ang, S)
        down += 0.1
      }
      const x = o.x + cos(dir) * down * S + lx, y = o.y + sin(dir) * down * S + ly, z = o.z + lz + 0.02 * S
      if (c.show < 1 && insets.clear) sc = min(sc, lerp(max(0, y + insets.clear) / (c.m.height + 0.3), S, smooth(0.6, 1, c.show)))
      drawModel(c.m, c.sig, x, y, z, c.ang, sc, { tip: c.tip, yaw: c.w * 0.05, shadow: smooth(0.3, 1, c.show) })
      c.x = x; c.y = y; c.z = z; c.a = c.ang; c.placed = true // where it would fall from
      const ca = cos(c.ang), sa = sin(c.ang)
      spot.set(c, (c.m.shadow || []).map(([sx, sy, r]) => [x + (ca * sx - sa * sy) * S, y + (sa * sx + ca * sy) * S, r * S * 1.1]))
      if (on) { const m = c.m.height / 2; ringAt(x + sa * m * S, y - ca * m * S, max(c.m.height, c.hw * 2) * 0.62 * S) }
    }
    drawEnds(); if (insets.clear) shadowMaterial.uniforms.edge.value = [-insets.clear, -insets.clear + 0.5 * S]
    for (const f of falling) {
      let sc = S * (1 - smooth(0.1, 0.34, f.t))
      if (insets.clear) sc = min(sc, max(0, f.y + insets.clear) / (f.m.height ? f.m.height + 0.1 : f.hh * 1.25)) // gone before it reaches the words
      drawModel(f.m, f.sig, f.x, f.y, f.z, f.a || 0, sc, { roll: CHARM[f.id] ? 0 : f.roll, tip: f.tip || 0, seed: f.seed, shadow: 1 - smooth(0, 0.14, f.t) })
    }
    let calls = 0
    for (const q of pools.values()) { q.mesh.count = q.n; q.mesh.visible = q.n > 0; q.mesh.instanceMatrix.needsUpdate = true; if (q.mesh.instanceColor) q.mesh.instanceColor.needsUpdate = true; calls += q.n > 0 }
    renderer.render(scene, camera)
    if (!ready) { ready = true; onReady?.() }
    return calls
  }

  function drawEnds() {
    if (plan.clasp) {
      const { o, on, a } = plan.clasp
      const ang = a === null ? on.a + PI / 2 : on.a * 0
      drawModel(o.m, 'clasp', on.x - sin(ang) * 0.12 * S, on.y + cos(ang) * 0.12 * S, on.z, ang, S)
    }
    if (plan.crown && chain.length) {
      const first = chain[0], last = chain[chain.length - 1]
      const mx = (first.x + last.x) / 2, my = max(first.y, last.y)
      if (plan.crown.clasp) {
        // the clasp closes the ring: hook on one side, jump ring on the other
        const dx = first.x - last.x, dy = first.y - last.y; const d = hypot(dx, dy) || 1; const k = 0.62
        const ux = dx / d, uy = dy / d; const long = 2.2 * k + 0.3 // drawn from the left end towards the right one
        const start = (d / S - long) / 2
        const cx = last.x + ux * (start + 0.12) * S, cy = last.y + uy * (start + 0.12) * S
        drawModel(plan.crown.clasp.m, 'clasp', cx, cy, 0, Math.atan2(uy, ux) - PI / 2, S * k)
        drawModel(plan.crown.jump.m, 'jump', cx + ux * (2.2 * k) * S, cy + uy * (2.2 * k) * S, 0, 0, S * 0.9, { roll: 0.9 })
        cord(last.x, last.y, cx, cy); cord(first.x, first.y, cx + ux * 2.3 * k * S, cy + uy * 2.3 * k * S)
      } else {
        const y = my + 0.32 * S
        drawModel(plan.crown.crimp.m, 'crimp', mx, y, 0, 0, S)
        cord(first.x, first.y, mx, y - 0.2 * S); cord(last.x, last.y, mx, y - 0.2 * S)
        let px = mx, py = y + 0.2 * S // the loop that ties to the case
        for (let i = 1; i <= 26; i++) { const t = i / 26 * 2 * PI; const x = mx + 0.34 * sin(t) * (1 - cos(t)) * 0.75 * S, q = y + 0.2 * S + (1 - cos(t)) * 0.82 * S; cord(px, py, x, q, 1.5); px = x; py = q }
      }
    }
  }
  function cord(x1, y1, x2, y2, fat = 1) {
    const d = hypot(x2 - x1, y2 - y1); if (d < 0.5) return
    dummy.position.set((x1 + x2) / 2, (y1 + y2) / 2, 0); dummy.rotation.set(0, 0, Math.atan2(y2 - y1, x2 - x1)); dummy.scale.set(d * 1.06, S * fat, S * fat)
    put(pool(threadGeometry, threadMaterial, 'thread', 1))
  }

  /* ---------- the loop: only while something moves and somebody can see it ---------- */

  const still = () => calm.matches
  function wake() {
    if (still()) { if (W && alive) { settle(); draw() } return }
    quiet = 0; if (!frame && alive && seen && !document.hidden && W) { last = 0; if (ratio > pace) { ratio = pace; size(); draw() } frame = requestAnimationFrame(run) }
  }
  function run(now) {
    frame = 0; if (!alive || !seen || document.hidden) return
    const real = last ? (now - last) / 1000 : 1 / 60; last = now
    const dt = min(real, 1 / 20)
    const moving = tick(dt); draw()
    // a slow device gets fewer pixels, not fewer frames
    if (real < 0.5 && ++frames > 8) { slow = slow * 0.9 + real * 0.1; if (frames > (slow > 1 / 15 ? 12 : 40) && slow > 1 / 38 && ratio > 1) { ratio = slow > 1 / 15 ? 1 : max(1, ratio - 0.25); size(); draw(); frames = 0; slow = 0; pace = ratio } }
    quiet = moving ? 0 : quiet + 1
    if (quiet < 24) frame = requestAnimationFrame(run)
    else if (ratio < best) { ratio = best; size(); draw() } // at rest there is time for every pixel
  }

  function size() {
    renderer.setPixelRatio(ratio); renderer.setSize(W, H, false)
    camera.aspect = W / H; camera.position.set(W / 2, -H / 2, H * DEPTH); camera.near = H * DEPTH * 0.4; camera.far = H * DEPTH * 1.6; camera.updateProjectionMatrix()
  }
  function measure() {
    const w = el.clientWidth, h = el.clientHeight
    if (!w || !h || (w === W && h === H)) return
    const first = !W; W = w; H = h
    // plain screens get twice the pixels, scaled down by the browser: thin gold rims need it
    if (first) best = ratio = max(1, min(2, sqrt(5.4e6 / (W * H))))
    if (options.pixelRatio) best = ratio = options.pixelRatio
    size()
    if (first) begin(); else { settle(); draw() }
  }

  function begin() {
    take(design, false); settle()
    if (still() || !intro) { draw(); return }
    if (view === 'hero') {
      // The one orchestrated moment: the strand drops in from above and settles.
      for (const o of chain) { o.y += H * 0.62 + abs(o.rx - W / 2) * 0.25; o.x += (o.rx - W / 2) * 0.03 }
      for (const c of charms) c.w = 1.6
      landing = 3.4 // extra damping that fades: one rebound, not three
    } else for (const c of charms) c.w = 0.8
    wake()
  }

  /* ---------- the visitor's hand ---------- */

  const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, -(e.clientY - r.top)] }
  function hit(x, y) {
    let best = null, d = 1
    for (const [o, list] of spot) for (const [sx, sy, r] of list) { const q = hypot(x - sx, y - sy) / max(r, 14); if (q < d) { d = q; best = o } }
    return best
  }
  function nearest(x, y) { let b = null, d = 1e9; for (const o of chain) { const q = hypot(o.x - x, o.y - y); if (q < d) { d = q; b = o } } return [b, d] }
  function onMove(e) {
    if (still()) return
    const [x, y] = local(e); const t = performance.now(); const dt = clamp((t - (pointer.t || t)) / 1000, 0.004, 0.05); pointer.t = t
    const mx = x - pointer.x, my = y - pointer.y; const known = pointer.x > -9e3; pointer.x = x; pointer.y = y
    if (pointer.grab) {
      pointer.moved += hypot(mx, my); const g = pointer.grab; const o = g.o
      let dx = x - g.x, dy = y - g.y; const l = hypot(dx, dy), most = (view === 'tray' ? 1.1 : 3) * S; const k = l > 1 ? most * (1 - exp(-l / most)) / l : 1
      pointer.gx = o.rx + dx * k; pointer.gy = o.ry + dy * k; wake(); return
    }
    if (!known || y > 40 || y < -H - 40 || x < -40 || x > W + 40) return
    const vx = clamp(mx / dt, -2400, 2400), vy = clamp(my / dt, -2400, 2400); let any = false
    const R = 1.7 * S; const force = view === 'tray' ? 0.05 : 0.14
    for (const o of chain) { const d = hypot(o.x - x, o.y - y); if (d < R * 2) { const f = exp(-d * d / (R * R)) * force; o.vx += vx * f; o.vy += vy * f * 0.6; o.vz -= hypot(vx, vy) * f * 0.35; any = true } }
    for (const c of charms) for (const [sx, sy] of spot.get(c) || []) { const d = hypot(sx - x, sy - y); if (d < R) { c.w += clamp(vx / S * 0.012, -0.8, 0.8); any = true; break } }
    if (any) wake()
    if (onSelect && e.pointerType === 'mouse') canvas.style.cursor = hit(x, y) ? 'pointer' : ''
  }
  function onDown(e) {
    if (e.button) return
    const [x, y] = local(e); pointer.moved = 0; pointer.start = hit(x, y); pointer.sx = x; pointer.sy = y
    if (still()) return
    let [o, d] = nearest(x, y); if (pointer.start?.on) { o = pointer.start.on; d = 0 }
    if (o && d < S * 1.3) { pointer.grab = { o, x, y }; pointer.gx = o.rx; pointer.gy = o.ry; pointer.x = x; pointer.y = y; if (e.pointerType === 'mouse') { canvas.setPointerCapture?.(e.pointerId); canvas.style.cursor = 'grabbing' } wake() }
  }
  function onUp(e) {
    const was = pointer.grab; pointer.grab = null; if (was) { canvas.style.cursor = ''; wake() }
    if (e.type !== 'pointerup' || !onSelect) return
    const [x, y] = local(e)
    if (hypot(x - pointer.sx, y - pointer.sy) < 7) { const o = pointer.start; api.select(o ? o.index : -1); onSelect(o ? o.index : -1) }
  }
  let scrollY_ = scrollY
  function onScroll() {
    const d = clamp(scrollY - scrollY_, -120, 120); scrollY_ = scrollY
    if (!seen || still() || view === 'tray') return
    for (const o of chain) { const m = 1 - smooth(0.1, 1, abs(o.rx - W / 2) / (W / 2)); o.vy += d * 1.6 * m; o.vx += d * 0.5 * m * sin(o.rx * 0.004) }
    for (const c of charms) c.w += d * 0.006
    wake()
  }
  const onHide = () => { if (document.hidden) { cancelAnimationFrame(frame); frame = 0 } else wake() }
  const onLost = (e) => { e.preventDefault(); alive = false; cancelAnimationFrame(frame); frame = 0; onFail?.(new Error('WebGL context lost')) }
  const onCalm = () => { if (W && calm.matches) { settle(); draw() } }

  const watch = new ResizeObserver(measure)
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) wake(); else { cancelAnimationFrame(frame); frame = 0 } }, { rootMargin: '60px' })
  if (interactive) {
    addEventListener('pointermove', onMove, { passive: true }); canvas.addEventListener('pointerdown', onDown)
    addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp); addEventListener('scroll', onScroll, { passive: true })
  } else canvas.style.pointerEvents = 'none'
  document.addEventListener('visibilitychange', onHide)
  canvas.addEventListener('webglcontextlost', onLost)
  calm.addEventListener('change', onCalm)

  /** How deep two neighbours are inside each other, in pearls; 0 is touching. */
  let worst = 0
  function cutting() {
    let cut = 0
    for (let i = 1; i < chain.length; i++) { const a = chain[i - 1], b = chain[i]; const d = hypot(b.x - a.x, b.y - a.y, b.z - a.z); cut = max(cut, (need(a, b, a.a, b.a, plan.upright ? PI / 2 : Math.atan2(b.y - a.y, b.x - a.x)) - d) / S) }
    return cut
  }

  const api = {
    setDesign(next) {
      const d = normalise(next); const rebase = d.base !== design.base
      const motion = W && ready && !still()
      take(d, motion && !rebase); if (selected >= d.pieces.length) selected = -1
      if (!W || !alive) return
      if (!motion) { settle(); draw(); return }
      if (rebase) { settle(); for (const o of chain) { o.z = 0; o.y += 0.5 * S } for (const c of charms) c.w = 1.4 }
      if (view === 'tray') fit()
      dirty = true; arrange(); rest(); wake()
    },
    setInsets(next) {
      const n = { ...insets, ...next }; if (['top', 'right', 'bottom', 'left', 'clear'].every((k) => n[k] === insets[k])) return
      insets = n; if (!W || !alive) return
      if (still() || !frame) { settle(); draw() } else { if (view === 'tray') fit(); dirty = true; arrange() }
    },
    /** Marks a piece from outside, for the keyboard; -1 clears. */
    select(i) { selected = i ?? -1; if (still()) { lift = selected >= 0 ? 1 : 0; if (W && alive) draw() } else { if (selected >= 0) lift = 0; wake() } },
    /** The settled strand as a transparent webp. */
    still(quality = 0.88) {
      if (!alive || !W) return Promise.reject(new Error('Nothing to draw'))
      settle(); draw()
      return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('No picture'))), 'image/webp', quality))
    },
    destroy() {
      alive = false; cancelAnimationFrame(frame); watch.disconnect(); sight.disconnect()
      removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp); removeEventListener('scroll', onScroll)
      document.removeEventListener('visibilitychange', onHide); calm.removeEventListener('change', onCalm)
      canvas.removeEventListener('webglcontextlost', onLost); canvas.removeEventListener('pointerdown', onDown)
      for (const q of pools.values()) { scene.remove(q.mesh); q.mesh.dispose(); q.geometry.dispose() }
      pools.clear(); quad.dispose(); threadGeometry.dispose(); shadowMaterial.dispose(); threadMaterial.dispose(); haloMaterial.dispose()
      materials.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove()
    },
    /** For tests: runs the motion on by so many seconds without drawing in between; tells whether it still moves. */
    advance(seconds) {
      let moving = true; worst = 0
      for (let t = 0; t < seconds; t += 1 / 60) { moving = tick(1 / 60); worst = max(worst, cutting()) }
      draw(); return { moving, worst }
    },
    /** For tests and the lab: sizes on screen, in css pixels from the top left. */
    probe() {
      const list = [...spot].map(([o, s]) => ({ id: o.id, letter: o.letter, index: o.index, boxes: s.map(([x, y, r]) => ({ x, y: -y, r })) }))
      return { unit: S, pieces: list, chain: chain.length, cut: cutting(), running: !!frame, ratio, info: { ...renderer.info.memory, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles } }
    },
  }
  watch.observe(el); sight.observe(el); measure()
  return api
}
