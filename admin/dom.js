// Small helpers to build the page. Text always goes in as text, never as HTML.
import { FROM, UNTIL } from './texts.js'

const SVG = 'http://www.w3.org/2000/svg'

export function h(tag, props, ...kids) {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props || {})) {
    if (k.startsWith('aria-') && typeof v === 'boolean') { el.setAttribute(k, v); continue }
    if (v === undefined || v === null || v === false) continue
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
    else if (k === 'data') Object.assign(el.dataset, v)
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'open' || k === 'hidden') el[k] = v
    else el.setAttribute(k, v === true ? '' : typeof v === 'string' ? v.replaceAll(FROM, '').replaceAll(UNTIL, '') : v)
  }
  add(el, kids)
  return el
}
export function add(el, kids) {
  for (const k of [kids].flat(4)) if (k !== undefined && k !== null && k !== false && k !== '') el.append(...(k instanceof Node ? [k] : words(String(k))))
  return el
}
/** Names marked in texts.js stand in <bdi>. */
const words = (s) => s.split(FROM).flatMap((part, i) => {
  if (!i) return part ? [part] : []
  const [name, rest] = part.split(UNTIL), b = document.createElement('bdi')
  b.textContent = name
  return rest ? [b, rest] : [b]
})
export const fill = (el, ...kids) => { el.replaceChildren(); return add(el, kids) }

