import '../lib/shell.js'
// The values beside the swatches are what the browser makes of the tokens.
const root = getComputedStyle(document.documentElement)
for (const e of document.querySelectorAll('[data-value]')) {
  let v = root.getPropertyValue(e.dataset.value).trim()
  e.textContent = v
}
