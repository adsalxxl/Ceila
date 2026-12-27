// The rest: a short list of places, deleted products, the account.
import { h, fill, icon } from '../dom.js'
import { T } from '../texts.js'
import { api, shop, load, keep } from '../api.js'
import { toast, failed, field, empty, showErrors } from '../ui.js'
import { signOut, setGuard } from '../main.js'
import { picture } from './products.js'

const D = T.deleted, A = T.account, M = T.more

export async function moreScreen() {
  const place = (href, i, title, text) => h('li', {}, h('a', { class: 'place', href }, icon(i), h('span', {}, h('b', {}, title), h('small', {}, text)), icon('next', 20)))
  return { title: M.title, node: h('div', { class: 'narrow' }, h('h1', {}, M.title),
    h('ul', { class: 'places' }, place('#/beads', 'bead', M.beads, M.beadsText), place('#/deleted', 'bin', M.deleted, M.deletedText), place('#/account', 'person', M.account, M.accountText)),
    h('button', { class: 'tool', type: 'button', onclick: () => signOut().catch(failed) }, icon('leave', 20), A.out)) }
}

export async function deletedScreen() {
  await load('products')
  const list = h('ul', { class: 'rows' }), none = h('div')
  const days = (p) => Math.ceil((new Date(p.deletedAt).getTime() + 30 * 864e5 - Date.now()) / 864e5)
  const paint = () => {
    fill(list, shop.deleted.map((p) => h('li', { class: 'row is-gone' }, picture(p), h('span', { class: 'row-text' }, h('b', { dir: 'auto' }, p.name), h('span', { class: 'row-sub' }, D.days(days(p)))),
      h('button', { class: 'btn is-soft', type: 'button', 'aria-label': D.backThis(p.name), onclick: async () => {
        try { const b = await api('POST', `/products/${p.id}/restore`); keep(b); paint(); toast(D.isBack(b.name), { label: D.show, action: async () => { try { keep(await api('PATCH', `/products/${b.id}`, { hidden: false })); toast(T.products.isShown(b.name)) } catch (e) { failed(e) } } }) } catch (e) { failed(e) }
      } }, D.back))))
    list.hidden = !shop.deleted.length
    fill(none, !shop.deleted.length && empty({ title: D.none, text: D.noneText }))
  }
  paint()
  return { title: D.title, back: '#/more', backText: T.nav.more, node: h('div', { class: 'narrow' }, h('h1', {}, D.title), shop.deleted.length > 0 && h('p', { class: 'lead' }, D.text), list, none) }
}

export async function accountScreen() {
  const current = field({ label: A.current, type: 'password', autocomplete: 'current-password', dir: 'ltr' }), next = field({ label: A.next, hint: A.nextHint, type: 'password', autocomplete: 'new-password', dir: 'ltr' })
  const show = h('button', { class: 'show', type: 'button', 'aria-label': T.signIn.showPassword, 'aria-pressed': 'false', onclick: () => { const on = next.input.type === 'password'; next.input.type = on ? 'text' : 'password'; show.textContent = on ? T.signIn.hide : T.signIn.show; show.setAttribute('aria-pressed', on) } }, T.signIn.show)
  const wrap = h('div', { class: 'affix' }); next.input.replaceWith(wrap); wrap.append(next.input, show)
  const note = h('p', { class: 'form-note is-error', role: 'alert' }), go = h('button', { class: 'btn', type: 'submit' }, A.go)
  const say = (t) => fill(note, t && [icon('alert', 20), h('span', {}, t)])
  const F = { current, next }
  let busy = false
  const form = h('form', { class: 'sign-form', novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); say('')
    if (busy) return
    const wrong = { ...(current.value ? {} : { current: A.needCurrent }), ...([...next.value].length < 8 ? { next: A.short } : {}) }
    showErrors(wrong, F)
    if (Object.keys(wrong).length) return
    busy = true; go.classList.add('is-busy')
    try { await api('PUT', '/password', { current: current.value, next: next.value }); current.value = next.value = ''; toast(A.changed) } catch (x) {
      const f = x.fields || {}
      if (Object.keys(f).length) showErrors(f, F); else if (x.code === 'wrong_login' || x.status === 403) showErrors({ current: A.wrong }, F); else say(x.status === 429 ? T.signIn.many(Math.max(1, Math.ceil(x.wait / 60))) : x.code ? x.message : T.errors.server)
    }
    busy = false; go.classList.remove('is-busy')
  } }, h('input', { type: 'text', autocomplete: 'username', value: shop.user, hidden: true }), h('h2', {}, A.password), current.el, next.el, note, go)
  setGuard(null)
  return { title: A.title, back: '#/more', backText: T.nav.more, node: h('div', { class: 'narrow' }, h('h1', {}, A.title), h('p', { class: 'lead' }, `${A.signedInAs} `, h('b', { dir: 'auto' }, shop.user)), form, h('div', { class: 'danger-line' }, h('button', { class: 'tool', type: 'button', onclick: () => signOut().catch(failed) }, icon('leave', 20), A.out))) }
}
