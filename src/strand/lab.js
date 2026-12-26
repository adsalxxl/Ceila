import { PIECES } from './pieces.js'
const q = new URLSearchParams(location.search)
if (q.has('sheet')) {
  const { contactSheet } = await import('./sheet.js')
  const all = PIECES.flatMap((p) => p.colours.map((c) => [p.id, c.id, 'L']))
  const only = q.get('only')?.split(',')
  const list = [...all, ['clasp'], ['crimp'], ['hook'], ['link']].filter((i) => !only || only.includes(i[0]) || only.includes(i[0] + ':' + i[1]))
  contactSheet(q.get('sheet'), list, q.get('metal') || 'gold')
}
else if (q.has('bare')) {
  // one strand, filling the window: for screenshots. ?bare&view=hero&name=Layla&base=necklace&insets=80,0,300,0&still
  const { mountStrand } = await import('./index.js')
  const view = q.get('view') || 'hero'; const ground = q.get('ground') || (view === 'tray' ? 'wine' : 'blush')
  document.body.style.cssText = `margin:0;height:100vh;background:${ground === 'wine' ? '#4A0A22' : '#FED7DC'}`
  const el = document.createElement('div'); el.style.cssText = 'position:absolute;inset:0;overflow:hidden'; document.body.append(el)
  const [top, right, bottom, left] = (q.get('insets') || '0,0,0,0').split(',').map(Number)
  const letters = [...(q.get('name') || '')].map((l) => ({ id: 'letter', letter: l, colour: q.get('letters') || 'white' }))
  const parse = (s) => (s || '').split(',').filter(Boolean).map((t) => { const [id, colour] = t.split(':'); return { id, colour } })
  window.design = { base: q.get('base') || 'necklace', metal: q.get('metal') || 'gold', pieces: [...parse(q.get('before')), ...letters, ...parse(q.get('after') ?? 'cherry')] }
  if (q.has('home')) { window.design = structuredClone((await import('../data/hero-design.json')).default); const at = window.design.pieces.findIndex((p) => p.id === 'cherry'); window.design.pieces.splice(at, 0, ...letters) }
  window.selected = []
  window.strand = mountStrand(el, { design: window.design, view, ground, insets: { top, right, bottom, left }, intro: !q.has('still'), pixelRatio: +q.get('ratio') || undefined, onReady: () => { window.__ready = true }, onFail: (e) => { window.__failed = String(e); window.__ready = true }, onSelect: (i) => window.selected.push(i) })
}
