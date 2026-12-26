// The home hero as it stands before any script runs: the table, the words, and the necklace laid out by the same
// numbers the canvas uses (src/necklace), once per shape of loop. CSS shows the one that fits the window.
import { T } from '../src/texts.js'
import { heroStart } from '../src/lib/design.js'
import { loop, reader } from '../src/necklace/shapes.js'
import { row, string, nameLength, metaOf, srcOf, shadowOf, turnOf, lengthOf, UNIT } from '../src/necklace/strand.js'

const W = 1000 // the loop's width in the picture's own units
const f = (n) => +n.toFixed(1)
const start = () => { const d = heroStart(); return { ...d, pieces: d.pieces.map((p) => (p.id === 'letter' ? { ...p, logo: true } : p)) } }
const id = (key, shadow) => `${shadow ? 's' : 'p'}-${shadow && key.startsWith('letter-') ? 'letter' : key}`

function still(shape, tallest) {
  const list = row(start(), true)
  string(list)
  const curve = loop(shape, W, nameLength(list))
  const at = reader(curve), u = curve.unit, k = u / UNIT
  const shadows = [], beads = [], under = [], over = []
  for (const p of list) {
    if (p.fill) continue
    let [x, y] = at.point(p.s)
    if (y < -tallest * W) continue
    p.shown = true
    // Before the picture settles the pieces lie a little apart; the farther from the name, the farther.
    const n = Math.min(12, Math.abs(p.s))
    const way = Math.sign(p.s) * (p.charm ? 0 : 0.34 * n)
    const [fx, fy] = at.point(p.s + way)
    const move = way ? ` style="--x:${f(fx - x)}px;--y:${f(fy - y)}px;--d:${Math.round(n * 22)}ms"` : ''
    const m = metaOf(p.pic)
    if (p.charm) {
      const mid = list.find((q) => !q.charm && Math.abs(q.s) < 0.01)
      y += (p.under ? Math.max(0.1, mid ? (metaOf(mid.key).h / UNIT / 2) * 0.9 : 0) : 0.06) * u
      shadows.push(`<g transform="translate(${f(x)} ${f(y)})"><use class="sway" href="#${id(p.pic, true)}"/></g>`)
      ;(p.under ? under : over).push(`<g transform="translate(${f(x)} ${f(y)})"><use class="sway" href="#${id(p.pic)}"/></g>`)
      continue
    }
    const r = turnOf(p, at.angle(p.s, Math.max(0.35, lengthOf(p) / 2))) * (180 / Math.PI)
    const turn = Math.abs(r) > 0.05 ? ` rotate(${f(r)})` : ''
    const cx = (m.shadow.dx + m.shadow.w / 2) * k, cy = (m.shadow.dy + m.shadow.h / 2) * k
    const fall = p.key.startsWith('spacer') ? `translate(${f(x + cx)} ${f(y + cy)})${turn} translate(${f(-cx)} ${f(-cy)})` : `translate(${f(x)} ${f(y)})`
    shadows.push(`<g${move}><use href="#${id(p.pic, true)}" transform="${fall}"/></g>`)
    beads.push(`<g${move}><use href="#${id(p.pic)}" transform="translate(${f(x)} ${f(y)})${turn}"/></g>`)
  }
  let line = ''
  for (let s = -40; s <= 40; s += 1) { const [x, y] = at.point(s); if (y > -tallest * W) line += `${line ? 'L' : 'M'}${f(x)} ${f(y)}` }
  const keys = [...new Set(list.filter((p) => p.shown).map((p) => p.pic))]
  const defs = keys.flatMap((key) => {
    const m = metaOf(key), s = m.shadow
    return [
      key.startsWith('letter-') && key !== keys.find((q) => q.startsWith('letter-')) ? '' : `<image id="${id(key, true)}" href="${shadowOf(key)}" x="${f(s.dx * k)}" y="${f(s.dy * k)}" width="${f(s.w * k)}" height="${f(s.h * k)}"/>`,
      `<image id="${id(key)}" href="${srcOf(key)}" x="${f(-m.cx * k)}" y="${f(-m.cy * k)}" width="${f(m.w * k)}" height="${f(m.h * k)}"/>`,
    ]
  }).join('')
  const own = (s) => s.replace(/(id="|href="#)([ps]-)/g, `$1${shape}-$2`)
  return own(`<svg class="still still-${shape}" viewBox="${-W / 2} 0 ${W} ${W}" aria-hidden="true" focusable="false"><defs>${defs}</defs><g>${shadows.join('')}</g><path d="${line}" fill="none" stroke="#d8b98a" stroke-width="${f(u * 0.06)}"/><g>${under.join('')}</g><g class="beads">${beads.join('')}</g><g>${over.join('')}</g></svg>`)
}

// Pictures with their own size, so that nothing moves when they arrive. Where each one lies is in src/styles/hero.css.
const PROPS = [['spool', 509, 714], ['dish', 586, 586], ['ribbon-1', 577, 648], ['cherries-1', 460, 507], ['beads-1', 312, 283], ['beads-2', 248, 267]]

export const heroPreload = () => ['pearl-white', 'letter-c', 'letter-e', 'letter-i', 'letter-l', 'letter-a', 'cherry-cherry', 'bow-gold'].map((k) => `<link rel="preload" as="image" href="${srcOf(k)}" fetchpriority="high">`).join('')

export const heroSection = () => `<section class="hero" data-hero>
  <div class="hero-table" aria-hidden="true"><i class="hero-light"></i>${PROPS.map(([n, w, h]) => `<img class="prop prop-${n}" src="/studio/props/${n}.webp" width="${w}" height="${h}" alt="" decoding="async">`).join('')}</div>
  <div class="hero-loop" data-loop>${still('wide', 1.25)}${still('mid', 1.5)}${still('tall', 1.75)}</div>
  <div class="hero-words"><h1>${T.home.headline.map((l) => `<span>${l}</span>`).join(' ')}</h1></div>
  <form class="hero-form" data-hero-form>
    <label class="sr" for="hero-name">${T.home.nameLabel}</label>
    <div class="name-bar"><input id="hero-name" type="text" maxlength="40" placeholder="${T.home.namePlaceholder}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-describedby="hero-name-hint"><button class="btn" type="submit">${T.home.make}</button></div>
    <p class="hint" id="hero-name-hint" role="status" data-hint="${T.home.nameHint}">${T.home.nameHint}</p>
  </form>
</section>`
