// A strand as plain SVG, by the same curves and pictures as the canvas: for bag lines without a picture and for the lost page.
import { fitted, reader } from '../necklace/shapes.js'
import { row, string, hangs, nameLength, lengthOf, metaOf, srcOf, shadowOf, turnOf, heldBy, CHAIN, UNIT } from '../necklace/strand.js'

const f = (n) => +n.toFixed(1)

export function flatStrand(design, w, h, { shape = design.base, endless = false } = {}) {
  const list = row(design, endless)
  const len = string(list), curve = fitted(shape, w, h, len, nameLength(list), hangs(list)), at = reader(curve), u = curve.unit, k = u / UNIT
  const shadows = [], under = [], beads = [], over = []
  for (const p of list) {
    let [x, y] = at.point(p.s)
    if (x < -2 * u || x > w + 2 * u || y < -3 * u) continue
    const m = metaOf(p.pic), s = m.shadow, mark = p.i >= 0 ? ` data-i="${p.i}"` : ''
    if (p.charm) y += (p.under ? 0.6 : 0.06) * u
    const turn = p.charm ? 0 : turnOf(p, at.angle(p.s, Math.max(0.35, lengthOf(p) / 2))) * (180 / Math.PI)
    shadows.push(`<image${mark} href="${shadowOf(p.pic)}" x="${f(x + s.dx * k)}" y="${f(y + s.dy * k)}" width="${f(s.w * k)}" height="${f(s.h * k)}"/>`)
    ;(p.charm ? (p.under ? under : over) : beads).push(`<g${mark} transform="translate(${f(x)} ${f(y)}) rotate(${f(turn)})"><image href="${srcOf(p.pic)}" x="${f(-m.cx * k)}" y="${f(-m.cy * k)}" width="${f(m.w * k)}" height="${f(m.h * k)}"/></g>`)
  }
  const { top, chain } = endless ? {} : heldBy(shape, design.metal), held = []
  const put = (key, x, y, r = 0) => {
    const m = metaOf(key), s = m.shadow
    shadows.unshift(`<image href="${shadowOf(key)}" x="${f(s.dx * k)}" y="${f(s.dy * k)}" width="${f(s.w * k)}" height="${f(s.h * k)}" transform="translate(${f(x)} ${f(y)})"/>`)
    held.push(`<image href="${srcOf(key)}" x="${f(-m.cx * k)}" y="${f(-m.cy * k)}" width="${f(m.w * k)}" height="${f(m.h * k)}" transform="translate(${f(x)} ${f(y)}) rotate(${f(r * 57.3)})"/>`)
  }
  if (top) put(top, ...at.point(curve.half))
  if (chain && list.length) for (const [p, dir] of [[list[0], -1], [list.at(-1), 1]]) for (let n = 0, s = p.s + dir * (lengthOf(p) + CHAIN) / 2; n < 60; n++, s += dir * CHAIN) { const [x, y] = at.point(s); if (y < -u) break; put(chain, x, y, at.angle(s, CHAIN / 2)) }
  let line = ''
  const a = list[0]?.s ?? 0, b = list.at(-1)?.s ?? 0
  for (let s = a; s <= b; s += 0.5) { const [x, y] = at.point(s); if (y > -4 * u) line += `${line ? 'L' : 'M'}${f(x)} ${f(y)}` }
  return `<svg class="flat" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${shadows.join('')}<path d="${line}" fill="none" stroke="#d8b98a" stroke-width="${f(u * 0.06)}"/>${held.join('')}${under.join('')}${beads.join('')}${over.join('')}</svg>`
}
