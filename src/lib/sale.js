// Ribbon and price tag, as HTML. Shared with the admin's previews (/admin/shared/sale.js): no DOM, no catalogue, no style="".
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

/** A satin ribbon across the top left corner of a card (a direct child of it). kind: 'sale' | 'gone' */
export const ribbon = (kind, words) => `<span class="ribbon is-${kind}"><span>${esc(words)}</span></span>`
/** The same satin drawn round the oval frame of the charm strand. */
export const sash = (kind, words) => `<span class="sash is-${kind}"><span>${esc(words)}</span></span>`

/**
 * A jeweller's paper tag on a thread. `was`, `now`: prices as they are written ("$24"). `until`: "Until Sunday". `from`: "From" before both.
 * `large` for the product page: it hangs on a loop of thread of its own instead of on the edge of a card.
 */
export const priceTag = ({ was, now, until = '', from = '', large = false }) => `<span class="ptag${large ? ' is-large' : `${from}${now}${was}`.length > 11 ? ' is-long' : ''}" data-tag><span class="ptag-paper"><span class="ptag-now"><span class="sr">Now </span>${from ? `<small>${esc(from)} </small>` : ''}<b data-now>${esc(now)}</b></span> <s class="ptag-was"><span class="sr">Before </span><span data-was>${esc(was)}</span></s>${until ? ` <span class="ptag-until">${esc(until)}</span>` : ''}</span><i class="ptag-thread"></i></span>`

/** What stands on the ribbon of a sale: "Sale 20%", or "Sale" for a lower price. */
export const saleWords = (sale) => (sale?.kind === 'percent' ? `Sale ${sale.value}%` : 'Sale')
