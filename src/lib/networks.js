// The networks of the footer, in this order, each with a plain icon in one colour (24x24, drawn in currentColor), and how a link to one of
// them is written. Shared with the admin's preview (vite.config.js).
import { auto } from './words.js'

const line = (d) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
const full = (d) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="${d}"/></svg>`

export const networks = [
  { id: 'instagram', name: 'Instagram', sign: line('<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="16.9" cy="7.1" r=".6" fill="currentColor"/>') },
  { id: 'facebook', name: 'Facebook', sign: full('M13.6 21v-7.700h2.700l.45-3.200H13.600V8.200c0-.95.3-1.600 1.650-1.600h1.600V3.750A22 22 0 0 0 14.450 3.600c-2.450 0-4.100 1.500-4.100 4.200v2.300H7.600v3.200h2.750V21z') },
  { id: 'tiktok', name: 'TikTok', sign: full('M12.700 3h3.050c.2 2.200 1.600 3.850 3.850 4.050v3.050a7.200 7.200 0 0 1-3.800-1.200v6.250A5.850 5.850 0 1 1 9.950 9.300c.3 0 .6.02.9.07v3.150a2.750 2.750 0 1 0 1.850 2.600z') },
  { id: 'snapchat', name: 'Snapchat', sign: line('<path d="M12 3.500c-2.900 0-4.700 2-4.700 4.700v2.300c-.6.35-1.500.1-2 .1.100 1 1.100 1.350 1.800 1.650-.5 1.700-1.900 3-3.600 3.500.3 1 1.600 1.200 2.500 1.350.15.5.2.9.45 1.250.9.05 1.700-.3 2.700.2.900.45 1.550 1.450 2.850 1.450s1.950-1 2.850-1.450c1-.5 1.800-.15 2.700-.2.25-.35.3-.75.45-1.250.9-.15 2.200-.35 2.500-1.350-1.700-.5-3.100-1.800-3.600-3.500.7-.3 1.700-.65 1.800-1.650-.5 0-1.400.25-2-.1V8.200c0-2.700-1.800-4.700-4.700-4.700z"/>') },
  { id: 'pinterest', name: 'Pinterest', sign: line('<circle cx="12" cy="12" r="8.700"/><path d="m9.600 19.300 2.500-9.600M9 13.200c-1.600-2.700.2-5.700 3.300-5.700 2.500 0 3.900 1.700 3.700 3.900-.2 2.400-1.700 4-3.400 3.900-1 0-1.600-.6-1.800-1.300"/>') },
  { id: 'youtube', name: 'YouTube', sign: line('<rect x="2.800" y="5.500" width="18.400" height="13" rx="4"/><path d="m10.300 9.300 4.600 2.700-4.600 2.700z" fill="currentColor"/>') },
  { id: 'x', name: 'X', sign: full('M3.500 4h5.100l4 5.600L17.500 4h2.100l-6.100 7 6.900 9.300h-5.100l-4.300-6-5.200 6H3.700l6.400-7.400zm3 1.500 9.600 13.300h1.500L8 5.500z') },
  { id: 'telegram', name: 'Telegram', sign: line('<path d="M20.500 4.200 3.600 10.900l5.200 1.900 2 6.300 2.900-3.500 4.500 3.400z"/><path d="m8.800 12.800 7.700-5.200-5.500 6.600"/>') },
]

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
/** n: a network with { url, icon, says, text }. signs: the lines around it begin with signs, so words without one keep to their edge. */
export const socialLink = ({ name, sign, url, icon, says, text }, signs = true) => (says
  ? `<a class="reach${icon || signs ? '' : ' is-bare'}" href="${esc(url)}" rel="noopener" aria-label="${name}: ${esc(text)}">${icon ? sign : signs ? '<i></i>' : ''}<span${auto(text)}>${esc(text)}</span></a>`
  : `<a class="is-sign" href="${esc(url)}" rel="noopener" aria-label="${name}" title="${name}">${sign}</a>`)
