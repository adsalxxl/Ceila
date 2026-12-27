// The necklace: path-traced pictures of beads and charms, drawn along a designed curve on a 2D canvas.
// Every place on the thread follows from the lengths of the pieces before it, so there is never a gap or an overlap;
// only the curve itself moves (a new shape, a pull of the finger), and the pieces are laid along it again.
import { loop, fitted, reader, N, MID, STEP } from './shapes.js'
import { row, string, hangs, lengthOf, nameLength, metaOf, srcOf, shadowOf, turnOf, heldBy, CHAIN, UNIT } from './strand.js'

const TICK = 1 / 240 // one step of the motion, whatever the screen's rate
const GLIDE = 0.075 // seconds: how a curve and the room of a piece follow their goal (two passes, so they start softly too)
const MARGIN = 2.6 // units of canvas around the strand

export const pictures = new Map()
/** Loads a picture once; resolves also when it is missing, the strand then goes on without it. */
export function picture(src) {
  let p = pictures.get(src)
  if (!p) {
    const img = new Image()
    p = { img, ok: false, sizes: new Map() }
    img.decoding = 'async'
    img.src = src
    p.ready = img.decode().then(() => { p.ok = true }, () => {})
    pictures.set(src, p)
  }
  return p
}
/** The picture brought near the size it is drawn at, so that drawing is cheap and fine lines do not shimmer. */
export function sized(p, scale) {
  let step = 1
  while (step > scale * 1.9) step /= 2
  if (step === 1) return p.img
  let c = p.sizes.get(step)
  if (!c) {
    let from = p.img, w = from.naturalWidth, h = from.naturalHeight
    for (let s = 1; s > step; s /= 2) {
      c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(w / 2)); c.height = Math.max(1, Math.round(h / 2))
      const g = c.getContext('2d')
      g.imageSmoothingQuality = 'high'
      g.drawImage(from, 0, 0, c.width, c.height)
      from = c; w = c.width; h = c.height
    }
    p.sizes.set(step, c)
  }
  return c
}

/**
 * shape 'hero': `el` is a line as wide as the loop, lying where the name hangs; its CSS value --shape names the curve.
 * Other shapes fit the box of `el`.
 * onFrame(dt) runs before each drawing and says whether it wants another one: what flies along stays in step.
 */
