// The strand lab: every piece, base, name, ground and size by hand. Development only, not part of the site.
//   ?sheet=blush|wine&only=pearl,cherry&metal=silver        all pieces side by side
//   ?bare&view=hero&name=Layla&base=necklace&insets=0,0,355,0&still&home   one strand filling the window, for screenshots
import { BASES, PIECES } from './pieces.js'
import { mountStrand } from './index.js'

const q = new URLSearchParams(location.search)
const GROUND = { blush: '#FED7DC', wine: '#4A0A22' }
const word = (name, colour = 'white') => [...name.toUpperCase().replace(/[^A-Z]/g, '')].map((letter) => ({ id: 'letter', letter, colour }))
const parse = (s) => (s || '').split(',').filter(Boolean).map((t) => { const [id, colour] = t.split(':'); return { id, colour } })

if (q.has('sheet')) {
  const { contactSheet } = await import('./sheet.js')
  const only = q.get('only')?.split(',')
  const all = [...PIECES.flatMap((p) => p.colours.map((c) => [p.id, c.id, 'L'])), ['clasp'], ['crimp'], ['hook'], ['link']]
  contactSheet(q.get('sheet'), all.filter((i) => !only || only.includes(i[0]) || only.includes(i[0] + ':' + i[1])), q.get('metal') || 'gold')
} else if (q.has('bare')) {
  const view = q.get('view') || 'hero'; const ground = q.get('ground') || (view === 'tray' ? 'wine' : 'blush')
  document.body.style.cssText = `margin:0;height:100vh;background:${GROUND[ground]}`
  const el = document.createElement('div'); el.style.cssText = 'position:absolute;inset:0;overflow:hidden'; document.body.append(el)
  const [top, right, bottom, left] = (q.get('insets') || '0,0,0,0').split(',').map(Number)
  const letters = word(q.get('name') || '', q.get('letters') || 'white')
  window.design = { base: q.get('base') || 'necklace', metal: q.get('metal') || 'gold', pieces: [...parse(q.get('before')), ...letters, ...parse(q.get('after') ?? 'cherry')] }
  if (q.has('home')) { // the strand of the home page, with another name if there is one
    window.design = structuredClone((await import('../data/hero-design.json')).default)
    if (letters.length) { const at = window.design.pieces.findIndex((p) => p.id === 'letter'); window.design.pieces = window.design.pieces.filter((p) => p.id !== 'letter'); window.design.pieces.splice(at, 0, ...letters) }
  }
  window.selected = []
  window.strand = mountStrand(el, { design: window.design, view, ground, insets: { top, right, bottom, left, clear: +q.get('clear') || 0 }, intro: !q.has('still'), pixelRatio: +q.get('ratio') || undefined, onReady: () => { window.__ready = true }, onFail: (e) => { window.__failed = String(e); window.__ready = true }, onSelect: (i) => window.selected.push(i) })
} else lab()

