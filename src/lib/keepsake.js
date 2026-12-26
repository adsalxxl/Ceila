// A small picture of a strand for the bag, drawn by the necklace itself in a box nobody sees.
import { mountNecklace } from '../necklace/index.js'

export async function keepsake(design) {
  const box = document.createElement('div')
  box.style.cssText = 'position:fixed;left:-600px;top:0;width:240px;height:300px;visibility:hidden'
  document.body.append(box)
  const neck = mountNecklace(box, { design, shape: design.base, reducedMotion: true })
  try {
    await neck.ready
    neck.resize()
    const blob = await neck.still('image/webp', 0.85)
    return blob && await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.onerror = () => r(null); f.readAsDataURL(blob) })
  } catch { return null } finally { neck.destroy(); box.remove() }
}
