// How many are left, where they are kept, what came and went: products on one side, beads, charms and letters on the other.
import { h, fill, icon } from '../dom.js'
import { T } from '../texts.js'
import { api, shop } from '../api.js'
import { toast, failed, field, picks, empty, openDialog } from '../ui.js'
import { readCount } from '../format.js'
import { whenText } from '../when.js'
import { fold } from '../shared/words.js'
import { picture } from './products.js'
import { partPicture } from '../strand.js'

const S = T.stock
const view = { tab: 'products', only: '', q: '', colour: '' }
export const showStock = (what) => Object.assign(view, { only: '', q: '' }, what)

const isPart = (r) => r.kind !== undefined
const nameOf = (r) => (r.letter ? S.letter(r.letter) : r.name) + (isPart(r) && r.colourName ? `, ${r.colourName}` : '')
const body = (r) => (isPart(r) ? { part: r.id } : { productId: r.id })
const state = (r) => (r.stock === null ? (r.out ? 'out' : '') : r.stock <= 0 ? 'out' : r.stock <= r.low ? 'low' : '')
const markOf = (r) => { const s = state(r); return s && h('span', { class: `mark is-${s}` }, s === 'low' ? S.low : r.stock < 0 ? S.missing(-r.stock) : S.out) }

export async function stockScreen({ query }) {
  let all = await api('GET', '/stock')
  // From an order or from Numbers: to the side where there is something to see.
  const want = query.get('only') || '', tab = query.get('tab')
  if (want || tab) showStock({ tab: tab || (all.products.some((r) => state(r) === want) ? 'products' : 'parts'), only: want })
  const live = h('p', { class: 'sr', role: 'status' }), list = h('div', { class: 'stock-list' })
  const find = (r) => (isPart(r) ? all.parts : all.products).find((x) => x.id === r.id)
  const put = (r, now) => { const l = isPart(r) ? all.parts : all.products, i = l.findIndex((x) => x.id === r.id); if (i >= 0) l[i] = { ...l[i], ...now } }
  let counting = null // the row whose number is being typed, or 'letters'

  /* Quick taps on plus and minus go out together, and what is shown is right at once. */
  const waiting = new Map()
  function tap(r, by) {
    const k = JSON.stringify(body(r)), w = waiting.get(k) || { by: 0, was: find(r).stock, row: r }
    if (!isPart(r) && find(r).stock + by < 0) return
    clearTimeout(w.timer); w.by += by; waiting.set(k, w); put(r, { stock: find(r).stock + by, out: false }); repaint(r)
    live.textContent = S.nowLeft(nameOf(r), find(r).stock)
    w.timer = setTimeout(() => send(k), 700)
  }
  async function send(k) {
    const w = waiting.get(k)
    if (!w) return
    clearTimeout(w.timer); waiting.delete(k)
    if (!w.by) return
    try { const now = await api('POST', '/stock', { ...body(w.row), change: w.by, why: w.by > 0 ? 'came' : 'counted' }); shop.products = null; if (!waiting.has(k)) { put(w.row, now); repaint(w.row) } toast(S.nowLeft(nameOf(w.row), now.stock), { label: T.common.undo, action: () => write(w.row, { change: -w.by, why: 'counted' }, T.common.undone) }) } catch (e) { put(w.row, { stock: find(w.row).stock - w.by }); repaint(w.row); failed(e) }
  }
  const flush = () => Promise.all([...waiting.keys()].map(send))
  /** One change that is said and can be taken back. */
  async function write(r, change, said, undo) {
    try { const now = await api('POST', '/stock', { ...body(r), ...change }); put(r, now); shop.products = null; paint(); if (said) toast(said, undo && { label: T.common.undo, action: () => write(r, undo, T.common.undone) }); return now } catch (e) { failed(e); return null }
  }
  const setCount = (r, n) => write(r, { count: n, why: 'counted' }, n === null ? S.stopped(nameOf(r)) : S.nowLeft(nameOf(r), n), { count: find(r).stock, why: 'counted' })

  /** Minus, the number, plus; or one button while it is not counted. A tap on the number lets her type it. */
  function counter(r) {
    const name = nameOf(r)
    if (counting === r.id) {
      const input = h('input', { type: 'text', inputmode: 'numeric', dir: 'ltr', maxlength: 5, autocomplete: 'off', enterkeyhint: 'done', class: 'count-input', 'aria-label': S.howMany(name), value: r.stock === null ? '' : String(Math.max(0, r.stock)) })
      let over = false
      const end = (keep) => {
        if (over) return
        const n = readCount(input.value)
        if (keep && Number.isNaN(n)) { input.setAttribute('aria-invalid', 'true'); live.textContent = S.wrong; toast(S.wrong, { error: true }); return input.focus() }
        over = true; counting = null; repaint(r)
        if (keep && n !== null && n !== r.stock) setCount(r, n)
      }
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); end(true); focusOn(r) } if (e.key === 'Escape') { end(false); focusOn(r) } })
      input.addEventListener('blur', () => end(true))
      return h('span', { class: 'counter is-typing-number' }, input, h('button', { class: 'round is-ok', type: 'button', 'aria-label': S.keep, onpointerdown: (e) => e.preventDefault(), onclick: () => end(true) }, icon('check', 22)))
    }
    const type = () => { flush(); counting = r.id; repaint(r); const i = list.querySelector('.count-input'); i?.focus(); i?.select() }
    if (r.stock === null) return h('span', { class: 'counter' }, h('button', { class: 'tool do-count', type: 'button', 'aria-label': S.countThis(name), onclick: type }, S.count))
    return h('span', { class: 'counter' }, h('button', { class: 'round', type: 'button', disabled: r.stock <= 0 && !isPart(r), 'aria-label': S.less(name), data: { key: 'less' }, onclick: () => tap(r, -1) }, icon('minus', 20)),
      h('button', { class: `count-now is-${state(r) || 'fine'}`, type: 'button', 'aria-label': S.change(name, r.stock), data: { key: 'number' }, onclick: type }, String(r.stock)),
      h('button', { class: 'round', type: 'button', 'aria-label': S.more(name), data: { key: 'more' }, onclick: () => tap(r, 1) }, icon('plus', 20)))
  }
  const focusOn = (r) => list.querySelector(`[data-id="${CSS.escape(String(r.id))}"] :is(.count-now, .do-count)`)?.focus({ preventScroll: true })

  const row = (r) => h('li', { class: 'row is-stock', data: { id: r.id } }, isPart(r) ? partPicture(r) : picture({ photos: r.photo ? [r.photo] : [] }),
    h('span', { class: 'row-text' }, h('button', { class: 'row-name', type: 'button', dir: 'auto', onclick: () => item(find(r)) }, r.name), h('span', { class: 'row-sub' }, isPart(r) && h('span', {}, r.colourName), r.keptIn && h('span', { class: 'kept', dir: 'auto' }, r.keptIn), markOf(r))),
    counter(r))
  const cell = (r) => h('li', { data: { id: r.id } }, counting === 'letters'
    ? h('label', { class: 'cell is-input' }, h('span', { class: 'cell-letter' }, r.letter), h('input', { type: 'text', inputmode: 'numeric', dir: 'ltr', maxlength: 5, autocomplete: 'off', enterkeyhint: 'next', 'aria-label': S.howMany(nameOf(r)), value: r.stock === null ? '' : String(Math.max(0, r.stock)), data: { part: r.id }, onfocus: (e) => e.target.select() }))
    : h('button', { class: `cell is-${state(r) || (r.stock === null ? 'none' : 'fine')}`, type: 'button', 'aria-label': r.stock === null ? S.notCounted(nameOf(r)) : S.nowLeft(nameOf(r), r.stock), onclick: () => item(find(r)) }, h('span', { class: 'cell-letter', 'aria-hidden': 'true' }, r.letter), h('span', { class: 'cell-n', 'aria-hidden': 'true' }, r.stock === null ? '–' : String(r.stock))))
  function repaint(r) {
    const old = list.querySelector(`[data-id="${CSS.escape(String(r.id))}"]`), now = find(r)
    if (!old || old.querySelector('.cell')) return paint()
    const key = old.contains(document.activeElement) && document.activeElement.dataset.key, el = row(now)
    old.replaceWith(el)
    if (key) { const b = el.querySelector(`[data-key="${key}"]`); (b?.disabled ? el.querySelector('[data-key=more]') : b)?.focus({ preventScroll: true }) }
  }

  /* Everything about one thing: how many, where, when to warn, what happened */
  async function item(r) {
    await flush(); r = find(r)
    const near = isPart(r) ? { stock: r.stock, name: nameOf(r) } : r
    const did = await openDialog('sheet stock-item', (close) => {
      const count = field({ label: S.left, hint: r.stock === null ? S.leftHint : '', value: r.stock === null ? '' : String(r.stock), latin: true, inputmode: 'numeric', max: 6, autocomplete: 'off', cls: 'is-count' })
      const kept = field({ label: S.kept, hint: S.keptHint, value: r.keptIn || '', max: 60, autocomplete: 'off' })
      const low = field({ label: S.warn, value: String(r.low ?? 2), latin: true, inputmode: 'numeric', max: 5, autocomplete: 'off', cls: 'is-count' })
      const why = picks({ label: S.why, options: [['counted', S.whys.counted], ['came', S.whys.came], ['sold', S.whys.sold], ['broken', S.whys.broken]], value: 'counted' }), whyRow = h('div', { class: 'field-row', hidden: true }, h('span', { class: 'label' }, S.why), why.el)
      const read = () => (/^-\d{1,5}$/.test(count.value.trim()) && Number(count.value) === r.stock ? r.stock : readCount(count.value))
      count.input.addEventListener('input', () => { const n = read(); whyRow.hidden = r.stock === null || n === null || Number.isNaN(n) || n === r.stock })
      const note = h('p', { class: 'form-note is-error', role: 'alert' })
      const past = h('div', { class: 'stock-past' }, h('p', { class: 'hint' }, T.common.loading))
      const loadPast = async (before) => {
        try {
          const g = await api('GET', `/stock/history?${new URLSearchParams({ ...(isPart(r) ? { part: r.id } : { productId: r.id }), ...(before ? { before } : {}) })}`)
          const lines = g.entries.map((e) => h('li', {}, h('span', { class: 'past-by' }, e.change > 0 ? `+${e.change}` : e.change < 0 ? `−${-e.change}` : '='), h('span', {}, e.order ? h('a', { href: `#/orders/${e.order}`, onclick: () => close() }, S.whys[e.why] || e.why || S.whys.order, ` ${e.order}`) : S.whys[e.why] || e.why || S.whys.counted, h('small', {}, whenText(e.at))), h('span', { class: 'past-after' }, e.after === null ? '–' : String(e.after))))
          if (!before) fill(past, g.entries.length ? h('ol', {}, lines) : h('p', { class: 'hint' }, S.noPast)); else { past.querySelector('button')?.remove(); past.querySelector('ol').append(...lines) }
          if (g.more) past.append(h('button', { class: 'tool', type: 'button', onclick: () => loadPast(g.entries.at(-1).id ?? g.entries.at(-1).at) }, S.older))
        } catch { if (!before) fill(past, h('p', { class: 'hint' }, S.noLine)) }
      }
      loadPast()
      let busy = false
      return [h('div', { class: 'sheet-top' }, h('div', { class: 'stock-head' }, isPart(r) ? partPicture(r) : picture({ photos: r.photo ? [r.photo] : [] }), h('h2', { dir: 'auto' }, near.name)), h('button', { class: 'round', type: 'button', 'aria-label': T.common.close, onclick: () => close() }, icon('close'))),
        h('form', { novalidate: true, onsubmit: async (e) => {
          e.preventDefault()
          if (busy) return
          const n = read(), l = readCount(low.value)
          count.error(Number.isNaN(n) ? S.wrong : ''); low.error(l === null || Number.isNaN(l) ? S.wrong : '')
          if (Number.isNaN(n)) return count.input.focus()
          if (l === null || Number.isNaN(l)) return low.input.focus()
          busy = true
          try {
            const change = { keptIn: kept.value.trim(), low: l, ...(n !== null && n !== r.stock ? (r.stock === null || why.value === 'counted' ? { count: n, why: 'counted' } : { change: n - r.stock, why: why.value }) : {}) }
            put(r, await api('POST', '/stock', { ...body(r), ...change })); shop.products = null; close('saved')
          } catch (x) { fill(note, icon('alert', 20), h('span', {}, x.code === 'offline' ? T.errors.offline : Object.values(x.fields || {})[0] || x.message)) }
          busy = false
        } }, h('div', { class: 'stock-pair' }, count.el, low.el), whyRow, kept.el, note, h('button', { class: 'btn is-wide', type: 'submit' }, T.common.save)),
        h('h3', {}, S.past), past, r.stock !== null && h('button', { class: 'link', type: 'button', onclick: () => close('stop') }, S.stop)]
    }, { label: near.name })
    if (did === 'saved') { paint(); toast(T.common.saved) } else if (did === 'stop') setCount(r, null)
  }

  async function saveLetters() {
    const inputs = [...list.querySelectorAll('.cell input')], todo = []
    for (const i of inputs) { const r = all.parts.find((p) => p.id === i.dataset.part), n = readCount(i.value); if (Number.isNaN(n)) { i.setAttribute('aria-invalid', 'true'); toast(S.wrong, { error: true }); return i.focus() } if (n !== r.stock && !(n === 0 && r.stock < 0)) todo.push([r, n]) }
    // One after the other: what has arrived stays, the rest is still in its field.
    for (const [r, n] of todo) try { put(r, await api('POST', '/stock', { part: r.id, count: n, why: 'counted' })) } catch (e) { return failed(e) }
    counting = null; paint(); if (todo.length) toast(S.lettersSaved(todo.length))
  }

  const tabs = picks({ label: S.title, options: [['products', S.products], ['parts', S.parts]], value: view.tab, cls: 'is-tabs', onchange: (t) => { flush(); counting = null; Object.assign(view, { tab: t, only: '', q: '' }); search.value = ''; paint() } })
  const only = picks({ label: T.orders.show, options: [], value: view.only, onchange: (v) => { view.only = v; paint() } })
  const search = h('input', { type: 'search', class: 'search', placeholder: T.products.search, 'aria-label': T.products.search, autocomplete: 'off', enterkeyhint: 'search', dir: 'auto', value: view.q, oninput: () => { view.q = search.value; paint() } })
  const searchBox = h('div', { class: 'search-box' }, icon('search', 20), search), intro = h('p', { class: 'lead' })
  function paint() {
    const parts = view.tab === 'parts', rows = parts ? all.parts : all.products, has = (s) => rows.filter((r) => state(r) === s).length
    if (view.only && !has(view.only)) view.only = ''
    only.set([['', S.all], ['low', S.low, has('low')], ['out', S.out, has('out')]], view.only)
    only.el.hidden = counting === 'letters' || !rows.length; searchBox.hidden = parts || rows.length < 8
    intro.textContent = rows.some((r) => r.stock !== null) ? '' : parts ? S.startParts : S.start; intro.hidden = !intro.textContent || !rows.length
    const words = fold(view.q).split(/\s+/).filter(Boolean)
    const shown = rows.filter((r) => (!view.only || state(r) === view.only) && (parts || words.every((w) => fold(r.name + ' ' + (r.keptIn || '')).includes(w))))
    if (!parts) return fill(list, shown.length ? h('ul', { class: 'rows' }, shown.map(row)) : rows.length ? empty({ title: T.products.noMatch, text: T.products.noMatchText }) : empty({ title: T.products.none, text: S.none, action: h('a', { class: 'btn', href: '#/products/new' }, icon('plus', 22), T.products.add) }))
    const letters = shown.filter((r) => r.kind === 'letter'), colours = [...new Map(all.parts.filter((r) => r.kind === 'letter').map((r) => [r.colour, r.colourName]))]
    if (!colours.some(([c]) => c === view.colour)) view.colour = colours[0]?.[0]
    const typing = counting === 'letters'
    const group = (kind, title) => { const l = shown.filter((r) => r.kind === kind); return l.length > 0 && !typing && h('section', {}, h('h2', {}, title), h('ul', { class: 'rows' }, l.map(row))) }
    fill(list, group('bead', T.beads.bead), group('charm', T.beads.charm), letters.length > 0 && h('section', { class: 'letters-box' },
      h('div', { class: 'letters-head' }, h('h2', {}, T.beads.letter), !typing && h('button', { class: 'tool', type: 'button', onclick: () => { counting = 'letters'; paint(); list.querySelector('.cell input')?.focus() } }, S.countLetters)),
      picks({ label: S.colour, options: colours, value: view.colour, onchange: async (c) => { if (typing) await saveLetters(); view.colour = c; paint() } }).el,
      typing && h('p', { class: 'hint' }, S.lettersHint),
      h('ul', { class: 'cells' }, letters.filter((r) => r.colour === view.colour).map(cell)),
      typing && h('div', { class: 'letters-do' }, h('button', { class: 'btn is-quiet', type: 'button', onclick: () => { counting = null; paint() } }, T.common.cancel), h('button', { class: 'btn', type: 'button', onclick: saveLetters }, T.common.save))))
  }
  list.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.matches('.cell input')) return
    e.preventDefault(); const l = [...list.querySelectorAll('.cell input')], next = l[l.indexOf(e.target) + 1]; if (next) next.focus(); else saveLetters()
  })
  paint()
  return { title: S.title, node: h('div', { class: 'list-screen is-stock-screen' }, h('div', { class: 'head-line' }, h('h1', {}, S.title)), tabs.el, h('div', { class: 'tools is-stock' }, searchBox, only.el), intro, list, live), leave: () => { flush() } }
}
