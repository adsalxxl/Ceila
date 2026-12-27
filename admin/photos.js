// Photos of a product: choosing, making them smaller, sending, order, and which part stays in view.
import { h, fill, icon, uid } from './dom.js'
import { T } from './texts.js'
import { sendPhoto } from './api.js'
import { toast, openDialog, sortable } from './ui.js'

const P = T.product
const MOST = 8, LONGEST = 2400, HEAVY = 3 * 1024 * 1024, LIMIT = 15 * 1024 * 1024
// JPEG first and no HEIC: an iPhone then hands its photos over as JPEG by itself.
const ACCEPT = 'image/jpeg,image/png,image/webp,image/avif,image/gif'

/** What a file really is, from its first bytes: names and types lie, above all on iPhones. */
async function kindOf(file) {
  const b = new Uint8Array(await file.slice(0, 32).arrayBuffer()), text = String.fromCharCode(...b)
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpeg'
  if (text.startsWith('\x89PNG')) return 'png'
  if (text.startsWith('GIF8')) return 'gif'
  if (text.startsWith('RIFF') && text.slice(8, 12) === 'WEBP') return 'webp'
  if (text.slice(4, 8) === 'ftyp') return /avif|avis/.test(text.slice(8)) ? 'avif' : /hei[cxms]|hev[cxm]|mif1|msf1/.test(text.slice(8)) ? 'heic' : ''
  return ''
}
const open = (file) => new Promise((done, fail) => {
  const im = new Image(), url = URL.createObjectURL(file)
  im.onload = () => done({ im, url }); im.onerror = () => { URL.revokeObjectURL(url); fail(new Error('unreadable')) }
  im.src = url
})
/** Smaller when it is huge. The browser turns the picture upright while drawing, so its rotation is kept. */
async function prepare(file) {
  const kind = await kindOf(file)
  if (!kind) throw Object.assign(new Error(), { say: P.notPhoto(file.name) })
  let seen
  try { seen = await open(file) } catch {
    // This browser cannot show it. The server may still be able to, except for HEIC.
    if (kind === 'heic') throw Object.assign(new Error(), { say: P.heic(file.name) })
    if (file.size > LIMIT) throw Object.assign(new Error(), { say: P.tooLarge(file.name) })
    if (kind === 'avif') return { blob: file, url: null }
    throw Object.assign(new Error(), { say: P.notPhoto(file.name) })
  }
  const { im, url } = seen, w = im.naturalWidth, t = im.naturalHeight, by = Math.min(1, LONGEST / Math.max(w, t))
  if (kind !== 'heic' && by === 1 && file.size < HEAVY) return { blob: file, url, w, h: t }
  const c = document.createElement('canvas'); c.width = Math.round(w * by); c.height = Math.round(t * by)
  const g = c.getContext('2d', { alpha: false }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height)
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.88)), W = c.width, H = c.height
  c.width = c.height = 0
  if (!blob) { if (file.size > LIMIT || kind === 'heic') throw Object.assign(new Error(), { say: P.tooLarge(file.name) }); return { blob: file, url, w, h: t } }
  URL.revokeObjectURL(url)
  return { blob, url: URL.createObjectURL(blob), w: W, h: H }
}

/**
 * The photos of the form. photos: [Photo]. onChange() after every change that belongs to the product.
 * -> { el, value(), all(), pending(), failed(), settled(), error(text) }
 */
