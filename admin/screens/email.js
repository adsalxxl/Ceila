// The mailbox that sends customers their order: one switch, five fields, a test. The switch only moves once a test has gone out with
// exactly what stands in the fields.
import { h, fill, icon } from '../dom.js'
import { T } from '../texts.js'
import { api } from '../api.js'
import { ask, failed, field, showErrors, tick, toast } from '../ui.js'
import { digits } from '../format.js'
import { part, savedForm } from '../form.js'
import { redraw, setGuard } from '../main.js'

const E = T.email, BOX = ['address', 'host', 'port'], ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function emailScreen() {
  let kept = await api('GET', '/mail'), works = null // works: the settings a test has gone out with on this visit
  const plain = { autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', dir: 'ltr' }
  const F = {
    name: field({ label: E.name, hint: E.nameHint, max: 60, autocomplete: 'off' }), address: field({ label: E.address, type: 'email', inputmode: 'email', max: 254, ...plain }),
    password: field({ label: E.password, hint: kept.hasPassword ? E.passwordKept : E.passwordHint, type: 'password', max: 200, ...plain, autocomplete: 'new-password' }),
    host: field({ label: E.host, inputmode: 'url', max: 253, ...plain }), port: field({ label: E.port, hint: E.portHint, latin: true, inputmode: 'numeric', max: 5, autocomplete: 'off' }),
  }
  const show = h('button', { class: 'show', type: 'button', 'aria-label': T.signIn.showPassword, 'aria-pressed': 'false', onclick: () => { const i = F.password.input, on = i.type === 'password'; i.type = on ? 'text' : 'password'; show.textContent = on ? T.signIn.hide : T.signIn.show; show.setAttribute('aria-pressed', on) } }, T.signIn.show)
  const wrap = h('div', { class: 'affix' }); F.password.input.replaceWith(wrap); wrap.append(F.password.input, show)
  const on = tick({ label: E.on, hint: E.onHint }), wrongOn = h('p', { class: 'wrong', role: 'alert' })
  const onField = { el: on.el, input: on.input, error: (t) => fill(wrongOn, t && [icon('alert', 18), h('span', {}, t)]) }

  const now = () => ({ address: F.address.value.trim(), host: F.host.value.trim().toLowerCase(), port: Number(digits(F.port.value)) || 0, password: F.password.value })
  const alike = (a, b) => BOX.every((k) => a[k] === b[k])
  /** Has a test gone out with what stands there now? The kept password counts as long as nothing else has changed. */
  const tested = () => { const n = now(); return !!(works && alike(n, works) && n.password === works.password) || (kept.tested && !n.password && alike(n, kept)) }
  function paint() {
    const ok = tested()
    if (!ok) on.input.checked = false
    on.input.disabled = !ok
    on.tip.textContent = ok ? E.onHint : E.first
    if (ok) onField.error('')
  }
  function check() {
    const n = now(), wrong = {}
    if (!F.name.value.trim()) wrong.name = E.needName
    if (!ADDRESS.test(n.address)) wrong.address = E.needAddress
    if (!n.password && !(kept.hasPassword && alike(n, kept))) wrong.password = kept.hasPassword ? E.again : E.needPassword
    if (!/^[a-z\d-]+(\.[a-z\d-]+)*$/.test(n.host)) wrong.host = E.needHost
    if (!(n.port > 0 && n.port < 65536)) wrong.port = E.needPort
    return wrong
  }

  const to = field({ label: E.to, type: 'email', inputmode: 'email', max: 254, ...plain, autocomplete: 'email' }), says = h('p', { class: 'form-note', role: 'status' }), send = h('button', { class: 'btn is-quiet', type: 'button', onclick: () => test() }, icon('mail', 20), E.send)
  const tell = (t, cls = '') => { says.className = `form-note ${cls}`; fill(says, t && [cls && icon(cls === 'is-error' ? 'alert' : 'check', 20), h('span', {}, t)]) }
  let busy = false
  async function test() {
    if (busy) return
    const wrong = { ...check(), ...(ADDRESS.test(to.value.trim()) ? {} : { to: E.needAddress }) }; tell('')
    showErrors(wrong, { ...F, to })
    if (Object.keys(wrong).length) return
    busy = true; send.classList.add('is-busy'); send.setAttribute('aria-disabled', 'true'); tell(E.sending)
    const n = now(), sent = to.value.trim()
    try {
      await api('POST', '/mail/test', { name: F.name.value.trim(), ...n, to: sent })
      works = n; paint(); tell(`${E.sent(sent)}${on.input.checked ? '' : ` ${E.nowOn}`}`, 'is-good')
    } catch (x) {
      if (x.code === undefined) console.error(x)
      showErrors(x.fields || {}, { ...F, to }); tell(x.code ? x.message : T.errors.server, 'is-error')
    }
    busy = false; send.classList.remove('is-busy'); send.removeAttribute('aria-disabled')
  }
  to.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); test() } })

  // The password itself never goes into what is kept on this device: only that one was typed.
  const read = () => ({ name: F.name.value.trim(), address: F.address.value.trim(), host: F.host.value.trim(), port: F.port.value.trim(), typed: !!F.password.value, on: on.input.checked })
  function write(v) {
    v ||= kept
    for (const k of ['name', 'address', 'host', 'port']) F[k].value = String(v[k] ?? '')
    F.password.value = ''; paint(); on.input.checked = !!v.on && tested()
  }
  write(null)
  const remove = h('button', { class: 'tool is-danger', type: 'button', onclick: async () => {
    if (!await ask({ title: E.askRemove, text: E.askRemoveText, yes: E.removeYes, danger: true })) return
    try { await api('PUT', '/mail', { address: '' }); form.forget(); setGuard(null); toast(E.removed); redraw() } catch (e) { failed(e) }
  } }, icon('bin', 20), E.remove)
  const removeLine = h('div', { class: 'danger-line' }, remove); removeLine.hidden = !kept.hasPassword

  const form = savedForm({
    key: 'email', cls: 'parts', fields: { ...F, on: onField }, read, write, onChange: paint, said: () => (kept.on ? E.savedOn : E.saved),
    body: [h('div', {}, h('h1', { tabindex: '-1' }, E.title), h('p', { class: 'lead' }, E.text)), h('section', { class: 'part is-switch' }, h('div', { class: 'part-in' }, on.el, wrongOn)),
      part(E.box, E.boxText, F.name.el, F.address.el, F.password.el, F.host.el, F.port.el), part(E.test, E.testText, to.el, h('div', {}, send), says), removeLine],
    check, async send() {
      const n = now()
      kept = await api('PUT', '/mail', { name: F.name.value.trim(), ...n, on: on.input.checked })
      removeLine.hidden = false; F.password.input.type = 'password'
    },
  })
  form.forget = () => form.leave()
  return { title: E.title, node: form.el, leave: form.leave, back: '#/more', backText: T.nav.more }
}
