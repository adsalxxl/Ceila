// /design-system/: the tokens and components of the shop, made of its own styles and templates. Linked from nowhere; for whoever works on
// the shop. What each is for: design-system/ceila/MASTER.md. The values are read from the page itself (src/pages/system.js), so they are true.
import { layout, icon, esc } from './layout.js'
import { priceTag, ribbon, sash } from '../src/lib/sale.js'
import { bar, popup } from '../src/lib/news.js'

const section = (id, title, text, body) => `<section class="ds" aria-labelledby="ds-${id}"><div class="ds-top"><h2 id="ds-${id}">${title}</h2><p>${text}</p></div>${body}</section>`
const show = (name, body, more = '') => `<div class="ds-show${more}"><h3>${name}</h3><div class="ds-in">${body}</div></div>`
const colours = [
  ['ground', 'The page'], ['surface', 'Cards, drawers, fields'], ['sunken', 'A field or notice on a surface'], ['shade', 'Chosen, switched off'],
  ['ink', 'Reading text'], ['heading', 'Headlines, names, icons'], ['quiet', 'Second words, hints'],
  ['action', 'The one main thing to do'], ['action-on', 'Under the pointer'], ['action-down', 'Pressed'],
  ['line', 'Between lines'], ['line-edge', 'Edge of a card or chip'], ['line-field', 'Edge of a field'],
  ['danger', 'Wrong, delete'], ['danger-tint', 'Behind it'], ['success', 'It worked'], ['success-tint', 'Behind it'], ['handmade', 'The leaf, nothing else'],
]
const type = [
  ['title', 'display', 'The page', 'Pick the pieces'], ['section', 'display', 'A part of a page', 'Made by hand'], ['sub', 'display', 'Drawer, dialog, large card', 'Your bag'], ['name', 'display', 'The name on a card', 'Cherry bag charm'],
  ['lead', 'text', 'Below a headline', 'Finished pieces, ready to clip on.'], ['large', 'text', 'Prices, sums', '$25.50'], ['body', 'text', 'Everything that is read', 'Two glass cherries and a gold-tone leaf.'], ['small', 'text', 'Hints', 'Up to 12 letters, A to Z.'], ['mini', 'text', 'A number in a badge', '3'],
]
const field = (id, label, input, { hint = '', wrong = '', optional = false } = {}) => `<div class="field-box"><label class="field-label" for="${id}">${label}${optional ? ' <small>(optional)</small>' : ''}</label>${input(`id="${id}"${wrong ? ' aria-invalid="true"' : ''}${hint || wrong ? ` aria-describedby="${[hint && `${id}-hint`, wrong && `${id}-wrong`].filter(Boolean).join(' ')}"` : ''}`)}${hint ? `<p class="hint" id="${id}-hint">${hint}</p>` : ''}${wrong ? `<p class="field-wrong" id="${id}-wrong">${wrong}</p>` : ''}</div>`
const steps = (names, now) => `<ol class="thread" aria-label="Progress of the order">${names.map((n, i) => `<li${i < now ? ' class="is-past"' : i === now ? ' class="is-now" aria-current="step"' : ''}><i></i>${n}</li>`).join('')}</ol>`
const plain = (html) => html.replace(/ data-(news-bar|news-close|close|copy)(="[^"]*")?/g, '').replace(/ id="gift-title"/, '').replace(' autofocus', '')

export function system({ item, products }) {
  const goods = [products.find((p) => p.onSale && !p.out), products.find((p) => p.handmade && !p.onSale && !p.out), products.find((p) => p.out)].filter(Boolean)
  const cards = goods.length ? goods : products.slice(0, 3), pics = products.flatMap((p) => p.photos.slice(0, 1)).slice(0, 4)
  return layout({
    path: 'design-system', page: 'system', title: 'Design system, Ceila', description: 'The parts the shop is made of.', styles: ['product', 'strand', 'shop', ...['news'], 'system'],
    body: `<div class="ds-page">
<h1>Design system</h1>
<p class="ds-lead">What the shop is made of, in its real styles. Point at a part, press it, or move through the page with the Tab key to see its states.</p>

${section('colour', 'Colour', 'Named by what it is for. Cherry is only for the one main thing to do.', `<ul class="ds-colours">${colours.map(([n, t]) => `<li><i style="background:var(--${n})"></i><b>${n}</b><span>${t}</span><small data-value="--${n}"></small></li>`).join('')}</ul>`)}

${section('type', 'Type', 'DM Serif Display for headlines and names, Hanken Grotesk for all else. Arabic is set in Amiri and Vazirmatn by itself.', `<ul class="ds-type">${type.map(([n, face, what, text]) => `<li><span class="ds-meta"><b>${n}</b><small>${what}</small></span><span style="font-size:var(--t-${n});font-family:var(--${face});line-height:1.2${face === 'display' ? ';color:var(--heading)' : ''}">${text}</span></li>`).join('')}<li><span class="ds-meta"><b>name</b><small>In Arabic</small></span><span dir="auto" data-rtl style="font-size:var(--t-name);font-family:var(--display);color:var(--heading);text-align:left">سوار اللؤلؤ</span></li></ul>`)}

${section('space', 'Space, corners, shadows', 'One scale of eight steps. Shadows are rosy and fall to the lower right, as in the pictures.', `<ul class="ds-space">${[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `<li><i style="inline-size:var(--sp-${n})"></i><small data-value="--sp-${n}"></small></li>`).join('')}</ul>
<ul class="ds-boxes">${[['r-1', 'Box to tick'], ['r-2', 'Thumbnail'], ['r-3', 'Field, notice'], ['r-card', 'Card'], ['r-pill', 'Button, chip']].map(([r, t]) => `<li><i style="border-radius:var(--${r});box-shadow:var(--thin) var(--line-field)"></i><b>${r}</b><span>${t}</span></li>`).join('')}${[['lift-1', 'Small thing'], ['lift-2', 'Card'], ['lift-3', 'Card under the pointer'], ['lift-4', 'Over the page']].map(([r, t]) => `<li><i style="border-radius:var(--r-card);box-shadow:var(--${r})"></i><b>${r}</b><span>${t}</span></li>`).join('')}</ul>`)}

${section('buttons', 'Buttons and links', 'One main button for each thing on a page. The second choice is quiet, the third is a link.', `<div class="ds-grid">
${show('Main', '<button class="btn" type="button">Order</button><button class="btn is-small" type="button">Add to bag</button>')}
${show('Quiet', '<button class="btn is-quiet" type="button">Use</button><button class="btn is-quiet is-small" type="button">Use</button>')}
${show('Danger', '<button class="btn is-danger" type="button">Delete</button>')}
${show('Link', '<a class="link" href="#ds-buttons">See everything in the shop</a><a class="link is-light" href="#ds-buttons">Remove</a>')}
${show('Under the pointer, pressed, focus', '<button class="btn" type="button" style="background:var(--action-on)">Order</button><button class="btn" type="button" style="background:var(--action-down)">Order</button><button class="btn" type="button" style="outline:var(--focus);outline-offset:var(--focus-gap)">Order</button>')}
${show('Busy, off', '<button class="btn" type="button" aria-disabled="true">Sending</button><button class="btn" type="button" disabled>Sold out</button>')}
</div>`)}

${section('fields', 'Fields', 'Label above, hint and error below. The error says what to do, and the first wrong field gets the focus.', `<div class="ds-grid is-fields">
${field('ds-name', 'Your name', (a) => `<input class="field" type="text" ${a}>`)}
${field('ds-address', 'Address', (a) => `<textarea class="field" rows="2" ${a}></textarea>`, { hint: 'Street and number, town, country.' })}
${field('ds-mail', 'Email', (a) => `<input class="field" type="email" value="layla@example" ${a}>`, { wrong: 'This address is not complete. It looks like name@example.com.' })}
${field('ds-phone', 'Phone', (a) => `<div class="field-join"><span class="select"><select class="field" aria-label="Country code"><option>GB +44</option><option>SY +963</option><option>US +1</option></select></span><input class="field" type="tel" inputmode="tel" dir="ltr" ${a}></div>`, { hint: 'We only call about your order.' })}
${field('ds-kind', 'Category', (a) => `<span class="select"><select class="field" ${a}><option>Bag charms</option><option>Necklaces</option></select></span>`)}
${field('ds-off', 'Switched off', (a) => `<input class="field" type="text" value="Not now" disabled ${a}>`, { optional: true })}
${field('ds-letters', 'Whose name goes on it?', (a) => `<input class="field is-pill name-field" type="text" value="layla" ${a}>`, { hint: 'Up to 12 letters, A to Z.' })}
</div>`)}

${section('choices', 'Choices', 'Chips for one of a few, boxes for any of a few, a switch for what holds at once.', `<div class="ds-grid">
${show('Chip', `${[['White', '#f6efe9', 1], ['Blush', '#f3c3c8']].map(([n, c, on]) => `<label class="opt"><input type="radio" name="ds-chip"${on ? ' checked' : ''}><span class="chip"><i class="dot" style="background:${c}"></i>${n}</span></label>`).join('')}<label class="opt"><input type="radio" name="ds-chip" disabled><span class="chip">Off</span></label><a class="chip" href="#ds-choices">Gift</a>`)}
${show('Box to tick', '<label class="check"><input type="checkbox" checked><span>Handmade</span></label><label class="check"><input type="checkbox"><span>Customisable</span></label><label class="check"><input type="checkbox" disabled><span>Off</span></label>')}
${show('Switch', '<label class="check"><input class="switch" type="checkbox" role="switch" checked><span>On the store</span></label><label class="check"><input class="switch" type="checkbox" role="switch"><span>Sold out</span></label>')}
${show('Quantity', '<div class="qty" role="group" aria-label="Quantity"><button type="button" aria-label="One less" disabled>−</button><output>1</output><button type="button" aria-label="One more">+</button></div>')}
${show('In a line of filters', '<span class="select"><select aria-label="Sort by"><option>In our order</option><option>Lowest price first</option></select></span>')}
</div>`)}

${section('cards', 'Card, price, ribbon', 'Every product is on this card. The mat is the same on every side, name, words, price and button share their lines across a row.', `${cards.length ? `<ul class="goods">${cards.map((p) => item(p)).join('')}</ul>` : ''}
<div class="ds-grid">
${show('Price tag', `${priceTag({ was: '$24', now: '$18', until: 'Until 3 January', large: true })}`)}
${show('Ribbon', `<div class="ds-corner card"><span class="shot"></span>${ribbon('sale', 'Sale 15%')}</div><div class="ds-corner card"><span class="shot"></span>${ribbon('gone', 'Sold out')}</div>`)}
${show('Sash on a frame', `<div class="pend-hang" style="--pw:11rem"><span class="pend-photo"></span><span class="pend-frame"></span>${sash('sale', 'Sale')}</div>`)}
${show('Handmade', `<span class="made ds-made">${icon.leaf.replace('width="20" height="20"', 'width="17" height="17"')}Handmade</span>`)}
${pics.length ? show('Thumbnails', `<ul class="thumbs">${pics.map((im, i) => `<li><a class="shot" href="#ds-cards"${i ? '' : ' aria-current="true"'} aria-label="Picture ${i + 1}"><img src="${esc(im.small)}" alt="" loading="lazy"></a></li>`).join('')}</ul>`, ' is-wide') : ''}
</div>`)}

${section('messages', 'Messages', 'Said where it matters, in one or two sentences, with what to do next.', `<div class="ds-grid">
${show('Notice', '<p class="notice">Only 2 of Bow bag charm left. Your bag now has 2.</p>')}
${show('It worked', '<p class="notice is-good">Order sent.</p>')}
${show('It did not', '<p class="notice is-wrong">The order was not sent. Try again in a moment.</p>')}
${show('How far an order is', `${steps(['New', 'Making', 'Sent'], 1)}`)}
${show('A sum', '<div class="ds-sum"><p class="sum"><span>Goods</span><span>$52</span></p><p class="sum"><span>Shipping</span><span>$4.50</span></p><p class="sum is-total"><span>Total</span><span>$56.50</span></p></div>')}
${show('Nothing here', '<div class="empty ds-empty"><p class="empty-title">Nothing in here yet.</p><p>Find something finished in the shop, or string a piece yourself.</p><p class="row"><a class="btn" href="/shop/">Go to the shop</a><a class="link" href="/make/">Make yours</a></p></div>')}
</div>`)}

${section('over', 'Over the page', 'Drawer from the side, search from the top, a card in the middle. Escape and the cross close them; the focus goes back to where it was.', `<p class="row"><button class="btn is-quiet" type="button" data-open="bag">Open the bag</button><button class="btn is-quiet" type="button" data-open="search">Open the search</button></p>
<div class="ds-news">${plain(bar({ title: 'Free gift wrap this week', text: 'Tell us in the note.', button: { text: 'To the shop', link: '/shop/' }, look: 'cherry' }))}${plain(bar({ title: '', text: 'Closed until 3 February', coupon: 'SPRING10', look: 'blush' }))}</div>
<div class="gift ds-gift">${plain(popup({ title: 'A little something for you', text: 'Ten percent off your first strand.', coupon: 'SPRING10', button: { text: 'To the shop', link: '/shop/' }, look: 'cherry' }))}</div>`)}
</div>`,
  })
}
