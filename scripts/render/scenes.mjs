// Lays out every still with the same models as the live strand and writes them for Blender.
// node scripts/render/scenes.mjs   ->  .render/scenes.json and .render/geo/*.bin
import { mkdirSync, writeFileSync } from 'node:fs'
import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { model } from '../../src/strand/models.js'
import { PIECES } from '../../src/strand/pieces.js'
import { Curve, loop, reach } from '../../src/strand/curve.js'

const out = new URL('../../.render/', import.meta.url)
mkdirSync(new URL('geo/', out), { recursive: true })
const { PI, sin, cos, atan2, hypot, max } = Math
const seen = new Set()

function scene() {
  const items = []
  const add = (id, { colour = '', letter = '', x = 0, y = 0, z = 0, a = 0, roll = 0, yaw = 0, s = 1, metal = 'gold' } = {}) => {
    const m = model(id, colour, letter)
    const mat = new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(roll, yaw, a, 'ZYX')), new Vector3(s, s, s))
    m.parts.forEach((p, i) => {
      const name = [id, p.material.startsWith('glass') || id === 'letter' && i === 2 ? colour + letter : '', i].join('_').replace(/\W/g, '-')
      if (!seen.has(name)) {
        seen.add(name); const g = p.geometry
        writeFileSync(new URL(`geo/${name}.pos`, out), Buffer.from(new Float32Array(g.attributes.position.array).buffer))
        writeFileSync(new URL(`geo/${name}.nor`, out), Buffer.from(new Float32Array(g.attributes.normal.array).buffer))
        writeFileSync(new URL(`geo/${name}.idx`, out), Buffer.from(new Uint32Array(g.index.array).buffer))
      }
      items.push({ geo: name, mat: p.material === 'metal' ? `metal:${metal}` : p.material, m: mat.toArray() })
    })
    return m
  }
  const threads = []
  /** Threads a row along a curve, each piece touching the next. Letters stay `tilt` upright. */
  const thread = (curve, row, { start = null, tilt = 1, z = 0, metal, upright = false, cord = true } = {}) => {
    const w = (o) => (upright ? model(o.id, o.colour, o.letter).hh : model(o.id, o.colour, o.letter).hw) * 2
    const total = row.reduce((n, o) => n + w(o), 0)
    let prev = null; const at = []
    row.forEach((o, i) => {
      const m = model(o.id, o.colour, o.letter); let s = prev ? prev.s + (w(prev.o) + w(o)) / 2 : (start ?? -total / 2) + w(o) / 2
      const p = o.id === 'letter' ? 2.7 : 2; let q, ang
      const set = () => { q = curve.at(s); ang = o.id === 'letter' ? (upright ? 0 : q.a * tilt) : upright && o.id !== 'jump' ? q.a : q.a }
      set()
      if (prev) for (let k = 0; k < 8; k++) {
        const dx = q.x - prev.x, dy = q.y - prev.y, dir = atan2(dy, dx)
        s += reach(prev.m.hw, prev.m.hh, prev.p, prev.a, dir) + reach(m.hw, m.hh, p, ang, dir) - hypot(dx, dy); set()
      }
      const jig = o.id === 'pearl' || o.id === 'small-pearl' ? ((i * 0.618) % 1) * 6.28 : 0
      const roll = o.id === 'link' ? (i % 2 ? PI / 2 - 0.35 : 0.35) : jig
      add(o.id, { ...o, x: q.x, y: q.y, z, a: ang, roll, metal })
      prev = { o, s, x: q.x, y: q.y, a: ang, m, p }; at.push({ ...prev, t: q.a })
    })
    if (cord) for (let i = 1; i < at.length; i++) if (!(row[i].id === 'link' && row[i - 1].id === 'link')) threads.push([[at[i - 1].x, at[i - 1].y, z], [at[i].x, at[i].y, z]])
    return at
  }
  const cord = (pts) => threads.push(pts)
  return { items, threads, add, thread, cord }
}
const P = (s) => s.split(' ').filter(Boolean).map((t) => { const [id, colour, letter] = t.split(':'); return { id, colour, letter } })
const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat()
const word = (w, c = 'white') => [...w].map((l) => ({ id: 'letter', colour: c, letter: l }))
const links = (n) => rep(n, () => ({ id: 'link', colour: '' }))
const W = { id: 'pearl', colour: 'white' }, B = { id: 'pearl', colour: 'blush' }, SP = { id: 'spacer', colour: 'gold' }, sm = { id: 'small-pearl', colour: 'white' }, sb = { id: 'small-pearl', colour: 'blush' }
const G = (c) => ({ id: 'glass', colour: c })
const size = (row) => row.reduce((n, o) => n + model(o.id, o.colour, o.letter).hw * 2, 0)
const path = (f, n = 240) => new Curve(Array.from({ length: n + 1 }, (_, i) => f(i / n)), { zero: 0 })

