import { T } from '../texts.js'
import { $, openDialog, say } from '../lib/shell.js'
import { addLine, MAX_QTY } from '../lib/store.js'

const form = $('[data-buy]')
if (form) {
  const out = $('[data-qty]', form)
  const add = $('[data-add]', form)
  let timer
  const set = (n) => {
    out.textContent = n
    $('[data-step="-1"]', form).disabled = n <= 1
    $('[data-step="1"]', form).disabled = n >= MAX_QTY
  }
  set(1)
  form.addEventListener('click', (e) => {
    const step = e.target.closest('[data-step]')
    if (step) set(+out.textContent + +step.dataset.step)
  })
  form.addEventListener('submit', (e) => {
    e.preventDefault()
    addLine({ slug: $('[data-product]').dataset.product, qty: +out.textContent })
    add.textContent = T.product.added
    say(T.product.added)
    clearTimeout(timer)
    timer = setTimeout(() => { add.textContent = T.product.add }, 2400)
    setTimeout(() => openDialog('bag'), 350)
  })
}
