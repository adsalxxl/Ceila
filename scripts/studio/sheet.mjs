// Lays sprites side by side over the ground, as a strand: node scripts/studio/sheet.mjs out.png "pearl-white letter-c ..." ["second row" ...]
import fs from 'node:fs'
import sharp from 'sharp'
const root = new URL('../../', import.meta.url).pathname, d = root + 'public/studio/sprites/', { pieces } = JSON.parse(fs.readFileSync(root + 'src/necklace/sprites.json'))
const [, , file, ...rows] = process.argv; const U = 160, W = 2000; let y = 120; const under = [], over = []
for (const r of rows) {
  let x = 100, tall = 0; const charm = !pieces[r.split(' ')[0]].len; y += charm ? 60 : 150
  for (const k of r.split(' ')) { const p = pieces[k]; if (!p) { console.log('no', k); continue }
    const half = p.len ? p.len * U / 2 : p.cx + 20; x += half
    under.push({ input: `${d}${p.shadowFile || k}.shadow.webp`, left: Math.round(x + p.shadow.dx), top: Math.round(y + p.shadow.dy) }); over.push({ input: `${d}${k}.webp`, left: Math.round(x - p.cx), top: Math.round(y - p.cy) })
    x += p.len ? half : p.w - p.cx + 60; tall = Math.max(tall, p.h - p.cy) }
  y += tall + 60 }
const safe = async (l) => (await Promise.all(l.map(async (q) => { const m = await sharp(q.input).metadata(); return q.left + m.width <= W && q.left >= 0 && q.top >= 0 ? q : null }))).filter(Boolean)
await sharp({ create: { width: W, height: Math.round(y + 160), channels: 3, background: '#F6D3D1' } }).composite([...await safe(under), ...await safe(over)]).png().toFile(file)