// One family of icons, drawn like those of the store: 24 px, one stroke.
const ICONS = {
  products: 'M4 4h6.500v9.500H4zM13.500 4H20v9.500h-6.500zM4 17h6.500M4 20h4M13.500 17H20M13.500 20h4',
  bag: 'M4.500 9.500h15l-1.200 11H5.700zM8 12V8a4 4 0 0 1 8 0v4',
  tag: 'M3.500 11.500V4.500a1 1 0 0 1 1-1h7l9 9-8 8zM8 8h.01',
  shop: 'M4 10v9.500h16V10M3 9.500 5 4h14l2 5.500a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM10 19.500V15h4v4.500',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  plus: 'M12 5v14M5 12h14',
  search: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500l5 5',
  close: 'm5.500 5.500 13 13m0-13-13 13',
  back: 'm14.500 5-7 7 7 7',
  next: 'm9.500 5 7 7-7 7',
  up: 'm5 14.500 7-7 7 7',
  down: 'm5 9.500 7 7 7-7',
  top: 'M5 4.500h14M12 20V9m-5.500 5.500L12 9l5.500 5.500',
  grip: 'M4.500 9h15M4.500 15h15',
  order: 'M8 4v16m0 0-4-4m4 4 4-4M16 20V4m0 0-4 4m4-4 4 4',
  out: 'M9 5H5v14h14v-4M13 4.500h6.500V11M19.500 4.500 11 13',
  eye: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  hidden: 'M4 4l16 16M9.500 6a9.600 9.600 0 0 1 2.500-.5c6 0 9.500 6.500 9.500 6.500a17 17 0 0 1-2.700 3.400M6.200 7.900A16 16 0 0 0 2.500 12S6 18.500 12 18.500c1.500 0 2.900-.4 4.100-1',
  sold: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM6 18 18 6',
  copy: 'M8.500 8.500h11v12h-11zM15.500 8.500v-5h-11v12h4',
  pen: 'M4 20l1-4.500L16 4.500l3.500 3.500-11 11zM13.500 7l3.500 3.500',
  bin: 'M4 6.500h16M9 6.500v-3h6v3M6 6.500l1 14h10l1-14M10 10.500v6M14 10.500v6',
  camera: 'M3.500 7.500h4l1.500-3h6l1.500 3h4v12h-17zM12 10a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z',
  photo: 'M3.500 4.500h17v15h-17zM3.500 16l5-5 4.500 4.500 2.500-2.500 5 5M15.500 9h.01',
  alert: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM12 8v4.500M12 16h.01',
  check: 'm5 12.500 4.500 4.500L19 7.500',
  star: 'M12 3.800l2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z',
  again: 'M19.500 12a7.500 7.500 0 1 1-2.300-5.400M19.500 3.500v4h-4',
  bead: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM1.500 12H5M19 12h3.500',
  person: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.500 20.500c.5-4 3.500-6 7.500-6s7 2 7.500 6',
  lock: 'M6 10.500h12v10H6zM8.500 10.500V7.500a3.500 3.500 0 0 1 7 0v3',
  orders: 'M6 3.500h12v17l-3-2-3 2-3-2-3 2zM9 8.500h6M9 12.500h6',
  stock: 'M3.500 8 12 3.500 20.500 8v9L12 21.500 3.500 17zM3.500 8 12 12.500 20.500 8M12 12.500v9M7.800 5.700l8.500 4.500',
  numbers: 'M4 20.500h16M6.500 20.500v-6M12 20.500V9M17.500 20.500v-16',
  news: 'M4 10v4.500h3.500l8.500 4V6L7.500 10zM19 9.800a3.500 3.500 0 0 1 0 4.900M8 14.500l1.300 5.500h2.400L10.300 15.500',
  coupon: 'M3.500 6h17v4a2 2 0 0 0 0 4v4h-17v-4a2 2 0 0 0 0-4zM14 6v2M14 11v2M14 16v2',
  house: 'M3.500 11.500 12 4l8.500 7.500M6 9.500v10.500h12V9.500M10 20v-5.500h4V20',
  sale: 'M3.500 11.500V4.500a1 1 0 0 1 1-1h7l9 9-8 8zM8 8h.01M9.500 14l4.500-4.500',
  mail: 'M3.500 6h17v12.500h-17zM4 6.500l8 6.500 8-6.500',
  link: 'M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1',
  phone: 'M7.500 3.500 10 8 7.800 9.800a13 13 0 0 0 6.400 6.400L16 14l4.500 2.500v3a1 1 0 0 1-1 1C11 20.500 3.500 13 3.500 4.500a1 1 0 0 1 1-1z',
  whatsapp: 'M4 20l1.200-4A8.200 8.200 0 1 1 8.300 19zM9 8.500c-.8 2.800 3.700 7.300 6.500 6.500l.6-1.700-2-1-1 .9c-1-.4-1.900-1.300-2.300-2.300l.9-1-1-2z',
  minus: 'M5 12h14',
  print: 'M7 8.500v-5h10v5M7 17H4V8.500h16V17h-3M7 14h10v6.500H7z',
  clock: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM12 7.500V12l3 2',
  spark: 'M12 3.500 13.800 10.200 20.500 12 13.800 13.800 12 20.500 10.200 13.800 3.500 12 10.200 10.200z',
  grid: 'M4 4h6.500v6.500H4zM13.500 4H20v6.500h-6.500zM4 13.500h6.500V20H4zM13.500 13.500H20V20h-6.500z',
  leave: 'M10 4H4.500v16H10M9.500 12h11m0 0-4-4m4 4-4 4',
}
export function icon(name, size = 24) {
  const s = document.createElementNS(SVG, 'svg'), p = document.createElementNS(SVG, 'path')
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': name === 'more' ? 3 : 1.75, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: `i i-${name}` })) s.setAttribute(k, v)
  p.setAttribute('d', ICONS[name])
  s.append(p)
  return s
}
export function filled(d, box, cls, size) {
  const s = document.createElementNS(SVG, 'svg')
  for (const [k, v] of Object.entries({ viewBox: box, fill: 'currentColor', 'fill-rule': 'evenodd', 'aria-hidden': 'true', class: cls, ...(size ? { width: size, height: size } : {}) })) s.setAttribute(k, v)
  for (const one of [d].flat()) { const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', one); s.append(p) }
  return s
}
let n = 0
export const uid = (p = 'f') => `${p}-${++n}`
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export const wide = () => matchMedia('(min-width: 900px)').matches