export function photoField({ photos = [], onChange }) {
  // one: { key, id, x, y, src, width, height, state: 'ready' | 'wait' | 'send' | 'fail', percent, file, url }
  const made = (p) => ({ key: uid('photo'), state: 'ready', id: p.id, x: p.x, y: p.y, src: p.small || p.url, large: p.url, width: p.width, height: p.height, photo: p })
  let all = photos.map(made)
  const eid = uid('photos-error'), hint = h('p', { class: 'hint' }), wrong = h('p', { class: 'wrong', id: eid, role: 'alert' }), live = h('p', { class: 'sr', role: 'status' })
  const grid = h('ul', { class: 'photos' })
  const pick = h('input', { type: 'file', accept: ACCEPT, multiple: true, class: 'sr', id: uid('pick'), 'aria-describedby': eid, onchange: () => { take([...pick.files]); pick.value = '' } })
  const cam = h('input', { type: 'file', accept: 'image/jpeg', capture: 'environment', class: 'sr', id: uid('cam'), onchange: () => { take([...cam.files]); cam.value = '' } })
  const pickText = h('span', {}), pickLabel = h('label', { class: 'pick', for: pick.id }, icon('photo', 28), pickText, h('span', { class: 'pick-drop' }, P.drop))
  const camLabel = h('label', { class: 'pick is-cam', for: cam.id }, icon('camera', 28), h('span', {}, P.take))
  const adders = h('li', { class: 'adders', 'data-still': true }, pick, pickLabel, cam, camLabel)
  const el = h('div', { class: 'photo-field' }, grid, wrong, hint, live)
  const waiting = new Set()
  const settle = () => { if (!all.some((o) => o.state === 'wait' || o.state === 'send')) { for (const f of waiting) f(); waiting.clear() } }
  const changed = () => { paint(); onChange(); settle() }

  function say(list) { fill(wrong, list.length > 0 && [icon('alert', 18), h('span', {}, list.map((t) => h('span', { class: 'line', dir: 'auto' }, t)))]) }
  async function take(files) {
    const notes = []
    const room = MOST - all.length
    if (files.length > room) { notes.push(P.full(MOST)); files = files.slice(0, Math.max(0, room)) }
    say(notes)
    const added = files.map((file) => ({ key: uid('photo'), state: 'wait', x: 50, y: 50, percent: 0, file }))
    all.push(...added); changed()
    // One after another: a phone has little memory and a slow line is not faster with several at once.
    for (const o of added) {
      try {
        const r = await prepare(o.file)
        Object.assign(o, { blob: r.blob, url: r.url, src: r.url, large: r.url, width: r.w, height: r.h, file: { name: o.file.name } })
      } catch (e) { all = all.filter((x) => x !== o); notes.push(e.say || P.notPhoto(o.file.name)); say(notes); changed(); continue }
      if (all.includes(o)) await send(o, notes)
    }
  }
  async function send(o, notes = []) {
    o.state = 'send'; o.percent = 0; paint()
    o.task = sendPhoto(o.blob, (p) => { o.percent = p; progress(o) })
    try {
      const p = await o.task.done
      Object.assign(o, { state: 'ready', id: p.id, photo: p, width: p.width, height: p.height, blob: null })
      live.textContent = P.photoN(all.indexOf(o) + 1, all.length)
    } catch (e) {
      if (!all.includes(o)) return
      if (e.status === 415 || e.status === 413 || e.status === 400) { all = all.filter((x) => x !== o); notes.push(e.status === 413 ? P.tooLarge(o.file.name) : e.message) } else { o.state = 'fail'; notes.push(P.photoFailed(o.file.name)) }
      say(notes)
    }
    changed()
  }
  const tileOf = (o) => grid.querySelector(`[data-id="${o.key}"]`)
  function progress(o) {
    const t = tileOf(o), bar = t?.querySelector('progress')
    if (!bar) return
    bar.value = o.percent; bar.setAttribute('aria-label', P.sendingLabel(o.percent)); t.querySelector('.tile-state span').textContent = P.sending(o.percent)
  }
  function tile(o, i) {
    const im = o.src && h('img', { src: o.src, alt: '', draggable: 'false' })
    if (im) im.style.objectPosition = `${o.x}% ${o.y}%`
    const state = o.state === 'ready' ? null : h('span', { class: `tile-state${o.state === 'fail' ? ' is-fail' : ''}` },
      o.state === 'fail' ? [icon('again', 24), h('span', {}, P.failed)] : [h('span', {}, o.state === 'wait' ? P.waiting : P.sending(o.percent)), h('progress', { max: 100, value: o.percent, 'aria-label': P.sendingLabel(o.percent) })])
    return h('li', { class: 'tile', data: { id: o.key } },
      h('button', { type: 'button', class: 'tile-btn', 'aria-label': o.state === 'fail' ? `${P.failed}. ${T.common.again}` : `${i ? '' : P.main + ', '}${P.adjustN(i + 1, all.length)}`, onclick: () => (o.state === 'fail' ? (say([]), send(o)) : adjust(o)) }, im, state),
      !i && o.state !== 'fail' && h('span', { class: 'tile-main', 'aria-hidden': 'true' }, P.main),
      o.state !== 'ready' && h('button', { type: 'button', class: 'round tile-x', 'data-still': true, 'aria-label': P.removePhoto, onclick: () => remove(o) }, icon('close', 18)))
  }
  function paint() {
    const focus = grid.contains(document.activeElement) && document.activeElement.closest('.tile')?.dataset.id
    fill(grid, all.map(tile), all.length < MOST && adders)
    el.classList.toggle('is-empty', !all.length)
    pickText.textContent = all.length ? P.pickMore : P.pick
    hint.textContent = all.length > 1 ? P.photosHint : all.length ? '' : P.photosEmpty
    if (focus) grid.querySelector(`[data-id="${focus}"] .tile-btn`)?.focus({ preventScroll: true })
  }
  function remove(o) {
    const at = all.indexOf(o); if (at < 0) return
    all.splice(at, 1); if (o.state !== 'ready') o.task?.stop(); changed()
    if (o.state === 'ready') toast(P.photoRemoved, { label: T.common.undo, action: () => { if (el.isConnected && all.length < MOST) { all.splice(Math.min(at, all.length), 0, o); changed() } } })
    ;(grid.querySelectorAll('.tile-btn')[Math.min(at, all.length - 1)] || pick).focus({ preventScroll: true })
  }

  /** One photo large in the frame of the store: drag it, or do something with it. */
  async function adjust(o) {
    const key = o.key
    await openDialog('sheet adjust', (close) => {
      const im = h('img', { src: o.large || o.src, alt: '', draggable: 'false' }), frame = h('div', { class: 'frame' }, im)
      const spare = () => { const r = frame.getBoundingClientRect(), by = Math.max(r.width / im.naturalWidth, r.height / im.naturalHeight); return [im.naturalWidth * by - r.width, im.naturalHeight * by - r.height] }
      const across = h('input', { type: 'range', min: 0, max: 100, step: 1, class: 'sr', 'aria-label': P.acrossLabel }), down = h('input', { type: 'range', min: 0, max: 100, step: 1, class: 'sr', 'aria-label': P.downLabel })
      const put = () => { im.style.objectPosition = `${o.x}% ${o.y}%`; across.value = o.x; down.value = o.y }
      const set = (x, y) => { const c = (v) => Math.round(Math.max(0, Math.min(100, v)) * 10) / 10; o.x = c(x); o.y = c(y); put() }
      across.addEventListener('input', () => set(+across.value, o.y)); down.addEventListener('input', () => set(o.x, +down.value))
      const tip = h('p', { class: 'hint' }, P.adjustHint)
      const ready = () => { const [x, y] = spare(); across.disabled = x < 2; down.disabled = y < 2; const fits = x < 2 && y < 2; tip.textContent = fits ? P.adjustFits : P.adjustHint; frame.classList.toggle('is-fixed', fits) }
      im.addEventListener('load', ready)
      let from = null
      frame.addEventListener('pointerdown', (e) => { if (e.button) return; frame.setPointerCapture(e.pointerId); from = { x: e.clientX, y: e.clientY, ox: o.x, oy: o.y, s: spare() } })
      frame.addEventListener('pointermove', (e) => { if (!from) return; const [sx, sy] = from.s; set(sx > 1 ? from.ox - ((e.clientX - from.x) / sx) * 100 : from.ox, sy > 1 ? from.oy - ((e.clientY - from.y) / sy) * 100 : from.oy) })
      for (const t of ['pointerup', 'pointercancel']) frame.addEventListener(t, () => { from = null })
      const acts = h('div', { class: 'adjust-do' }), title = h('h2', {}, P.adjust)
      const move = (to) => { all.splice(to, 0, ...all.splice(all.indexOf(o), 1)); paint(); buttons() }
      function buttons() {
        const i = all.indexOf(o)
        title.textContent = all.length > 1 ? P.photoN(i + 1, all.length) : P.adjust
        fill(acts, all.length > 1 && h('button', { type: 'button', class: 'tool', disabled: !i, onclick: () => move(0) }, icon('star', 20), i ? P.makeMain : P.isMain),
          all.length > 1 && h('button', { type: 'button', class: 'tool', disabled: !i, onclick: () => move(i - 1) }, icon('back', 20), P.earlier),
          all.length > 1 && h('button', { type: 'button', class: 'tool', disabled: i === all.length - 1, onclick: () => move(i + 1) }, icon('next', 20), P.later),
          h('button', { type: 'button', class: 'tool is-danger', onclick: () => { close(); remove(o) } }, icon('bin', 20), P.removePhoto))
      }
      put(); buttons()
      return [h('div', { class: 'sheet-top' }, title, h('button', { type: 'button', class: 'btn', autofocus: true, onclick: () => close() }, T.common.done)), h('div', { class: 'frame-box' }, across, down, frame), tip, acts]
    }, { label: P.adjust })
    changed()
    grid.querySelector(`[data-id="${key}"] .tile-btn`)?.focus({ preventScroll: true })
  }

  sortable(grid, { item: '.tile', onDrop: (ids) => { all.sort((a, b) => ids.indexOf(a.key) - ids.indexOf(b.key)); changed() } })
  paint()
  return {
    el, take, input: pick,
    value: () => all.filter((o) => o.id && o.state === 'ready').map((o) => ({ id: o.id, x: o.x, y: o.y })),
    /** For the draft: whole photos, so that they can be shown again. */
    keep: () => all.filter((o) => o.photo).map((o) => ({ ...o.photo, x: o.x, y: o.y })),
    set: (list) => { all = list.map(made); paint() },
    first: () => all[0],
    busy: () => all.some((o) => o.state === 'wait' || o.state === 'send'),
    failed: () => all.some((o) => o.state === 'fail'),
    settled: () => new Promise((r) => { waiting.add(r); settle() }),
    error: (t) => say(t ? [t] : []),
  }
}
