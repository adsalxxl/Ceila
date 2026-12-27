// Runs inside the page; shared by check-admin.mjs and check-work.mjs.
/** Nothing to scroll sideways, nothing too small for a finger, a name for everything that can be pressed. */
export function SOUND() {
  const bad = []
  if (document.documentElement.scrollWidth > innerWidth) bad.push(`sideways scroll ${document.documentElement.scrollWidth}`)
  for (const e of document.querySelectorAll('a, button, input, select, textarea, summary')) {
    if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || e.closest('.sr') || e.matches('.sr, .skip') || e.disabled) continue
    const b = (e.closest('label') || e).getBoundingClientRect(), after = getComputedStyle(e, '::after')
    const grown = after.position === 'absolute' && (e.matches('.row-name') || parseFloat(after.height) >= 43.5) // the area to press is larger than the words
    if (b.width && !grown && (b.height < 43.5 || b.width < 43.5)) bad.push(`small target ${Math.round(b.width)}x${Math.round(b.height)}: ${(e.getAttribute('aria-label') || e.textContent || e.name).trim().slice(0, 40)}`)
    if (!(e.getAttribute('aria-label') || e.textContent.trim() || e.labels?.length)) bad.push(`no name: ${e.outerHTML.slice(0, 80)}`)
  }
  return [...new Set(bad)]
}
