// Dev only: all pieces side by side, to judge the materials. /strand-lab.html?sheet=blush
import { Mesh, NeutralToneMapping, PerspectiveCamera, Scene, WebGLRenderer } from 'three'
import { createMaterials } from './materials.js'
import { model } from './models.js'
export function contactSheet(ground, items, metal = 'gold') {
  document.body.style.cssText = `margin:0;background:${ground === 'wine' ? '#4A0A22' : '#FED7DC'}`
  const r = new WebGLRenderer({ alpha: true, antialias: true }); r.setPixelRatio(devicePixelRatio); r.setSize(innerWidth, innerHeight)
  r.toneMapping = NeutralToneMapping; document.body.append(r.domElement); r.domElement.style.display = 'block'
  const m = createMaterials(r, ground); const s = new Scene(); s.environment = m.surroundings
  const cols = Math.ceil(Math.sqrt(items.length * innerWidth / innerHeight)); const rows = Math.ceil(items.length / cols)
  const cam = new PerspectiveCamera(18, innerWidth / innerHeight, 1, 200)
  items.forEach(([id, colour, letter], i) => {
    const g = model(id, colour, letter); const x = i % cols, y = i / cols | 0
    const lift = g.height ? g.height / 2 : id === 'clasp' ? -1.1 : id === 'hook' ? -0.6 : 0; const k = g.height ? 2.2 / Math.max(g.height, g.hw * 2) : id === 'clasp' ? 1 : 1.9
    for (const p of g.parts) { const o = new Mesh(p.geometry, m.get(p.material === 'metal' ? `metal:${metal}` : p.material)); o.scale.setScalar(k); o.position.set((x - (cols - 1) / 2) * 2.7, ((rows - 1) / 2 - y) * 2.7 + lift * k, 0); s.add(o) }
  })
  cam.position.z = Math.max(rows * 2.7, cols * 2.7 / cam.aspect) / 2 / Math.tan(Math.PI / 20); cam.updateProjectionMatrix()
  r.render(s, cam); window.__ready = true
}