export function mountNecklace(el, { design, shape = 'hero', onPick, onRest, onFrame, reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches, paused = false }) {
  const hero = shape === 'hero', endless = hero || (shape === 'arc' && 'plain')
  const frame = hero ? el.closest('[data-hero]') : el
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  canvas.className = 'necklace'
  canvas.style.cssText = 'position:absolute;touch-action:pan-y'
  const ctx = canvas.getContext('2d')
  if (!paused) el.append(canvas)

  let stage = null // { w, h, top, left, dpr, pad, below }
  let list = [] // the row, each piece with its own g (how much of it is there), swing and picture
  let goal = null, mid = null, cur = null // curves: where it goes, halfway, what is drawn
  const off = { x: new Float64Array(N), y: new Float64Array(N), vx: new Float64Array(N), vy: new Float64Array(N) }
  let pull = null // { s, x, y, w }: a finger or pointer on the strand
  let read = null
  let asleep = true, visible = true, dirty = true, raf = 0, before = 0, rest = 0
  let now = design

  // Pieces
  const fresh = (p, g) => ({ ...p, g, half: g, to: 1, out: 0, a: 0, va: 0, hang: null, px: 0, py: 0, r: 0 })
  const same = (a, b) => a.key === b.key && a.logo === b.logo && a.charm === b.charm && a.fill === b.fill
  function setRow(next) {
    // What stays keeps its place; what is new grows in on the thread, what is gone closes up behind it.
    const old = list.filter((p) => !p.gone || p.g > 0.02)
    if (!old.length) { list = next.map((p) => fresh(p, p.fill ? 0 : 1)); fills(); return }
    const charmsOld = old.filter((p) => p.charm && !p.gone), charmsNew = next.filter((p) => p.charm)
    const a = old.filter((p) => !p.charm || p.gone), b = next.filter((p) => !p.charm)
    let h = 0, t = 0
    while (h < a.length && h < b.length && same(a[h], b[h])) h++
    while (t < a.length - h && t < b.length - h && same(a[a.length - 1 - t], b[b.length - 1 - t])) t++
    const kept = new Map()
    for (let i = 0; i < h; i++) kept.set(b[i], a[i])
    for (let i = 0; i < t; i++) kept.set(b[b.length - 1 - i], a[a.length - 1 - i])
    // In between: keep the longest common run, letter by letter.
    const A = a.slice(h, a.length - t), B = b.slice(h, b.length - t)
    const L = Array.from({ length: A.length + 1 }, () => new Uint8Array(B.length + 1))
    for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) L[i][j] = same(A[i], B[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
    const inner = []
    let i = 0, j = 0
    while (i < A.length || j < B.length) {
      if (i < A.length && j < B.length && same(A[i], B[j]) && L[i][j] === L[i + 1][j + 1] + 1) { kept.set(B[j], A[i]); inner.push(B[j]); i++; j++ }
      else if (i < A.length && (j >= B.length || L[i + 1][j] >= L[i][j + 1])) { inner.push({ was: A[i] }); i++ }
      else { inner.push(B[j]); j++ }
    }
    const out = [...b.slice(0, h), ...inner, ...b.slice(b.length - t)].map((p) => {
      if (p.was) return Object.assign(p.was, { gone: true, to: 0 })
      const k = kept.get(p)
      return k ? Object.assign(k, p, { pic: k.pic, gone: false, to: k.out ? k.to : 1 }) : fresh(p, 0)
    })
    // Charms by their order: the n-th stays the n-th, a different one is swapped on the same ring.
    charmsNew.forEach((p, n) => {
      const c = charmsOld[n]
      let piece
      if (c) {
        const change = c.key !== p.key && c.next !== p.key
        piece = Object.assign(c, { ...p, key: c.key, pic: c.pic })
        if (change || c.next) { piece.next = p.key; piece.to = 0 }
        if (c.key === p.key) { piece.next = null; piece.to = 1 }
      } else piece = fresh(p, 0)
      const after = next.slice(0, next.indexOf(p)).findLast((q) => !q.charm)
      const at = after ? out.findIndex((q) => q === (kept.get(after) || after) || (q.i === after.i && q.key === after.key && !q.gone && q.i >= 0)) : -1
      out.splice(at + 1, 0, piece)
    })
    charmsOld.slice(charmsNew.length).forEach((c) => { c.gone = true; c.to = 0; out.push(c) })
    list = out
    fills()
  }
  /** A pearl stands in for each of our letters that has left, as long as no other name lies there. */
  function fills() {
    const hers = list.some((p) => p.letter && !p.logo && !p.gone)
    let away = false
    for (const p of list) { if (p.logo) away = p.out > 0.06; else if (p.fill && !p.gone) p.to = away && !hers ? 1 : 0 }
  }

  const load = (keys) => Promise.all(keys.flatMap((k) => [picture(srcOf(k)).ready, picture(shadowOf(k)).ready]))
  const need = (rows) => [...new Set([...rows.map((p) => p.pic), ...Object.values(held())])]

  // The place: read only when its size changes.
  function measure() {
    const box = el.getBoundingClientRect(), around = frame.getBoundingClientRect()
    if (!box.width) return false
    const kind = hero ? getComputedStyle(el).getPropertyValue('--shape').trim() || 'wide' : shape
    stage = { w: box.width, h: box.height, kind, top: around.top - box.top, dpr: Math.min(3, devicePixelRatio || 1), room: around.bottom - box.top, left: around.left - box.left, right: around.right - box.left }
    return true
  }
  function shapeNow(first) {
    const name = nameLength(list.filter((p) => !p.gone && !p.out))
    const len = list.reduce((n, p, i) => n + (p.gone || p.fill ? 0 : lengthOf(p, list[i - 1])), 0)
    goal = hero ? loop(stage.kind, stage.w, name) : fitted(shape, stage.w, stage.h, len, name, hangs(list))
    if (hero) for (let i = 0; i < N; i++) goal.x[i] += stage.w / 2
    if (first || !cur) { mid = copy(goal); cur = copy(goal) }
  }
  const copy = (c) => ({ x: c.x.slice(), y: c.y.slice(), unit: c.unit })
  let picked = -1
  const held = () => (hero || endless ? {} : heldBy(shape, now.metal))
  function fit() {
    // The canvas covers the strand and what hangs from it, not the whole window.
    const u = goal.unit, pad = u * MARGIN
    const l = hero ? Math.max(stage.left, -pad) : 0, r = hero ? Math.min(stage.right, stage.w + pad) : stage.w
    const t = hero ? stage.top : 0, b = hero ? Math.min(stage.room, u * 8.5) : stage.h
    const d = stage.dpr
    const W = Math.round((r - l) * d), H = Math.round((b - t) * d)
    stage.x = l; stage.y = t
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H }
    canvas.style.left = `${l}px`; canvas.style.top = `${t}px`; canvas.style.width = `${W / d}px`; canvas.style.height = `${H / d}px`
  }

  // Motion
  function step(dt) {
    const k = 1 - Math.exp(-dt / GLIDE)
    let busy = 0
    for (let i = 0; i < N; i++) {
      mid.x[i] += (goal.x[i] - mid.x[i]) * k; mid.y[i] += (goal.y[i] - mid.y[i]) * k
      const dx = (mid.x[i] - cur.x[i]) * k, dy = (mid.y[i] - cur.y[i]) * k
      cur.x[i] += dx; cur.y[i] += dy
    }
    busy = Math.max(busy, Math.abs(goal.x[0] - cur.x[0]), Math.abs(goal.y[0] - cur.y[0]), Math.abs(goal.x[MID + 20] - cur.x[MID + 20]), Math.abs(goal.y[MID + 20] - cur.y[MID + 20]))
    mid.unit += (goal.unit - mid.unit) * k; cur.unit += (mid.unit - cur.unit) * k
    busy = Math.max(busy, Math.abs(goal.unit - cur.unit) * 8)

    // The strand gives way and comes back: a damped spring in every point of the curve.
    if (pull || off.live) {
      let most = 0
      for (let i = 0; i < N; i++) {
        let tx = 0, ty = 0
        if (pull) { const d = ((i - MID) * STEP - pull.s) / pull.w, w = Math.exp(-d * d); tx = pull.x * w; ty = pull.y * w }
        off.vx[i] += ((tx - off.x[i]) * 260 - off.vx[i] * 24) * dt; off.vy[i] += ((ty - off.y[i]) * 260 - off.vy[i] * 24) * dt
        off.x[i] += off.vx[i] * dt; off.y[i] += off.vy[i] * dt
        most = Math.max(most, Math.abs(tx - off.x[i]) + Math.abs(ty - off.y[i]) + (Math.abs(off.vx[i]) + Math.abs(off.vy[i])) * 0.06)
      }
      off.live = pull || most > 0.04
      if (!off.live) for (const a of [off.x, off.y, off.vx, off.vy]) a.fill(0)
      busy = Math.max(busy, most)
    }
    for (const p of list) {
      if (p.g !== p.to || p.half !== p.to) {
        const f = 1 - Math.exp(-dt / (p.to ? 0.07 : 0.05))
        p.half += (p.to - p.half) * f; p.g += (p.half - p.g) * f
        if (Math.abs(p.to - p.g) < 0.002 && Math.abs(p.to - p.half) < 0.002) { p.g = p.half = p.to; if (p.next && !p.to) { p.key = p.pic = p.next; p.next = null; p.to = 1; p.va = 5 } }
        busy = Math.max(busy, 1)
      }
      if (p.charm) {
        p.va += (-70 * p.a - 6.5 * p.va) * dt; p.a += p.va * dt
        if (Math.abs(p.a) + Math.abs(p.va) * 0.1 > 0.003) busy = Math.max(busy, 1); else p.a = p.va = 0
      }
    }
    return busy
  }

  // Lays the row along the curve as it is now.
  const bent = { x: new Float64Array(N), y: new Float64Array(N), unit: 1 }
  function place(dt) {
    if (list.some((p) => p.gone && p.g === 0)) list = list.filter((p) => !p.gone || p.g > 0)
    string(list, (p) => p.g)
    for (let i = 0; i < N; i++) { bent.x[i] = cur.x[i] + off.x[i]; bent.y[i] = cur.y[i] + off.y[i] }
    bent.unit = cur.unit
    read = reader(bent)
    for (const p of list) {
      const [x, y] = read.point(p.s)
      if (p.charm) {
        const h = hang(p)
        p.hang = p.hang === null || !dt ? h : p.hang + (h - p.hang) * (1 - Math.exp(-dt / 0.09))
        const ny = y + p.hang * cur.unit
        if (dt && !reducedMotion) p.va -= Math.max(-3, Math.min(3, (((x - p.px) / cur.unit) * 0.55)))
        p.px = x; p.py = ny; p.r = p.a
      } else { p.px = x; p.py = y; p.r = turnOf(p, read.angle(p.s, Math.max(0.35, lengthOf(p) / 2))) }
    }
  }
  /** A charm's ring hooks in at the lower rim of the bead it hangs from, or on the bare thread between two beads. */
  function hang(c) {
    if (!c.under) return 0.06
    let best = 0
    for (const p of list) {
      if (p.charm || !p.g) continue
      const len = lengthOf(p) * p.g
      const d = Math.abs(p.s) / (len / 2 || 1)
      if (d < 1) best = Math.max(best, (metaOf(p.key).h / UNIT / 2) * 0.9 * Math.min(1, (1 - d) * 3) * p.g)
    }
    return Math.max(0.1, best)
  }

  // Drawing: every shadow first, then thread, charms behind, beads, charms on the thread.
  function put(p, shadow, u, d) {
    const m = metaOf(p.pic), pic = picture(shadow ? shadowOf(p.pic) : srcOf(p.pic))
    if (!pic.ok || p.g < 0.02 || p.out > 0) return
    const y = p.py, edge = stage.y - u * 3
    if (y < edge) return
    const k = (u / UNIT) * d * p.g
    const X = (p.px - stage.x) * d, Y = (p.py - stage.y) * d
    const img = sized(pic, k)
    if (shadow) {
      const turn = p.key.startsWith('spacer') || p.charm ? p.r : 0
      const c = Math.cos(turn) * k, s = Math.sin(turn) * k, box = m.shadow
      // The picture turns about its own middle; the way it falls stays the same.
      const cx = box.dx + box.w / 2, cy = box.dy + box.h / 2
      let ox = cx * k, oy = cy * k
      if (p.charm) { ox = cx * c - cy * s; oy = cx * s + cy * c }
      ctx.setTransform(c, s, -s, c, X + ox, Y + oy)
      ctx.drawImage(img, -box.w / 2, -box.h / 2, box.w, box.h)
    } else {
      const c = Math.cos(p.r) * k, s = Math.sin(p.r) * k
      ctx.setTransform(c, s, -s, c, X, Y)
      ctx.drawImage(img, -m.cx, -m.cy, m.w, m.h)
    }
  }
  /** Clip, cord or chain: one picture at (x, y), turned by `r`. */
  function fitting(key, shadow, x, y, r, u, d) {
    const m = metaOf(key), pic = picture(shadow ? shadowOf(key) : srcOf(key))
    if (!pic.ok) return
    const k = (u / UNIT) * d, c = Math.cos(r) * k, s = Math.sin(r) * k, X = (x - stage.x) * d, Y = (y - stage.y) * d
    if (shadow) { const b = m.shadow; ctx.setTransform(c, s, -s, c, X + (b.dx + b.w / 2) * k, Y + (b.dy + b.h / 2) * k); ctx.drawImage(sized(pic, k), -b.w / 2, -b.h / 2, b.w, b.h) } else { ctx.setTransform(c, s, -s, c, X, Y); ctx.drawImage(sized(pic, k), -m.cx, -m.cy, m.w, m.h) }
  }
  function fittings(shadow, u, d, beads) {
    const { top, chain } = held()
    if (top && goal.half) { const a = read.point(goal.half), b = read.point(-goal.half); fitting(top, shadow, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0, u, d) }
    if (chain && beads.length) {
      for (const [p, dir] of [[beads[0], -1], [beads[beads.length - 1], 1]]) {
        for (let n = 0, s = p.s + dir * ((lengthOf(p) * p.g) / 2 + CHAIN / 2); n < 90; n++, s += dir * CHAIN) {
          const [x, y] = read.point(s)
          if (y < stage.y - u) break
          fitting(chain, shadow, x, y, read.angle(s, CHAIN / 2), u, d)
        }
      }
    }
  }
  function draw(moving = false) {
    const d = stage.dpr, u = cur.unit
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = moving ? 'low' : 'high'
    const beads = list.filter((p) => !p.charm)
    fittings(true, u, d, beads)
    for (const p of list) put(p, true, u, d)
    if (beads.length) {
      ctx.setTransform(d, 0, 0, d, -stage.x * d, -stage.y * d)
      ctx.beginPath()
      const a = beads[0].s, b = beads[beads.length - 1].s
      for (let s = a; s <= b; s += 0.5) { const [x, y] = read.point(s); if (s === a) ctx.moveTo(x, y); else ctx.lineTo(x, y) }
      ctx.lineWidth = u * 0.06; ctx.strokeStyle = '#d8b98a'; ctx.stroke()
    }
    fittings(false, u, d, beads)
    for (const p of list) if (p.charm && p.under) put(p, false, u, d)
    for (const p of beads) put(p, false, u, d)
    for (const p of list) if (p.charm && !p.under) put(p, false, u, d)
    const p = picked >= 0 && list.find((q) => q.i === picked && !q.gone)
    if (p) {
      const m = metaOf(p.pic), k = u / UNIT, x = p.px + (p.charm ? m.w / 2 - m.cx : 0) * k, y = p.py + (p.charm ? m.h / 2 - m.cy : 0) * k
      ctx.setTransform(d, 0, 0, d, -stage.x * d, -stage.y * d)
      ctx.beginPath(); ctx.ellipse(x, y, Math.max(9, (m.w / 2) * k + 4), Math.max(9, (m.h / 2) * k + 4), p.r, 0, 7)
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgb(255 249 246 / 0.9)'; ctx.stroke(); ctx.lineWidth = 2.25; ctx.strokeStyle = '#c81d5c'; ctx.stroke()
    }
  }

  function tick(t) {
    raf = 0
    const dt = Math.min(0.064, Math.max(0, (t - before) / 1000))
    before = t
    const more = onFrame?.(dt)
    let busy = 0
    if (stage && cur) {
      rest += dt
      let n = 0
      while (rest >= TICK && n < 20) { busy = step(TICK); rest -= TICK; n++ }
      if (!n) busy = 1 // too early for a step: ask again
      if (n || dirty) {
        place(n * TICK)
        if (visible && !paused) { draw(busy > 0.05); dirty = false }
      }
    }
    if ((visible && busy > 0.05) || more || (dirty && visible && !paused)) raf = requestAnimationFrame(tick)
    else { asleep = true; if (stage && cur) onRest?.() }
  }
  function wake() {
    dirty = true
    if (raf || !stage) return
    if (asleep) { before = performance.now(); rest = 0; asleep = false }
    raf = requestAnimationFrame(tick)
  }
  const jump = () => { // everything at its goal at once
    for (const p of list) { if (p.next) { p.key = p.pic = p.next; p.next = null; p.to = 1 } p.g = p.half = p.to; p.hang = null; p.a = p.va = 0 }
    mid = copy(goal); cur = copy(goal)
  }

  function resize() {
    const had = stage
    if (!measure()) return
    shapeNow(!had || reducedMotion)
    fit()
    place(0)
    // At once, in the same frame: a canvas that was resized is empty.
    if (!paused && visible) draw()
    wake()
  }
  const watch = new ResizeObserver(resize)
  watch.observe(frame)
  if (frame !== el) watch.observe(el)
  const seen = new IntersectionObserver((seen) => { visible = seen.at(-1).isIntersecting; if (visible) wake() }, { rootMargin: '80px' })
  seen.observe(frame)

  // Pointer. The page scrolls on every upright swipe (touch-action), a clear sideways pull or a tap is for the strand.
  let hold = null
  const spot = (e) => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left + stage.x, e.clientY - b.top + stage.y] }
  const nearest = (x, y) => {
    let best = null
    for (const p of list) {
      if (p.out || p.g < 0.5) continue
      const m = metaOf(p.pic), u = cur.unit / UNIT
      let d
      if (p.charm) { const cx = p.px + (m.w / 2 - m.cx) * u, cy = p.py + (m.h / 2 - m.cy) * u; d = Math.max(Math.abs(x - cx) - (m.w / 2) * u, Math.abs(y - cy) - (m.h / 2) * u, 0) - (Math.abs(x - cx) < (m.w / 2) * u && Math.abs(y - cy) < (m.h / 2) * u ? 1 : 0) } else d = Math.max(0, Math.hypot(x - p.px, y - p.py) - (m.w / 2) * u)
      if (!best || d < best.d) best = { p, d }
    }
    return best
  }
  const down = (e) => {
    if (!stage || e.button) return
    const [x, y] = spot(e), n = nearest(x, y)
    if (!n || n.d > Math.max(10, cur.unit * 0.4)) return
    hold = { id: e.pointerId, x, y, p: n.p, t: e.timeStamp, on: false, mouse: e.pointerType === 'mouse' }
  }
  const move = (e) => {
    if (!stage || paused) return
    if (!hold) {
      if (e.pointerType !== 'mouse' || reducedMotion) return
      const [x, y] = spot(e), n = nearest(x, y)
      canvas.style.cursor = n && n.d < 4 ? (onPick && (n.p.charm || !hero) ? 'pointer' : 'grab') : ''
      if (n && !n.p.charm && n.d < cur.unit) {
        const dx = n.p.px - x, dy = n.p.py - y, l = Math.hypot(dx, dy) || 1, f = cur.unit * 0.22
        pull = { s: n.p.s, x: (dx / l) * f, y: (dy / l) * f, w: 2.4 }
        wake()
      } else if (pull) { pull = null; wake() }
      return
    }
    if (e.pointerId !== hold.id) return
    const [x, y] = spot(e), dx = x - hold.x, dy = y - hold.y
    if (!hold.on) {
      if (Math.hypot(dx, dy) < 7) return
      if (!hold.mouse && Math.abs(dx) < Math.abs(dy) * 1.3) { hold = null; return }
      hold.on = true
      canvas.setPointerCapture?.(hold.id)
      canvas.style.cursor = 'grabbing'
    }
    // Further and further away it gives less and less.
    const l = Math.hypot(dx, dy) || 1, far = cur.unit * 3.2, give = (far * l) / (far + l)
    if (hold.p.charm) hold.p.va += (-(dx / l) * give * 0.02 - hold.p.a) * 0.6
    pull = reducedMotion ? null : { s: hold.p.s, x: (dx / l) * give, y: (dy / l) * give, w: 4.2 }
    wake()
  }
  const up = (e) => {
    if (!hold || (e.pointerId !== undefined && e.pointerId !== hold.id)) return
    const h = hold
    hold = null
    canvas.style.cursor = ''
    if (pull) { pull = null; wake() }
    if (e.type === 'pointerup' && !h.on && e.timeStamp - h.t < 600) {
      if (h.p.charm && !reducedMotion) { h.p.va += 4; wake() }
      if (h.p.i >= 0) onPick?.(h.p.i)
    }
  }
  const leave = () => { if (!hold && pull) { pull = null; wake() } }
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', up)
  canvas.addEventListener('pointerleave', leave)

  setRow(row(now, endless))
  const ready = load(need(list))
  ready.then(wake)

  const api = {
    ready,
    canvas,
    /** Starts drawing: the server's picture stood in until now. */
    show() { if (paused) { paused = false; el.append(canvas) } if (!stage) resize(); if (stage) { place(0); draw() } wake() },
    setDesign(next, atOnce = false) {
      now = next
      const rows = row(next, endless)
      load(need(rows)).then(wake)
      setRow(rows)
      if (!stage) return
      shapeNow(false)
      if (atOnce || reducedMotion) { jump(); list = list.filter((p) => !p.gone); string(list); place(0) }
      wake()
    },
    /** Puts a ring round piece i of the design; -1 takes it off. */
    select(i) { if (picked !== i) { picked = i; wake() } },
    /** Letters as they lie now, in px from the corner of `el`: middle, turn, size of a unit. */
    letterBoxes: () => list.filter((p) => p.letter && !p.gone).map((p) => ({ i: p.i, letter: p.letter, logo: p.logo, x: p.px, y: p.py, angle: p.r, unit: cur?.unit || 0, there: p.g })),
    /** Charms as they will hang when all is still. */
    charmBoxes() {
      if (!goal) return []
      const c = reader(goal), k = goal.unit / UNIT
      const still = list.filter((p) => !p.gone).map((p) => ({ ...p }))
      string(still, (p) => (p.next ? 1 : p.to))
      return still.filter((p) => p.charm).map((p) => { const m = metaOf(p.next || p.key), [x, y] = c.point(p.s), h = p.under ? 0.6 * goal.unit : 0; return { i: p.i, id: p.id, under: p.under, x: x - m.cx * k, y: y + h - m.cy * k, w: m.w * k, h: m.h * k } })
    },
    /** Letter i has left by `amount` (0..1): it is no longer drawn here, and the strand closes up after it. */
    release(i, amount, atOnce = false) {
      const p = list.find((q) => q.i === i && q.letter && !q.gone)
      if (!p || (p.out === amount && !atOnce)) return
      const was = p.out > 0
      p.out = amount
      const to = amount > 0.06 ? 0 : 1
      if (p.to !== to || was !== amount > 0) { p.to = to; fills(); if (stage) { shapeNow(false); if (atOnce) jump() } }
      wake()
    },
    resize, wake,
    busy: () => !asleep && list.some((p) => p.g !== p.to),
    get asleep() { return asleep },
    sway(force = 3) { for (const p of list) if (p.charm) p.va += force; wake() },
    async still(type = 'image/webp', quality = 0.9) {
      await load(need(list))
      if (!stage) return null
      jump(); place(0); draw()
      return new Promise((r) => canvas.toBlob(r, type, quality))
    },
    /** For tests: the row with its places. */
    probe: () => ({ unit: cur?.unit, goal: goal?.unit, asleep, stage, row: list.filter((p) => !p.gone).map((p) => { const m = metaOf(p.pic); return { key: p.key, s: p.s, len: lengthOf(p) * p.g, x: p.px, y: p.py, r: p.r, g: p.g, out: p.out, charm: p.charm, w: m.w / UNIT, h: m.h / UNIT, cx: m.cx / UNIT, cy: m.cy / UNIT } }) }),
    destroy() { cancelAnimationFrame(raf); watch.disconnect(); seen.disconnect(); canvas.remove() },
  }
  return api
}
