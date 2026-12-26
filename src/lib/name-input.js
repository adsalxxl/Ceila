import { T } from '../texts.js'
import { readName, withName } from './design.js'

/** Wires a name field to a design. `get` and `set` give access to it; anything that does not fit is said kindly. */
export function wireName(input, get, set) {
  const hint = document.getElementById(`${input.id}-hint`)
  let timer
  const show = (text) => { hint.textContent = text || hint.dataset.hint; hint.classList.toggle('is-telling', !!text) }
  // A remark stays long enough to be read, even when she types on.
  const tell = (text) => {
    if (text) { clearTimeout(timer); timer = 0; show(text); timer = setTimeout(() => { timer = 0; if (!stays) show('') }, 3500); stays = true } else { stays = false; if (!timer) show('') }
  }
  let stays = false
  const run = () => {
    const { letters, issue } = readName(input.value)
    const { design, missing, room } = withName(get(), letters)
    const shown = missing ? letters.slice(0, room) : letters
    // What the field says is what hangs on the strand.
    if (input.value !== shown) {
      const at = input.selectionStart - (input.value.length - shown.length)
      input.value = shown
      if (document.activeElement === input) input.setSelectionRange(Math.max(0, at), Math.max(0, at))
    }
    tell(issue ? T.name[issue] : missing ? T.name.room(room) : '')
    set(design)
  }
  input.addEventListener('input', (e) => { if (!e.isComposing) run() })
  input.addEventListener('compositionend', run)
  return { tell }
}
