import { PIECES } from './pieces.js'
const q = new URLSearchParams(location.search)
if (q.has('sheet')) {
  const { contactSheet } = await import('./sheet.js')
  const all = PIECES.flatMap((p) => p.colours.map((c) => [p.id, c.id, 'L']))
  const only = q.get('only')?.split(',')
  const list = [...all, ['clasp'], ['crimp'], ['hook'], ['link']].filter((i) => !only || only.includes(i[0]) || only.includes(i[0] + ':' + i[1]))
  contactSheet(q.get('sheet'), list, q.get('metal') || 'gold')
}
