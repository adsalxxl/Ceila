// Tags and categories: add, rename, delete, and the order of the categories.
import { h, fill, icon, uid } from '../dom.js'
import { T } from '../texts.js'
import { api, shop, load } from '../api.js'
import { toast, failed, ask, menu, sortable } from '../ui.js'
import { same } from '../format.js'
import { showOnly } from './products.js'

const G = T.tags

export async function tagsScreen() {
  await load('tags', 'categories')
  let editing = null // `${kind}-${id}`
  const lists = { tags: h('ul', { class: 'lines' }), categories: h('ul', { class: 'lines' }) }
  const live = h('p', { class: 'sr', role: 'status' })

  function adder(kind, label) {
    const id = uid('add'), input = h('input', { id, type: 'text', maxlength: 40, dir: 'auto', autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'done', 'aria-describedby': `${id}-e` }), wrong = h('p', { class: 'wrong', id: `${id}-e`, role: 'alert' })
    const say = (t) => { fill(wrong, t && [icon('alert', 18), h('span', { dir: 'auto' }, t)]); if (t) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid') }
    input.addEventListener('input', () => say(''))
    return h('form', { class: 'adder', novalidate: true, onsubmit: async (e) => {
      e.preventDefault()
      const name = input.value.trim()
      if (!name) { say(G.need); return input.focus() }
      if (shop[kind].some((t) => same(t.name, name))) { say(G.exists(name)); return input.select() }
      try { await api('POST', `/${kind}`, { name }); await load(kind); input.value = ''; paint(kind); toast(G.added(name)); input.focus() } catch (x) { say(x.code === 'offline' ? T.errors.offlineAction : x.fields?.name || x.message) }
    } }, h('label', { for: id }, label), h('div', { class: 'adder-line' }, input, h('button', { class: 'btn is-quiet', type: 'submit' }, icon('plus', 20), T.common.add)), wrong)
  }

  async function remove(kind, t) {
    if (kind === 'categories' && t.count) { if (await ask({ title: G.inUse(t.name), text: G.inUseText(t.count), yes: G.inUseShow })) showOnly({ category: t.id }); return }
    const tag = kind === 'tags'
    if (!(await ask({ title: tag ? G.askTag(t.name) : G.askCategory(t.name), text: tag ? G.askTagText(t.count) : G.askCategoryText, yes: tag ? G.askTagYes : G.askCategoryYes, danger: true }))) return
    try { await api('DELETE', `/${kind}/${t.id}`); await load(kind); paint(kind); toast(tag ? G.tagDeleted(t.name) : G.categoryDeleted(t.name)) } catch (e) {
      failed(e); await load(kind).then(() => paint(kind), () => {})
    }
  }
  const show = (kind, id, sel) => lists[kind].querySelector(`[data-id="${id}"] ${sel}`)?.focus({ preventScroll: true })

  function renamer(kind, t) {
    const input = h('input', { type: 'text', maxlength: 40, dir: 'auto', value: t.name, autocomplete: 'off', enterkeyhint: 'done', 'aria-label': G.renameLabel(t.name) }), wrong = h('p', { class: 'wrong', role: 'alert' })
    const stop = () => { editing = null; paint(kind); show(kind, t.id, '.do-rename') }
    const say = (x) => { fill(wrong, icon('alert', 18), h('span', { dir: 'auto' }, x)); input.setAttribute('aria-invalid', 'true'); input.focus() }
    input.addEventListener('keydown', (e) => { if (e.key === 'Escape') stop() })
    return h('form', { class: 'renamer', novalidate: true, onsubmit: async (e) => {
      e.preventDefault()
      const name = input.value.trim()
      if (!name) return say(G.need)
      if (name === t.name) return stop()
      if (shop[kind].some((x) => x !== t && same(x.name, name))) return say(G.exists(name))
      try { await api('PATCH', `/${kind}/${t.id}`, { name }); await load(kind); stop(); toast(G.renamed(name)) } catch (x) { say(x.code === 'offline' ? T.errors.offline : x.fields?.name || x.message) }
    } }, input, h('div', { class: 'renamer-do' }, h('button', { class: 'btn', type: 'submit' }, T.common.save), h('button', { class: 'btn is-quiet', type: 'button', onclick: stop }, T.common.cancel)), wrong)
  }
  const saveOrder = async (ids) => {
    const old = shop.categories
    shop.categories = ids.map((id) => old.find((c) => c.id === id)); paint('categories')
    try { await api('PUT', '/categories/order', { ids }) } catch (e) { if (e.status === 409 || e.status === 400) { await load('categories').catch(() => {}); toast(T.errors.changed, { error: true }) } else { shop.categories = old; failed(e) } paint('categories') }
  }
  const shift = (t, by) => {
    const ids = shop.categories.map((c) => c.id), i = ids.indexOf(t.id)
    ids.splice(i + by, 0, ...ids.splice(i, 1)); saveOrder(ids)
    const same = lists.categories.querySelector(`[data-id="${t.id}"] [data-by="${by}"]`); (!same.checkVisibility() ? lists.categories.querySelector(`[data-id="${t.id}"] .do-more`) : same.disabled ? lists.categories.querySelector(`[data-id="${t.id}"] [data-by="${-by}"]`) : same).focus({ preventScroll: true })
    live.textContent = T.common.movedTo(t.name, i + by + 1, ids.length)
  }

  function rename(kind, t) {
    const was = editing
    editing = `${kind}-${t.id}`; paint(kind); if (was && !was.startsWith(kind)) paint(kind === 'tags' ? 'categories' : 'tags')
    const f = lists[kind].querySelector('.renamer input'); f.focus(); f.select()
  }
  /** On a phone there is no room for four buttons beside a name. */
  async function more(t, i, near) {
    const did = await menu(G.moreFor(t.name), h('div', { class: 'menu-head' }, h('b', { dir: 'auto' }, t.name)), [
      { id: 'rename', icon: 'pen', text: T.common.rename }, i > 0 && { id: 'up', icon: 'up', text: G.up }, i < shop.categories.length - 1 && { id: 'down', icon: 'down', text: G.down },
      !t.locked && { id: 'delete', icon: 'bin', text: T.common.delete, danger: true }], near)
    if (did === 'rename') rename('categories', t)
    if (did === 'up') shift(t, -1)
    if (did === 'down') shift(t, 1)
    if (did === 'delete') remove('categories', t)
  }

  function paint(kind) {
    const all = shop[kind], cat = kind === 'categories'
    fill(lists[kind], all.map((t, i) => (editing === `${kind}-${t.id}` ? h('li', { class: 'line is-editing', data: { id: t.id } }, renamer(kind, t))
      : h('li', { class: `line${cat ? ' is-cat' : ''}`, data: { id: t.id } },
        cat && h('span', { class: 'grip' }, icon('grip')),
        h('span', { class: 'line-text' }, h('span', {}, h('b', { dir: 'auto' }, t.name), t.locked && h('span', { class: 'lock' }, icon('lock', 17), h('span', { class: 'sr' }, G.locked))), t.count ? h('button', { class: 'line-count', type: 'button', 'aria-label': G.seeThese(t.count, t.name), onclick: () => showOnly(cat ? { category: t.id } : { tag: String(t.id) }) }, T.common.products(t.count)) : h('span', { class: 'line-count is-none' }, G.none)),
        h('span', { class: 'line-do' },
          cat && h('button', { class: 'round do-more', type: 'button', 'aria-label': G.moreFor(t.name), 'aria-haspopup': 'dialog', onclick: (e) => more(t, i, e.currentTarget) }, icon('more')),
          cat && h('span', { class: 'updown' }, h('button', { class: 'round', type: 'button', data: { by: -1 }, disabled: !i, 'aria-label': T.common.up(t.name), onclick: () => shift(t, -1) }, icon('up', 22)), h('button', { class: 'round', type: 'button', data: { by: 1 }, disabled: i === all.length - 1, 'aria-label': T.common.down(t.name), onclick: () => shift(t, 1) }, icon('down', 22))),
          h('button', { class: 'round do-rename', type: 'button', 'aria-label': G.renameThis(t.name), onclick: () => rename(kind, t) }, icon('pen', 22)),
          t.locked ? h('span', { class: 'round is-blank', 'aria-hidden': 'true' }) : h('button', { class: 'round do-delete', type: 'button', 'aria-label': G.deleteThis(t.name), onclick: () => remove(kind, t) }, icon('bin', 22)))))))
    if (!cat && !all.length) fill(lists.tags, h('li', { class: 'line-none' }, G.noTags))
  }
  paint('tags'); paint('categories')
  sortable(lists.categories, { item: '.line', handle: '.grip', onDrop: saveOrder })

  const node = h('div', { class: 'two' }, h('h1', {}, G.title),
    h('section', {}, h('h2', {}, G.tags), h('p', { class: 'lead' }, G.tagsText), adder('tags', G.newTag), lists.tags),
    h('section', {}, h('h2', {}, G.categories), h('p', { class: 'lead' }, G.categoriesText), adder('categories', G.newCategory), lists.categories, h('p', { class: 'hint lock-note' }, icon('lock', 18), G.lockedNote)), live)
  return { title: G.title, node, back: '#/more', backText: T.nav.more }
}