function lab() {
  document.head.insertAdjacentHTML('beforeend', `<style>
    body{margin:0;font:15px/1.4 system-ui;color:#4A0A22;background:#FFF1F2;display:grid;grid-template-columns:19rem 1fr;min-height:100vh}
    aside{padding:1rem;overflow:auto;max-height:100vh;box-sizing:border-box} main{overflow:auto;max-height:100vh;padding:1rem;box-sizing:border-box}
    fieldset{border:0;padding:0;margin:0 0 1rem} legend{font-weight:600;padding:0;margin-bottom:.3rem}
    button,select,input{font:inherit;color:inherit;background:#fff;border:1px solid #c98a97;border-radius:.4rem;padding:.3rem .55rem;margin:0 .15rem .25rem 0}
    button[aria-pressed=true]{background:#4A0A22;color:#fff} input[type=number]{width:3.6rem} output{display:block;white-space:pre-wrap;font-size:13px}
    #stage{position:relative;resize:both;overflow:hidden} .swatch{display:inline-block;width:.8em;height:.8em;border-radius:50%;margin-inline-end:.35em;border:1px solid #0003}</style>`)
  document.body.innerHTML = '<aside></aside><main><div id="stage"></div></main>'
  const aside = document.querySelector('aside'), stage = document.querySelector('#stage')
  const state = { view: 'hero', base: 'necklace', metal: 'gold', ground: 'blush', name: 'Layla', letters: 'white', size: '1440x900', insets: { top: 0, right: 0, bottom: 355, left: 0 }, before: [], after: [{ id: 'cherry', colour: 'cherry' }], picked: -1 }
  let strand = null
  const design = () => ({ base: state.base, metal: state.metal, pieces: [...state.before, ...word(state.name, state.letters), ...state.after] })
  const remount = () => {
    strand?.destroy(); const [w, h] = state.size.split('x'); stage.style.cssText = `width:${w}px;height:${h}px;background:${GROUND[state.ground]}`
    state.picked = -1; strand = mountStrand(stage, { design: design(), view: state.view, ground: state.ground, insets: state.insets, onSelect: (i) => { state.picked = i; report() }, onFail: (e) => { out.textContent = 'onFail: ' + e } })
  }
  const update = () => { strand.setDesign(design()); report() }
  const group = (title) => { const f = document.createElement('fieldset'); f.innerHTML = `<legend>${title}</legend>`; aside.append(f); return f }
  const button = (box, html, on) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = html; b.onclick = () => on(b); box.append(b); return b }
  const choice = (title, key, values, after) => { const f = group(title); const all = values.map(([v, label]) => button(f, label, () => { state[key] = v; mark(); after() })); const mark = () => all.forEach((b, i) => b.setAttribute('aria-pressed', values[i][0] === state[key])); mark() }
  const field = (box, value, on, attrs = {}) => { const i = Object.assign(document.createElement('input'), { value, ...attrs }); i.oninput = () => on(i.value); box.append(i); return i }

  choice('View', 'view', [['hero', 'Hero'], ['tray', 'Tray']], () => { state.ground = state.view === 'tray' ? 'wine' : 'blush'; remount() })
  choice('Base', 'base', BASES.map((b) => [b.id, b.name]), update)
  choice('Metal', 'metal', [['gold', 'Gold-tone'], ['silver', 'Silver-tone']], update)
  choice('Ground', 'ground', [['blush', 'Blush'], ['wine', 'Wine']], remount)
  const n = group('Name'); const name = field(n, state.name, (v) => { state.name = v.slice(0, 12); update() }, { maxLength: 12, ariaLabel: 'Name' })
  n.append(document.createElement('br')); for (const w of ['', 'M', 'Mia', 'Layla', 'Alexandrina', 'Wilhelmmmina']) button(n, w || 'None', () => { name.value = state.name = w; update() })
  choice('Letter beads', 'letters', PIECES.find((p) => p.kind === 'letter').colours.map((c) => [c.id, c.name]), update)
  choice('Size', 'size', ['390x844', '390x660', '768x1024', '1440x900', '1920x1080', '844x390', '700x520'].map((s) => [s, s]), remount)
  const ins = group('Insets: top, right, bottom, left'); for (const k of ['top', 'right', 'bottom', 'left']) field(ins, state.insets[k], (v) => { state.insets = { ...state.insets, [k]: +v || 0 }; strand.setInsets(state.insets) }, { type: 'number', step: 10, ariaLabel: k })
  for (const [side, title] of [['before', 'Add before the name'], ['after', 'Add after the name']]) {
    const f = group(title)
    for (const p of PIECES) if (p.kind !== 'letter') for (const c of p.colours) button(f, `<span class="swatch" style="background:${c.hex}"></span>${p.name}, ${c.name.toLowerCase()}`, () => { state[side].push({ id: p.id, colour: c.id }); update() })
    button(f, 'Remove last', () => { state[side].pop(); update() })
  }
  const act = group('Actions')
  button(act, 'Drop in again', remount)
  button(act, 'Show the still', async () => { const u = URL.createObjectURL(await strand.still()); open(u) })
  button(act, 'Destroy and mount 20 times', () => { for (let i = 0; i < 20; i++) remount() })
  const out = document.createElement('output'); aside.prepend(out)
  const report = () => { if (!strand?.probe) return; const p = strand.probe(); out.textContent = `Pearl ${p.unit.toFixed(1)} px, ${p.running ? 'moving' : 'at rest'}, pixel ratio ${p.ratio.toFixed(2)}\n${p.info.calls} draw calls, ${Math.round(p.info.triangles / 1000)}k triangles\nPicked: ${state.picked}` }
  remount(); setInterval(report, 500)
}
