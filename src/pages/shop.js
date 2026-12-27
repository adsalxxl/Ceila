import { T } from '../texts.js'
import { $, $$ } from '../lib/shell.js'

const form = $('[data-filters]')
const shelf = $('[data-shelf]')
const empty = $('[data-empty]')
const items = $$('.item', shelf)
const own = $('[data-own]', shelf)

const fromUrl = () => {
  const q = new URLSearchParams(location.search)
  const kind = $(`[name="kind"][value="${CSS.escape(q.get('kind') || '')}"]`, form) || $('[name="kind"]', form)
  kind.checked = true
  if (form.tag) form.tag.value = $(`[name="tag"] [value="${CSS.escape(q.get('tag') || '')}"]`, form) ? q.get('tag') || '' : ''
  form.handmade.checked = q.has('handmade')
  form.customisable.checked = q.has('customisable')
  form.sort.value = ['low', 'high'].includes(q.get('sort')) ? q.get('sort') : ''
}
const show = () => {
  const kind = form.kind.value ?? '', tag = form.tag?.value
  const list = items.filter((i) => (!kind || i.dataset.kind === kind) && (!tag || i.dataset.tags.split(' ').includes(tag)) && (!form.handmade.checked || 'handmade' in i.dataset) && (!form.customisable.checked || 'customisable' in i.dataset))
  const by = form.sort.value
  if (by) list.sort((a, b) => (by === 'low' ? 1 : -1) * (a.dataset.price - b.dataset.price))
  shelf.replaceChildren(...list, own)
  // The card for her own piece takes what is left of the last row, whatever the number of columns.
  for (const c of [2, 3, 4]) own.style.setProperty(`--s${c}`, c - (list.length % c))
  shelf.dataset.n = list.length
  // A shop without a single piece shows the card for her own, not "nothing matches".
  shelf.hidden = !list.length && !!items.length
  empty.hidden = !shelf.hidden
  $('[data-count]').textContent = T.shop.count(list.length)
}
const toUrl = () => {
  const q = new URLSearchParams([...new FormData(form)].filter(([, v]) => v))
  history.replaceState(null, '', q.size ? `?${q}` : location.pathname)
}
form.addEventListener('change', () => { toUrl(); show() })
form.addEventListener('submit', (e) => e.preventDefault())
$('[data-reset]').addEventListener('click', () => { form.reset(); toUrl(); show(); $('[name="kind"]', form).focus() })
addEventListener('popstate', () => { fromUrl(); show() })
fromUrl()
document.documentElement.classList.remove('is-filtering')
show()