const scenes = {}
/** view: tilt = camera lifted from straight above/in front (degrees), turn = around, spin = rolled in the picture, wall = distance of the paper behind */
const save = (name, s, view) => { scenes[name] = { items: s.items, threads: s.threads, view: { w: 1200, h: 1500, fill: 0.9, tilt: 0, turn: 0, spin: 0, wall: 0.9, lens: 85, ...view } } }

/* clasp ring, closing a loop between two ends of a chain */
function close(s, at, { k = 0.62, z = 0 } = {}) {
  const f = at[0], l = at[at.length - 1]; const dx = f.x - l.x, dy = f.y - l.y, d = hypot(dx, dy), ux = dx / d, uy = dy / d
  const st = (d - (2.2 * k + 0.3)) / 2; const cx = l.x + ux * (st + 0.12), cy = l.y + uy * (st + 0.12), a = atan2(uy, ux)
  s.add('clasp', { x: cx, y: cy, z, a: a - PI / 2, s: k }); s.add('jump', { x: cx + ux * 2.2 * k, y: cy + uy * 2.2 * k, z, roll: 0.9, a, s: 0.9 })
}
/** A closed loop with its pieces centred at the bottom. */
function ringOf(row, { aspect = 0.85, p = 2.15, narrow = 0, tilt = 0.9, clasp = true, extra = 0, z = 0 } = {}) {
  const s = scene(); const len = size(row) + (clasp ? 1.72 : 0) + extra
  const c = loop(len * 1.012, aspect, { p, narrow }); const at = s.thread(c, row, { tilt, z })
  if (clasp) close(s, at, { z })
  return Object.assign(s, { at, curve: c })
}
/** Charm hanging from a point, in direction `a` (0 = down). */
const hang = (s, id, colour, x, y, z = 0, a = 0, o = {}) => { s.add('bail', { x, y, z, a }); s.add(id, { colour, x: x + sin(a) * 0.29, y: y - cos(a) * 0.29, z: z + 0.02, a, ...o }) }

