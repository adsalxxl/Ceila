// Puts a strand on the page: a flat drawing or a still first, the 3D strand as soon as it is ready.
import { flatStrand } from './flat.js'

const strand = import.meta.glob('../strand/index.js')['../strand/index.js']

/**
 * keepStill: leave the picture that is already in `el` alone until the design changes.
 * Returns { set(design, select), insets(box), still(), live() }.
 */
export function mountStage(el, { design, view, onSelect, keepStill = false, eager = false }) {
  const flat = document.createElement('div')
  flat.className = 'stage-flat'
  const live = document.createElement('div')
  live.className = 'stage-live'
  el.append(flat, live)
  let api = null
  let state = 'waiting' // waiting | live | failed
  let now = design
  let picked = -1
  let box = { top: 0, right: 0, bottom: 0, left: 0 }
  let touched = !keepStill
  let patient = !!strand // the 3D strand is on its way: do not flash a drawing that is replaced at once
  setTimeout(() => { patient = false; draw() }, 4000)

  const draw = () => {
    if (state === 'live' || !touched || (patient && state === 'waiting')) return
    const w = Math.max(120, el.clientWidth - box.left - box.right)
    const h = Math.max(120, el.clientHeight - box.top - box.bottom)
    flat.style.cssText = `inset-block-start:${box.top}px;left:${box.left}px`
    flat.innerHTML = flatStrand(now, w, h, { select: picked })
    el.classList.add('has-flat')
  }
  flat.addEventListener('click', (e) => {
    const g = e.target.closest('[data-i]')
    if (g) onSelect?.(+g.dataset.i)
  })
  new ResizeObserver(draw).observe(el)
  draw()

  const fail = () => {
    if (state === 'failed') return
    state = 'failed'
    el.classList.remove('is-live')
    el.classList.add('is-flat')
    try { api?.destroy() } catch { /* already gone */ }
    api = null
    draw()
  }
  const start = async () => {
    if (!strand) return fail()
    try {
      const { mountStrand } = await strand()
      const sent = now
      api = mountStrand(live, {
        design: now, view, interactive: true, onSelect, insets: box, intro: !keepStill,
        onReady: () => { if (state === 'waiting') { state = 'live'; el.classList.add('is-live') } },
        onFail: fail,
      })
      api.setInsets?.(box)
      if (sent !== now) api.setDesign(now)
    } catch (e) {
      if (import.meta.env.DEV) console.warn('strand', e)
      fail()
    }
  }
  // Building the scene is heavy: let the picture finish dropping in first.
  const pause = keepStill && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 1150 : 60
  if (eager) start()
  else if (document.readyState === 'complete') setTimeout(start, pause)
  else addEventListener('load', () => setTimeout(start, pause), { once: true })

  return {
    set(next, select = -1) {
      if (next !== now) touched = true
      picked = select
      if (next !== now) { now = next; api?.setDesign(next) }
      api?.select?.(select)
      draw()
    },
    insets(next) { box = next; api?.setInsets?.(next); draw() },
    still: async () => (state === 'live' && api?.still ? api.still() : null),
  }
}
