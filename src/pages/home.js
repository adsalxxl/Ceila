import { T } from '../texts.js'
import { $, say } from '../lib/shell.js'
import { heroStart, withPiece, withName, readName, encode, nameOf, pieceOf, isLetter, isCharm } from '../lib/design.js'
import { saveDesign } from '../lib/store.js'
import { wireName } from '../lib/name-input.js'
import { mountNecklace } from '../necklace/index.js'
import { mountFlight } from '../lib/logo-flight.js'
import { mountStrand } from '../lib/charm-strand.js'

const hero = $('[data-hero]')
const loop = $('[data-loop]', hero)
const input = $('#hero-name')
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

// Her necklace, and the one on the table: the shop's own letters lie in front of hers, or have left for the corner.
const start = heroStart()
const ours = start.pieces.filter(isLetter).map((p) => ({ ...p, logo: true }))
const spot = start.pieces.findIndex(isLetter)
let mine = withName(start, '').design
const onTable = () => {
  return { ...mine, pieces: [...mine.pieces.slice(0, spot), ...ours, ...mine.pieces.slice(spot)] }
}

let flight
const neck = mountNecklace(loop, { design: onTable(), shape: 'hero', reducedMotion: calm, paused: true, onPick: (i) => swap(i), onFrame: (dt) => flight?.step(dt), onRest: () => handles() })
flight = mountFlight({ svg: $('.head .logo'), link: $('.head-logo'), head: $('[data-head]'), hero, loop, neck, first: spot, calm, input })

// The still picture has played its one moment: the canvas goes on from exactly there.
let live = false
const takeOver = () => {
  if (live) return
  live = true
  neck.show()
  hero.classList.add('is-live')
  handles()
}
const played = () => Promise.all([...hero.querySelectorAll('.still')].filter((s) => s.checkVisibility()).flatMap((s) => s.getAnimations({ subtree: true })).map((a) => a.finished.catch(() => {})))
neck.ready.then(() => (flight.away() ? null : played())).then(takeOver)
addEventListener('scroll', () => neck.ready.then(takeOver), { once: true, passive: true })

// A tap changes a charm for the next one that is not on the necklace yet.
const CHARMS = ['cherry', 'bow', 'heart', 'flower', 'star']
const buttons = []
let tag
let used = false
function swap(i) {
  const list = onTable().pieces
  const old = list[i]
  if (!old || !isCharm(old)) return
  const worn = list.filter(isCharm).map((p) => p.id)
  let n = CHARMS.indexOf(old.id)
  do n = (n + 1) % CHARMS.length; while (worn.includes(CHARMS[n]))
  const id = CHARMS[n]
  const j = mine.pieces.filter(isCharm).length && mine.pieces.indexOf(old)
  mine = { ...mine, pieces: mine.pieces.map((p, k) => (k === j ? { id, colour: pieceOf(id).colours[0].id } : p)) }
  used = true
  tag?.classList.add('is-done')
  neck.setDesign(onTable())
  handles()
  say(T.home.swapped(pieceOf(id).name))
}
function handles() {
  if (!live) return
  neck.charmBoxes().forEach((c, n) => {
    let b = buttons[n]
    if (!b) {
      b = buttons[n] = document.createElement('button')
      b.type = 'button'
      b.className = 'swap'
      b.addEventListener('click', () => swap(+b.dataset.i))
      loop.append(b)
    }
    b.dataset.i = c.i
    b.setAttribute('aria-label', T.home.swapThis(pieceOf(c.id).name))
    const w = Math.max(44, c.w), h = Math.max(44, c.h)
    b.style.cssText = `left:${c.x + (c.w - w) / 2}px;top:${c.y + (c.h - h) / 2}px;width:${w}px;height:${h}px`
    if (n === 1 && !used) {
      if (!tag) { tag = document.createElement('span'); tag.className = 'swap-tag'; tag.textContent = T.home.swap; tag.setAttribute('aria-hidden', 'true'); loop.append(tag) }
      const box = loop.getBoundingClientRect(), room = document.documentElement.clientWidth - box.left - tag.offsetWidth - 12
      const lead = Math.max(14, c.h * 0.16), x = c.x + c.w / 2 - 23
      const left = Math.min(x, room)
      tag.style.cssText = `left:${left}px;--at:${x + 23 - left}px;top:${c.y + c.h + lead + 4}px;--lead:${lead}px`
    }
  })
}

// The name field
const typed = (d) => {
  const before = nameOf(mine)
  // Her letters lie where ours lay, before the charm that hangs under the name.
  const rest = d.pieces.filter((p) => !isLetter(p))
  mine = { ...d, pieces: [...rest.slice(0, spot), ...d.pieces.filter(isLetter), ...rest.slice(spot)] }
  const now = nameOf(d)
  if (now !== before) neck.setDesign(onTable())
  flight.typed(!!now)
  handles()
}
wireName(input, () => mine, typed)
if (input.value) input.dispatchEvent(new Event('input')) // the browser kept the name after going back

$('[data-hero-form]').addEventListener('submit', (e) => {
  e.preventDefault()
  // Our name was only the example: without one of her own the strand goes on without letters.
  saveDesign(mine)
  location.href = `/make/?d=${encode(mine)}`
})
const charms = $('[data-charms]')
const strand = charms && mountStrand(charms)

if (import.meta.env.DEV || new URLSearchParams(location.search).has('probe')) window.__hero = { neck, flight, strand }