/* ---------- products ---------- */
function claspChain(s, n = 1, x = 0, y = 0, a = 0) { // clasp above, its rings, returns the point where a charm hangs
  s.add('clasp', { x, y: y + 0.0, a }); let yy = y - 0.08
  for (let i = 0; i < n; i++) { s.add('jump', { x, y: yy - 0.17, z: 0, yaw: i % 2 ? 0.2 : PI / 2 - 0.3, s: 1.05 }); yy -= 0.29 }
  return yy + 0.1
}
{ // 1
  let s = scene(); let y = claspChain(s, 2); s.add('cherry', { colour: 'cherry', y, yaw: 0.05 }); save('cherry-bag-charm-1', s, { turn: 0, spin: 0 })
  s = scene(); y = claspChain(s, 2); s.add('cherry', { colour: 'cherry', y, yaw: -0.2 }); save('cherry-bag-charm-2', s, { turn: 32, tilt: 14, spin: -24, wall: 1.1 })
}
{ // 2: a bow, pearls falling from the knot
  const bow = (sway) => {
    const s = scene(); const y = claspChain(s, 1); s.add('bow', { colour: 'gold', y })
    const y0 = y - 1.02
    const fall = (x0, a, row, z) => s.thread(path((t) => [x0 + sin(a + sway * t) * t * 6, y0 - cos(a * (1 - t * 0.6)) * t * 6]), row, { start: 0, z })
    fall(-0.03, -0.1, [...links(3), ...P('small-pearl:white spacer:gold pearl:white')], 0.34)
    fall(0.03, 0.09, [...links(5), ...P('small-pearl:white small-pearl:blush spacer:gold pearl:white')], 0.36)
    return s
  }
  save('bow-bag-charm-1', bow(0), {}); save('bow-bag-charm-2', bow(0.08), { turn: -30, tilt: 8, spin: 14, wall: 1.1 })
}
{ // 3: the name on a short strand
  const row = [...P('jump pearl:white spacer:gold'), ...word('MIA'), ...P('spacer:gold glass:cherry jump')]
  let s = scene(); s.add('clasp', { y: 0.12 }); let at = s.thread(path((t) => [0, -t * 12]), row, { start: 0, upright: true })
  let e = at.at(-1); s.add('heart', { colour: 'cherry', x: e.x, y: e.y - 0.17 }); save('name-bag-charm-1', s, {})
  s = scene(); const c = path((t) => { const a = 0.55 - 1.5 * t; return [-3 + 9 * t * cos(0.25), 1.8 * sin(t * PI * 0.9) - 2.2 * t * t] })
  at = s.thread(c, row, { start: 0, tilt: 0.95 }); const f = at[0]; s.add('clasp', { x: f.x, y: f.y, a: f.t + PI / 2 })
  e = at.at(-1); s.add('heart', { colour: 'cherry', x: e.x, y: e.y - 0.17, a: 0.1 }); save('name-bag-charm-2', s, { tilt: 24, turn: -10, spin: 38, wall: 0.55 })
}
{ // 4: a full strand of pearls
  const half = rep(19, () => [W]); const row = [...half, SP, { id: 'bail', colour: '' }, SP, ...half]
  const s = ringOf(row, { aspect: 0.8, narrow: 0.16 }); const b = s.at[20]; s.add('cherry', { colour: 'cherry', x: b.x, y: b.y - 0.29, z: 0.42, s: 1.25 }); save('pearl-cherry-necklace-1', s, { wall: 0.5, tilt: 10 })
  const t = ringOf(row, { aspect: 0.86, narrow: 0.1 }); const q = t.at[20]; t.add('cherry', { colour: 'cherry', x: q.x, y: q.y - 0.29, z: 0.42, s: 1.25, a: 0.06 }); save('pearl-cherry-necklace-2', t, { wall: 0.5, tilt: 42, turn: 0, spin: 24, dof: 1 })
}
{ // 5: a heart on a chain
  const row = [...links(58), { id: 'bail', colour: '' }, ...links(58)]
  const s = ringOf(row, { aspect: 0.62, narrow: 0.3, p: 2 }); const b = s.at[58]; s.add('heart', { colour: 'cherry', x: b.x, y: b.y - 0.29, z: 0.2, s: 1.75 }); save('heart-necklace-1', s, { wall: 0.42, tilt: 6 })
  const t = ringOf(row, { aspect: 0.72, narrow: 0.42, p: 2 }); const q = t.at[58]; t.add('heart', { colour: 'cherry', x: q.x, y: q.y - 0.29, z: 0.2, s: 1.75, a: 0.1 }); save('heart-necklace-2', t, { wall: 0.42, tilt: 36, spin: -28, dof: 1 })
}
{ // 6: a name around the wrist
  const row = [...rep(8, () => [W]), G('cherry'), SP, ...word('LAYLA'), SP, G('cherry'), ...rep(8, () => [W])]
  save('name-bracelet-1', ringOf(row, { aspect: 0.88, extra: 0 }), { wall: 0.5, tilt: 16 })
  const s = scene(); const len = size(row)
  const c = path((t) => { const u = t - 0.5; return [u * len * 0.8, 1.9 * sin(u * 2 * PI * 0.86)] })
  const mid = c.length / 2; const at = s.thread(c, row, { start: mid - len / 2, tilt: 0.95 })
  const f = at[0], l = at.at(-1); s.add('clasp', { x: f.x - cos(f.t) * 0.62, y: f.y - sin(f.t) * 0.62, a: f.t + PI / 2, s: 0.62 }); s.add('jump', { x: l.x + cos(l.t) * 0.64, y: l.y + sin(l.t) * 0.64, roll: 0.3 })
  save('name-bracelet-2', s, { wall: 0.5, tilt: 34, spin: 50 })
}
{ // 7: glass and spacers
  const cs = ['clear', 'cherry', 'blush', 'clear', 'blush', 'cherry']; const row = rep(18, (i) => [SP, G(cs[i % 6])]).concat(SP)
  save('glass-bead-bracelet-1', ringOf(row, { aspect: 0.88 }), { wall: 0.46, tilt: 16 })
  save('glass-bead-bracelet-2', ringOf(row, { aspect: 1.0 }), { wall: 0.46, tilt: 50, spin: -32, dof: 1 })
}
{ // 8 and 9: pairs of earrings
  const pair = (put, view, d, name, turn = 0) => { const s = scene(); put(s, -d, turn, -1); put(s, d, -turn, 1); save(name, s, view) }
  const ch = (s, x, yaw, side) => { s.add('hook', { x, y: 0, yaw: 0.75 * side + yaw }); s.add('cherry', { colour: 'cherry', x, y: 0.04, yaw: (side < 0 ? 0.1 : PI - 0.1) + yaw }) }
  pair(ch, { wall: 0.98 }, 1.55, 'cherry-earrings-1'); pair(ch, { wall: 0.98, turn: 34, tilt: 10, spin: 8 }, 1.45, 'cherry-earrings-2', 0.25)
  const bo = (s, x, yaw, side) => { s.add('hook', { x, y: 0, yaw: 0.75 * side + yaw }); s.add('bow', { colour: 'gold', x, y: 0.04, yaw: yaw }); const y0 = -0.98; s.thread(path((t) => [x, y0 - t * 6]), [...links(4), SP, W], { start: 0, z: 0.36 * cos(yaw), cord: false }) }
  pair(bo, { wall: 0.72, fill: 0.87 }, 1.4, 'pearl-bow-earrings-1'); pair(bo, { wall: 0.72, fill: 0.87, turn: -32, tilt: 10, spin: -8 }, 1.45, 'pearl-bow-earrings-2', -0.2)
}
{ // 10: wrist loop with a cord end
  const strap = (aspect, narrow, turn) => {
    const half = rep(3, () => [W, W, sb, G('cherry'), sb]); const row = [SP, ...half, W, SP, G('blush'), SP, W, ...half.slice().reverse(), SP]
    const s = scene(); const c = loop((size(row) + 1.0) * 1.01, aspect, { p: 2.05, narrow }); const at = s.thread(c, row, {})
    const f = at[0], l = at.at(-1), mx = (f.x + l.x) / 2, y = max(f.y, l.y) + 0.5
    s.add('crimp', { x: mx, y }); s.cord([[f.x, f.y, 0], [mx - 0.05, y - 0.15, 0]]); s.cord([[l.x, l.y, 0], [mx + 0.05, y - 0.15, 0]])
    s.cord(Array.from({ length: 41 }, (_, i) => { const t = i / 40 * 2 * PI; return [mx + 0.42 * sin(t) * (1 - cos(t)) * 0.75, y + 0.2 + (1 - cos(t)) * 1.0, 0.04 * sin(t)] }))
    return s
  }
  save('pearl-phone-strap-1', strap(0.6, 0.62), { wall: 0.5, tilt: 8 }); save('pearl-phone-strap-2', strap(0.72, 0.5), { wall: 0.5, tilt: 34, spin: 30, dof: 1 })
}

/* ---------- loose pieces ---------- */
for (const p of PIECES) for (const c of p.colours) {
  const s = scene(); const v = { w: 320, h: 320, fill: 0.86, wall: 0.6, kind: 'piece' }
  if (p.kind === 'charm') { s.add(p.id, { colour: c.id, yaw: 0.12 }); v.wall = 0.95 } else if (p.kind === 'letter') { s.add('letter', { colour: c.id, letter: 'C' }); s.items.pop() } // blank: the page writes the letter
  else s.add(p.id, { colour: c.id, yaw: p.id === 'spacer' ? 0.75 : 0.5, a: 0.15 })
  if (p.id === 'small-pearl') v.fill = 0.56; if (p.id === 'spacer') v.fill = 0.6
  scenes[`piece/${p.id}-${c.id}`] = { items: s.items, threads: [], view: { tilt: 8, turn: 0, spin: 0, lens: 85, ...v } }
}
writeFileSync(new URL('scenes.json', out), JSON.stringify(scenes))
console.log(Object.keys(scenes).length, 'scenes,', seen.size, 'shapes')
