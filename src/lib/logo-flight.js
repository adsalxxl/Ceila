// The five beads of the necklace become the wordmark in the corner.
//
// The letters that fly are the wordmark's own paths in the header, moved out to the beads: at the end of the way no
// transform is left, so they cannot land anywhere but on their exact place.
import { WORDMARK, WORDMARK_BOX } from './wordmark.js'
import { metaOf, srcOf, UNIT } from '../necklace/strand.js'

const NS = 'http://www.w3.org/2000/svg'
const FROM = 0.02, TO = 0.5 // the stretch of scrolling the flight belongs to, in heights of the hero
const GAP = 0.13 // how much later each letter leaves than the one before it
const clamp = (v) => Math.min(1, Math.max(0, v))
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const mix = (a, b, t) => a + (b - a) * t
const BERRY = [122, 18, 56], CHERRY = [200, 29, 92]

export function mountFlight({ svg, link, head, hero, loop, neck, first, calm, input }) {
  const n = WORDMARK.length
  const el = (tag, at, into) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); into.append(e); return e }
  const marks = [...svg.querySelectorAll('path')]
  const layer = calm ? null : el('g', { class: 'fly-bead' }, svg)
  if (layer) {
    const g = el('radialGradient', { id: 'fly-dark' }, layer)
    for (const [at, o] of [[0, 0.42], [0.45, 0.3], [0.75, 0.1], [1, 0]]) el('stop', { offset: at, 'stop-color': '#a04052', 'stop-opacity': o }, g)
  }
  const letters = WORDMARK.map(([l, d], i) => {
    const box = marks[i].getBBox()
    const out = { mark: marks[i], cx: box.x + box.width / 2, cy: box.y + box.height / 2, box, q: 0 }
    if (calm) return out
    const m = metaOf(`letter-${l}`), g = m.glyph
    out.f = box.height / g.h // wordmark units per pixel of the picture
    out.m = m
    out.dark = el('ellipse', { display: 'none', cx: out.cx, cy: out.cy, rx: m.w * 0.62 * out.f, ry: m.h * 0.6 * out.f, fill: 'url(#fly-dark)' }, layer)
    out.bead = null
    return out
  })
  if (!calm) WORDMARK.forEach(([l, d], i) => {
    const o = letters[i], g = o.m.glyph
    o.all = el('g', { display: 'none' }, layer)
    o.bead = el('image', { href: srcOf(`letter-${l}`), x: o.box.x - g.x * o.f, y: o.box.y - g.y * o.f, width: o.m.w * o.f, height: o.m.h * o.f }, o.all)
    o.ink = el('path', { d }, o.all)
  })

  let p = 0, v = 0, goal = 0, name = false, focus = false, base = 0, limit = 2.4
  let at = null // where things are: read on resize, never in the loop
  let state = ''

  const measure = () => {
    const wide = head.style.getPropertyValue('--wide'), leftAt = (w) => { head.style.setProperty('--wide', w); return svg.getBoundingClientRect().left }
    const out = leftAt(0) - leftAt(1) // how far outside the column the header stands over the hero
    leftAt(0)
    const s = svg.getBoundingClientRect(), l = loop.getBoundingClientRect(), y = scrollY
    at = { S: s.width / WORDMARK_BOX[0], x: s.left, y: s.top - head.getBoundingClientRect().top, bar: hero.getBoundingClientRect().top + y, lx: l.left, ly: l.top + y, H: hero.offsetHeight, w: innerWidth, out }
    head.style.setProperty('--wide', wide || 1)
  }
  const byScroll = () => clamp(((scrollY - base) / at.H - FROM) / (TO - FROM))
  // Over the hero the header is as wide as the hero. It draws in to the column by her scrolling alone: a name typed above moves only the wordmark.
  const wide = () => 1 - smooth(0.1, 0.6, clamp((scrollY / at.H - FROM) / (TO - FROM)))
  const aim = () => { goal = name || focus ? 1 : byScroll() }

  function show(P) {
    const root = document.documentElement
    if (calm) { link.classList.toggle('is-home', P > 0.5); head.style.setProperty('--aside', P > 0.5 ? 0 : -1); return }
    const left = at.x - at.out * wide()
    const top = at.y + Math.max(0, at.bar - scrollY) // below the news bar, as long as that is in the window
    const boxes = P < 1 ? neck.letterBoxes().filter((b) => b.logo) : []
    letters.forEach((o, i) => {
      const way = P * (1 + GAP * (n - 1)) - i * GAP, q = way > 0.9995 ? 1 : clamp(way)
      if (q === o.q && (q === 0 || q === 1)) return
      o.q = q
      neck.release(first + i, q)
      const fly = q > 0 && q < 1
      o.mark.style.visibility = q === 1 ? 'visible' : 'hidden'
      o.all.setAttribute('display', fly ? 'inline' : 'none')
      o.dark.setAttribute('display', fly && q < 0.7 ? 'inline' : 'none')
      if (!fly) return
      const b = boxes[i]
      if (!b) return
      // Start: the letter in its bead, wherever the strand and the page have it now. End: its place in the wordmark.
      const g = o.m.glyph, u = b.unit / UNIT, c = Math.cos(b.angle), s = Math.sin(b.angle)
      const gx = (g.x + g.w / 2 - o.m.cx) * u, gy = (g.y + g.h / 2 - o.m.cy) * u
      const x0 = at.lx + b.x + gx * c - gy * s, y0 = at.ly - scrollY + b.y + gx * s + gy * c
      const x1 = left + o.cx * at.S, y1 = top + o.cy * at.S
      const e = q * q * (3 - 2 * q)
      // The arc: off sideways over the table, then up into the corner.
      const kx = mix(x1, x0, 0.22), ky = mix(y0, y1, 0.06)
      const a = (1 - e) * (1 - e), m = 2 * e * (1 - e), z = e * e
      const lift = Math.sin(Math.PI * Math.min(1, q * 1.15))
      const x = a * x0 + m * kx + z * x1, y = a * y0 + m * ky + z * y1
      const k0 = u / o.f, k = k0 * Math.pow(at.S / k0, e) * (1 + 0.2 * lift)
      const turn = (b.angle * (1 - e) - 0.16 * Math.sin(Math.PI * e)) * (180 / Math.PI)
      const t = `translate(${(x - left) / at.S} ${(y - top) / at.S}) rotate(${turn}) scale(${k / at.S}) translate(${-o.cx} ${-o.cy})`
      o.all.setAttribute('transform', t)
      const off = lift * b.unit * 0.9
      o.dark.setAttribute('transform', `translate(${(x + off - left) / at.S} ${(y + off * 1.1 - top) / at.S}) scale(${(k * (1 + 0.25 * lift)) / at.S}) translate(${-o.cx} ${-o.cy})`)
      o.dark.setAttribute('opacity', 1 - smooth(0.02, 0.6, q))
      o.bead.setAttribute('opacity', 1 - smooth(0.22, 0.68, q))
      o.ink.setAttribute('opacity', smooth(0, 0.14, q))
      const h = smooth(0.2, 0.9, q)
      o.ink.setAttribute('fill', `rgb(${BERRY.map((w, j) => Math.round(mix(w, CHERRY[j], h))).join(' ')})`)
    })
    const now = P >= 1 ? 'home' : ''
    if (now !== state) { state = now; link.classList.toggle('is-home', !!now) }
    head.style.setProperty('--aside', (-(1 - smooth(0.12, 0.62, P))).toFixed(4))
    root.style.setProperty('--make', smooth(0.55, 0.9, P).toFixed(3))
    root.style.setProperty('--make-is', P > 0.55 ? 'visible' : 'hidden')
  }

  // The header gets a ground of its own as soon as something passes below it. At the top it lies on the table.
  // There the necklace comes in where the wordmark moves the links to: small windows do without them until she scrolls.
  const ground = () => { const y = scrollY - (at?.bar || 0); head.classList.toggle('has-ground', y > 6); hero.classList.toggle('is-hers', name); head.classList.toggle('is-hers', name && y <= 6); if (at) head.style.setProperty('--wide', wide().toFixed(4)) }
  let shown = -1, last = -1
  function step(dt) {
    if (!at) return false
    aim()
    ground()
    if (calm) { p = goal } else {
      // Critically damped, and never faster than the eye likes, also after a jump down the page. In small steps, so that
      // a slow phone sees the same motion.
      const w = 15
      for (let left = dt; left > 0; left -= 1 / 240) {
        const h = Math.min(left, 1 / 240)
        v += (w * w * (goal - p) - 2 * w * v) * h
        v = Math.max(-limit, Math.min(limit, v))
        p += v * h
      }
      if (p <= 0 || p >= 1) { p = clamp(p); v = 0 }
      if (Math.abs(goal - p) < 0.0004 && Math.abs(v) < 0.02) { p = goal; v = 0 }
    }
    if (p !== shown || (p > 0 && p < 1 && (scrollY !== last || !neck.asleep))) { shown = p; last = scrollY; show(p) }
    return p !== goal || (p > 0 && p < 1 && neck.busy?.())
  }
  const set = (value) => { p = goal = value; v = 0; show(p); shown = p }

  measure()
  aim()
  // Reloaded further down, or come back: the wordmark simply is there.
  if (goal > 0) set(goal)
  else show(0)
  addEventListener('scroll', () => { limit = 2.4; aim(); ground(); neck.wake() }, { passive: true })
  new ResizeObserver(() => { measure(); aim(); shown = -1; neck.wake() }).observe(hero)
  new ResizeObserver(() => { measure(); shown = -1; neck.wake() }).observe(svg)
  document.fonts?.ready.then(measure)
  link.addEventListener('focus', () => { focus = link.matches(':focus-visible'); limit = 1.6; neck.wake() })
  link.addEventListener('blur', () => { focus = false; neck.wake() })
  // The phone's keyboard pushes the page up: that is not her scrolling down.
  if (matchMedia('(pointer: coarse)').matches) {
    const settle = () => {
      if (document.activeElement !== input || !visualViewport) return
      const field = input.getBoundingClientRect(), top = at.ly - scrollY - 60
      const wish = scrollY + Math.max(Math.min(top - head.offsetHeight, field.bottom + 16 - visualViewport.height - visualViewport.offsetTop), field.bottom + 16 - visualViewport.height - visualViewport.offsetTop, Math.min(0, top - head.offsetHeight))
      if (visualViewport.height < innerHeight * 0.8 || visualViewport.height < at.H * 0.75) { scrollTo({ top: Math.max(0, wish), behavior: 'instant' }); base = scrollY }
    }
    input.addEventListener('focus', () => setTimeout(settle, 350))
    visualViewport?.addEventListener('resize', settle)
    input.addEventListener('blur', () => { base = 0; neck.wake() })
  }
  return {
    step,
    typed(on) { if (on !== name) { name = on; limit = 1.35; neck.wake() } },
    away: () => goal > 0,
    /** For tests: what the flight thinks, and a way to hold it. */
    probe: () => (aim(), { p, goal, q: letters.map((o) => o.q) }),
    set(P) { name = false; goal = P; set(P) },
  }
}
