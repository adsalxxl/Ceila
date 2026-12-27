// The charm strand of the home page. Frames hang from a string of pearls that runs from edge to edge; a swipe, a drag, the arrow
// keys or the two buttons pull the string along. Three pieces or more go round and round: the step between two frames is always
// wide enough that a frame changes sides beyond the edge of the window.
// Everything follows from `pos`, the place in the round that hangs in the middle; the pearls lie by arc length, so they never
// part or overlap. Only transforms and one canvas change while it moves.
import { picture, sized } from '../necklace/index.js'
import { metaOf, srcOf, shadowOf, lookOf, UNIT } from '../necklace/strand.js'
import { $, $$, say } from './shell.js'

const TICK = 1 / 240
const mix = (a, b, t) => a + (b - a) * t
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))

export function mountStrand(root) {
  const view = $('[data-view]', root), list = $('ul', view), items = $$('.pend', list), n = items.length
  const hangs = items.map((li) => $('.pend-hang', li)), texts = items.map((li) => $('.pend-text', li)), round = n > 2
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')
  canvas.className = 'strand-pearls'
  canvas.setAttribute('aria-hidden', 'true')
  view.prepend(canvas)
  for (const p of $$('[tabindex="-1"]', root)) p.draggable = false

  let W = 0, H = 0, dpr = 1, pw = 0, sag = 0, step = 0, unit = 1, beads = [], homes = [0]
  let pos = 0, vel = 0, goal = 0, here = 0, rest = 0, before = 0, raf = 0, visible = false
  const swing = items.map(() => ({ a: 0, v: 0, x: null, dx: 0 }))

  // The string: a soft swag, a little lower wherever something heavy hangs. Sampled by arc length from the middle outwards.
  const GRID = 5
  let line = { x: new Float32Array(0), y: new Float32Array(0), s: new Float32Array(0) }, mid = 0
  const swag = (x) => sag * (1 - Math.min(1.35, Math.abs(x) / (W / 2 || 1)) ** 1.9)
  const places = [] // { i, d } of every frame, d its distance from the middle in steps
  const near = (i) => { let d = i - pos; if (round) d -= Math.round(d / n) * n; return d }
  const size = (d) => (n === 2 ? 1 : mix(0.62, 1, Math.exp(-((d * 1.35) ** 2))))
  function bend() {
    const m = Math.ceil((W / 2 + 90) / GRID)
    if (line.x.length !== 2 * m + 1) { line = { x: new Float32Array(2 * m + 1), y: new Float32Array(2 * m + 1), s: new Float32Array(2 * m + 1) }; mid = m }
    const { x, y, s } = line
    for (let i = -m; i <= m; i++) {
      const at = i * GRID
      let low = 0
      for (const p of places) { const d = (at - p.d * step * 0.985) / (unit * 4.2); if (d > -4 && d < 4) low += p.k * Math.exp(-Math.abs(d) * 1.1) }
      x[i + m] = at; y[i + m] = swag(at) + low * unit * 0.62
    }
    s[m] = 0
    for (let i = m + 1; i <= 2 * m; i++) s[i] = s[i - 1] + Math.hypot(GRID, y[i] - y[i - 1])
    for (let i = m - 1; i >= 0; i--) s[i] = s[i + 1] - Math.hypot(GRID, y[i + 1] - y[i])
  }
  function at(d) {
    const { x, y, s } = line, last = s.length - 1
    if (d <= s[0]) return [x[0] + d - s[0], y[0], 0]
    if (d >= s[last]) return [x[last] + d - s[last], y[last], 0]
    let a = 0, b = last
    while (b - a > 1) { const c = (a + b) >> 1; if (s[c] > d) b = c; else a = c }
    const t = (d - s[a]) / (s[b] - s[a])
    return [mix(x[a], x[b], t), mix(y[a], y[b], t), Math.atan2(y[b] - y[a], GRID)]
  }

  /** What lies between two frames: the same from both sides, and exactly as long as the step. */
  function thread() {
    const len = (k) => metaOf(k).len, side = ['spacer-gold', 'glass-cherry', 'spacer-gold'], gap = 0.34
    const own = 2 * side.reduce((l, k) => l + len(k), 0) + 2 * gap, want = clamp(W / 62, 15.5, 22)
    const pearls = Math.max(3, Math.round((step / want - own) / len('pearl-white')))
    unit = step / (own + pearls * len('pearl-white'))
    const mid = pearls % 2 ? (pearls - 1) / 2 : -1
    const row = [...side, ...Array.from({ length: pearls }, (_, i) => (i === mid ? 'glass-blush' : 'pearl-white')), ...[...side].reverse()]
    let s = gap
    beads = row.map((key, i) => { const l = len(key), out = { key: lookOf(key, i), s: s + l / 2, turn: key.startsWith('spacer') }; s += l; return out })
  }

  function measure() {
    const css = getComputedStyle(root), width = view.clientWidth
    if (!width) return
    W = width
    pw = hangs[0].offsetWidth
    // Custom properties are not computed to px: a frame's own place says how deep the strand hangs.
    sag = parseFloat(getComputedStyle(items[0]).paddingBlockStart) - pw * 1.19 - 1.4 * parseFloat(css.fontSize)
    if (n === 2) { const a = items[0].getBoundingClientRect(), b = items[1].getBoundingClientRect(); step = (b.left + b.right - a.left - a.right) / 2; homes = [-0.5, 0.5] } else {
      const roomy = W < 600 ? pw * 0.735 : Math.max(pw * 0.94, W * 0.2)
      step = round ? Math.max(roomy, (W + pw * 0.62) / n) : roomy
    }
    thread()
    dpr = Math.min(3, devicePixelRatio || 1)
    H = Math.ceil(sag + unit * 4 + 24)
    const w = Math.round(W * dpr), h = Math.round((H + unit) * dpr)
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; canvas.style.width = `${w / dpr}px`; canvas.style.height = `${h / dpr}px` }
    // The two buttons stand beside the name of the piece.
    const go = $('.strand-go', root)
    if (go) root.style.setProperty('--go', `${Math.max(0, view.offsetHeight - parseFloat(getComputedStyle(items[0]).paddingBlockStart) - 60)}px`)
    for (const s of swing) s.x = null
    place(0)
  }

  const TOP = 16 // px of air above the string at its ends
  function place(dt) {
    places.length = 0
    for (let i = 0; i < n; i++) { const d = n === 2 ? homes[i] - pos : near(i); places.push({ i, d, k: size(d) }) }
    bend()
    let best = 0
    for (const { i, d, k } of places) {
      if (Math.abs(d) < Math.abs(places[best].d)) best = i
      const [x, y] = at(d * step), out = Math.abs(x) > W / 2 + pw * 0.5, el = hangs[i], s = swing[i]
      // Each frame is a pendulum that is carried along by its ring.
      if (dt && !calm) {
        const v = s.x === null || Math.abs(x - s.x) > W / 3 ? s.dx : (x - s.x) / dt
        s.v += clamp((v - s.dx) / (unit * 13), -2.2, 2.2); s.dx = v
      }
      s.x = x
      el.style.visibility = out ? 'hidden' : 'visible'
      if (!out) el.style.transform = `translate3d(${(x).toFixed(2)}px,${(y + TOP + unit * 0.1).toFixed(2)}px,0) rotate(${s.a.toFixed(4)}rad) scale(${k.toFixed(4)})`
      el.style.zIndex = Math.round(20 - Math.abs(d) * 4)
      if (n !== 2) { const o = clamp(1.25 - Math.abs(d) * 3.2); texts[i].style.opacity = o.toFixed(3); texts[i].style.transform = o > 0 && o < 1 ? `translateX(${(d * 70).toFixed(1)}px)` : '' }
    }
    if (n !== 2 && best !== here) { items[here].classList.remove('is-here'); here = best; items[here].classList.add('is-here') }
    draw()
  }
  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const reach = W / 2 + unit * 2, first = n === 2 ? homes[0] - pos : -pos, k0 = Math.floor(-line.s[line.s.length - 1] / step - first) - 1, k1 = -k0 + 2 - 2 * Math.round(first)
    const row = []
    for (let k = k0; k <= k1; k++) for (const b of beads) { const [x, y, a] = at((k + first) * step + b.s * unit); if (x > -reach && x < reach) row.push(b, x, y, a) }
    const put = (shadow) => {
      for (let j = 0; j < row.length; j += 4) {
        const b = row[j], m = metaOf(b.key), pic = picture(shadow ? shadowOf(b.key) : srcOf(b.key))
        if (!pic.ok) continue
        const f = (unit / UNIT) * dpr, X = (row[j + 1] + W / 2) * dpr, Y = (row[j + 2] + TOP) * dpr, r = b.turn ? row[j + 3] : 0, c = Math.cos(r) * f, s = Math.sin(r) * f
        if (shadow) { const q = m.shadow; ctx.setTransform(c, s, -s, c, X + (q.dx + q.w / 2) * f, Y + (q.dy + q.h / 2) * f); ctx.drawImage(sized(pic, f), -q.w / 2, -q.h / 2, q.w, q.h) } else { ctx.setTransform(c, s, -s, c, X, Y); ctx.drawImage(sized(pic, f), -m.cx, -m.cy, m.w, m.h) }
      }
    }
    put(true)
    ctx.setTransform(dpr, 0, 0, dpr, (W / 2) * dpr, TOP * dpr)
    ctx.beginPath()
    for (let i = 0; i < line.x.length; i += 2) ctx.lineTo(line.x[i], line.y[i])
    ctx.lineWidth = unit * 0.07; ctx.strokeStyle = '#d8b98a'; ctx.stroke()
    put(false)
  }

  // Motion: a damped spring to the goal, tighter while a finger holds the string.
  let held = null
  function tick(t) {
    raf = 0
    rest += Math.min(0.12, Math.max(0, (t - before) / 1000)); before = t
    let busy = false, did = 0
    const w = held?.on ? 38 : 8.2
    while (rest >= TICK && did < 30) {
      vel += (w * w * (goal - pos) - 2 * w * vel) * TICK; pos += vel * TICK
      for (const s of swing) { s.v += (-62 * s.a - 5.2 * s.v) * TICK; s.a += s.v * TICK }
      rest -= TICK; did++
    }
    if (Math.abs(goal - pos) < 0.0003 && Math.abs(vel) < 0.002 && !held?.on) { pos = goal; vel = 0 } else busy = true
    for (const s of swing) if (Math.abs(s.a) + Math.abs(s.v) * 0.1 > 0.0012) busy = true; else s.a = s.v = 0
    if (did || !busy) place(did * TICK)
    if (busy && visible) raf = requestAnimationFrame(tick)
    else if (!busy) for (const s of swing) s.dx = 0
  }
  function wake() { if (calm) { pos = goal; vel = 0; return place(0) } if (raf || !visible) return; before = performance.now(); rest = 0; raf = requestAnimationFrame(tick) }

  /** By a number of pieces; the piece that arrives is said aloud. */
  function turn(by, aloud = true) {
    if (!round) return
    goal = Math.round(goal) + by
    if (aloud) say($('h3', items[((Math.round(goal) % n) + n) % n]).textContent)
    wake()
  }
  const show = (i) => { if (round && Math.abs(near(i) + pos - goal) > 0.01) { goal = Math.round(pos + near(i)); wake() } }

  // Finger and pointer. The page scrolls on every upright swipe (touch-action); only a sideways pull is for the strand.
  view.addEventListener('pointerdown', (e) => { if (!e.button && e.isPrimary) held = { id: e.pointerId, x: e.clientX, y: e.clientY, from: goal, t: e.timeStamp, last: [], on: false } })
  view.addEventListener('pointermove', (e) => {
    if (!held || e.pointerId !== held.id) return
    const dx = e.clientX - held.x, dy = e.clientY - held.y
    if (!held.on) {
      if (Math.hypot(dx, dy) < 7) return
      if (Math.abs(dx) < Math.abs(dy)) { held = null; return }
      held.on = true; held.from = pos; held.x = e.clientX
      view.setPointerCapture(held.id)
      view.classList.add('is-held')
    }
    held.last.push([e.timeStamp, e.clientX]); if (held.last.length > 6) held.last.shift()
    const way = (held.x - e.clientX) / step
    goal = round ? held.from + way : (way * 0.35) / (1 + Math.abs(way))
    wake()
  })
  let slid = false
  const release = (e) => {
    if (!held || e.pointerId !== held.id) return
    const h = held
    held = null
    if (!h.on) return
    view.classList.remove('is-held')
    slid = true; setTimeout(() => { slid = false })
    // Where the swing of the hand would carry it, at least one piece on for a real swipe.
    const [a, z] = [h.last[0], h.last.at(-1)], v = a && z[0] > a[0] && e.timeStamp - z[0] < 80 ? (a[1] - z[1]) / (z[0] - a[0]) / step * 1000 : 0
    const from = Math.round(h.from), to = Math.round(goal + clamp(v * 0.2, -2, 2))
    goal = round ? (to === from && Math.abs(v) > 0.9 ? from + Math.sign(v) : to) : 0
    if (round && Math.round(goal) !== from) say($('h3', items[((goal % n) + n) % n]).textContent)
    wake()
  }
  view.addEventListener('pointerup', release)
  view.addEventListener('pointercancel', release)
  view.addEventListener('dragstart', (e) => e.preventDefault())
  view.addEventListener('click', (e) => {
    if (slid) { e.preventDefault(); e.stopPropagation(); return }
    const i = hangs.indexOf(e.target.closest('.pend-hang'))
    // A frame at the side comes to the middle first; the one in the middle leads to its page.
    if (round && i >= 0 && i !== here && !e.ctrlKey && !e.metaKey) { e.preventDefault(); show(i); say($('h3', items[i]).textContent) }
  }, true)
  // A sideways push on a trackpad pulls the string, too.
  let lull
  view.addEventListener('wheel', (e) => {
    if (!round || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
    e.preventDefault()
    goal += e.deltaX / step / 1.4
    clearTimeout(lull); lull = setTimeout(() => { goal = Math.round(goal); wake() }, 110)
    wake()
  }, { passive: false })
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-turn]'); if (b) turn(+b.dataset.turn) })
  root.addEventListener('keydown', (e) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!by || !round || e.altKey || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    const inside = items.findIndex((li) => li.contains(document.activeElement))
    turn(by, inside < 0)
    // Whoever stands on a piece goes along with it.
    if (inside >= 0) $('h3 a', items[(((inside + by) % n) + n) % n]).focus({ preventScroll: true })
  })
  root.addEventListener('focusin', (e) => { const i = items.findIndex((li) => li.contains(e.target)); if (i >= 0 && e.target.matches(':focus-visible')) show(i) })

  const keys = ['pearl-white', 'glass-cherry', 'glass-blush', 'spacer-gold'].flatMap((k) => [...Array(8).keys()].map((i) => lookOf(k, i)))
  const ready = Promise.all([...new Set(keys)].flatMap((k) => [picture(srcOf(k)).ready, picture(shadowOf(k)).ready])).then(() => W && place(0))
  new IntersectionObserver((seen) => { visible = seen.at(-1).isIntersecting; if (visible) wake() }, { rootMargin: '120px' }).observe(view)
  new ResizeObserver(measure).observe(view)
  measure()
  return { ready, turn, show, probe: () => ({ pos, goal, here, W, step, unit, busy: !!raf, places: places.map((p) => ({ ...p })), swing: swing.map((s) => s.a) }) }
}
