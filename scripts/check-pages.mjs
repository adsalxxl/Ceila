// Checks shop, product, customiser, bag, search and the lost page at six sizes, in about a minute.
// Then what the owner can do to the store: tags, sold out, contact, shipping, Arabic and mixed words, and shops of 0, 1 and 60 products (scripts/shops.mjs).
// Last, round 3: one column of 1366 px, the header over everything while scrolling, the pictures of a product, every order of the home page.
//   node scripts/check-pages.mjs [http://localhost:8080] [--out DIR] [--only 390x844,1440x900]
// Fails on: sideways scroll, script errors, missing pictures (except photographs still to come), a crooked grid, text out of
// its box, targets under 44 px, a buy column or a customiser that does not fit the window, a strand cut off, a wrong price.
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import sharp from 'sharp'

const args = process.argv.slice(2)
const opt = (name) => { const i = args.indexOf(name); return i < 0 ? null : args.splice(i, 2)[1] }
const outDir = opt('--out') || mkdtempSync(join(tmpdir(), 'pages-')), only = opt('--only')
let base = args.find((a) => a.startsWith('http')), servers = []
// Without an address: a server of its own, and more shops the owner could have made (with an address only the first part runs).
let shops = {}, albumOf, busyCall
if (!base) {
  const { serve } = await import('./serve.mjs'), { SHOPS } = await import('./shops.mjs')
  const [first, ...others] = await Promise.all([serve(), ...Object.values(SHOPS).map((s) => serve(s))])
  servers = [first, ...others]
  base = first.base
  busyCall = others[Object.keys(SHOPS).indexOf('busy')].call
  albumOf = others[Object.keys(SHOPS).indexOf('album')]
  shops = Object.fromEntries(Object.keys(SHOPS).map((k, i) => [k, others[i].base]))
}
mkdirSync(outDir, { recursive: true })
const SIZES = only ? only.split(',') : ['320x568', '390x844', '820x1180', '844x390', '1440x900', '1920x1080']
const failures = []

// In the page: what is wrong anywhere
const common = () => {
  const wrong = [], W = document.documentElement.clientWidth
  if (document.documentElement.scrollWidth > W) wrong.push(`sideways scroll: ${document.documentElement.scrollWidth} in ${W}`)
  for (const im of document.images) if (im.complete && !im.naturalWidth && im.checkVisibility()) wrong.push(`picture missing: ${im.getAttribute('src')}`)
  for (const e of document.querySelectorAll('a, button, input, select')) {
    if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || e.closest('.sr, .skip, .bench-list, .order-trap') || e.matches('.sr, .skip')) continue
    const label = e.closest('label'), b = (label || e).getBoundingClientRect()
    if (!b.width || e.closest('.item-name, .hand-lily, .bag-text')) continue // the whole card, or a link in a line of text
    if (b.height < 43.5 || b.width < 43.5) wrong.push(`small target ${Math.round(b.width)}x${Math.round(b.height)}: ${(e.getAttribute('aria-label') || e.textContent || e.name).trim().slice(0, 30)}`)
  }
  for (const e of document.querySelectorAll('h1, h2, .btn, .item-name, .item-row, .opt span, .kind4 b, .tabs button, .pay')) if (e.checkVisibility({ visibilityProperty: true }) && !e.closest('.sr') && getComputedStyle(e).position !== 'absolute' && e.scrollWidth > e.clientWidth + 1 && e.clientWidth && !e.getAnimations({ subtree: true }).length) wrong.push(`text out of its box: ${e.textContent.trim().slice(0, 40)}`)
  for (const e of document.querySelectorAll('h1, h2, h3, p, .btn, .ptag-paper, .sash span, label, .foot a')) {
    if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || e.closest('.sr, .skip, .hero, .pend:not(.is-here), .kinds, .filters, .order-trap, [aria-hidden=true]') || e.offsetWidth < 2) continue
    const inner = document.createRange(); inner.selectNodeContents(e)
    const b = /^(H|P)/.test(e.tagName) ? inner.getBoundingClientRect() : e.getBoundingClientRect(), card = e.closest('.card, dialog, .gift-card')?.getBoundingClientRect()
    if (b.width > 1 && (b.left < 4 || b.right > W - 4)) wrong.push(`touches the edge of the window: ${e.textContent.trim().slice(0, 24)} ${Math.round(b.left)}-${Math.round(b.right)}`)
    if (b.width && card && !e.closest('.ribbon') && (b.left < card.left + 3 || b.right > card.right - 3)) wrong.push(`touches the edge of its card: ${e.textContent.trim().slice(0, 24)}`)
  }
  const sort = document.querySelector('.filters > .select')?.getBoundingClientRect()
  if (sort?.width && W >= 1180) for (const e of document.querySelectorAll('.filters-in label, .filters-in .select')) if (e.getBoundingClientRect().right > sort.left) wrong.push(`filter lies under the sorting: ${e.textContent.trim().slice(0, 20)}`)
  return [...new Set(wrong)]
}
// The mat of every card: as wide on every side its picture lies at. Beside its words that is above, below and before it; over them, before, above and after it.
const mats = () => [...document.querySelectorAll('.card')].filter((c) => c.checkVisibility() && c.querySelector('.shot')).flatMap((c) => {
  const s = c.querySelector('.shot').getBoundingClientRect(), b = c.getBoundingClientRect(), words = c.querySelector('.item-name, b')?.getBoundingClientRect()
  const beside = words && words.left >= s.right - 1, sides = [s.left - b.left, s.top - b.top, beside ? b.bottom - s.bottom : b.right - s.right]
  return Math.max(...sides) - Math.min(...sides) > 0.75 ? [`the mat is not even: ${sides.map((x) => x.toFixed(1))} px on ${c.dataset.slug || c.className}`] : []
})
/** However much is written beside the picture of the handmade card. */
const longer = () => { const t = document.querySelector('.hand-lily .item-text'); if (t) t.textContent = `${t.textContent} `.repeat(7); return !!t }
// The grid: columns on one left edge, everything in a row on one line, one ratio, even gaps
const grid = (sel) => {
  const wrong = []
  for (const g of document.querySelectorAll(sel)) {
    const lead = g.classList.contains('has-lead'), items = [...g.querySelectorAll('.item')].filter((i) => i.checkVisibility()).slice(lead ? 1 : 0)
    const rows = new Map(), cols = new Set()
    for (const i of items) {
      const p = i.querySelector('.shot').getBoundingClientRect(), k = Math.round(p.top)
      if (Math.abs(p.width / p.height - 4 / 3) > 0.015) wrong.push(`picture is not 4:3: ${i.dataset.slug}`)
      cols.add(Math.round(p.left)); rows.set(k, [...(rows.get(k) || []), i])
    }
    // Everything on a card starts at one left edge: the words by their letters, the tag by its paper
    for (const i of items) {
      const left = (e) => { const r = document.createRange(); r.selectNodeContents(e); const b = [...r.getClientRects()].filter((c) => c.width); return b.length ? Math.min(...b.map((c) => c.left)) : null }
      const edges = ['.item-name a', '.item-text', '.item-price'].map((q) => i.querySelector(q)).filter(Boolean).map((e) => { const tag = e.querySelector('.ptag-paper'); return tag ? tag.offsetLeft + tag.parentNode.getBoundingClientRect().left : left(e) }).filter((x) => x !== null)
      if (Math.max(...edges) - Math.min(...edges) > 3) wrong.push(`left edges on the card ${i.dataset.slug}: ${edges.map((x) => Math.round(x))}`)
      if (/\byours\b/i.test(i.querySelector('.item-price').textContent)) wrong.push('"yours" on a card')
    }
    // Cards of a row: one top, one foot
    const tops = new Map(); for (const i of items) { const b = i.getBoundingClientRect(), k = Math.round(b.top); tops.set(k, [...(tops.get(k) || []), Math.round(b.bottom)]) }
    for (const f of tops.values()) if (Math.max(...f) - Math.min(...f) > 1) wrong.push(`cards of a row end at ${[...new Set(f)]}`)
    if (!lead && cols.size > getComputedStyle(g).gridTemplateColumns.split(' ').length) wrong.push(`pictures on ${cols.size} left edges`)
    for (const row of rows.values()) for (const part of ['.item-name', '.item-price', '.item-add']) {
      const y = new Set(row.map((i) => { const b = i.querySelector(part).getBoundingClientRect(); return part === '.item-price' ? (b.top + b.bottom) / 2 : b.top }))
      if (Math.max(...y) - Math.min(...y) > 1.2) wrong.push(`${part} not on one line: ${[...y]}`)
    }
  }
  return wrong
}
// One column of 1366 px at most, and everything on its left edge. Only grounds, the hero and the charm strand are wider.
const column = async () => {
  // Over the hero the header is as wide as the hero; the column is for what comes below.
  const hero = document.querySelector('.hero'); if (hero) { scrollTo({ top: hero.offsetHeight, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 900)) }
  const wrong = [], W = document.documentElement.clientWidth, most = Math.min(W, 1366), from = (W - most) / 2 - 1, to = (W + most) / 2 + 1
  for (const e of document.querySelectorAll('body *')) {
    if (e.closest('.hero, .strand, .lost-strand, .table, .own-in, .skip, .sr, .order-trap, .fly-bead, dialog:not([open]), script, noscript') || !e.checkVisibility() || e.closest('.head .logo')) continue
    const leaf = e.matches('img, .btn, .card, .field, .steps, .gallery-in') || [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
    const b = e.getBoundingClientRect()
    if (!leaf || !b.width || e.closest('.gallery-in, .thumbs') !== null && !e.matches('.gallery-in') || W < 1366) continue
    if (b.left < from || b.right > to) wrong.push(`outside the column of 1366: ${e.className || e.tagName} ${Math.round(b.left)}-${Math.round(b.right)} in ${W}`)
  }
  const left = (q) => { const e = document.querySelector(q); return e?.checkVisibility() ? Math.round(e.getBoundingClientRect().left) : null }
  const edges = ['.head-logo', '.shop h1', '.goods', '.part-top h2', '.gallery-in', '.foot-logo'].filter((q) => W >= 800 || q !== '.gallery-in').map(left).filter((x) => x !== null)
  if (W >= 600 && edges.length && Math.max(...edges) - Math.min(...edges) > 1) wrong.push(`not one left edge: ${edges}`)
  if (hero) scrollTo({ top: 0, behavior: 'instant' })
  return [...new Set(wrong)].slice(0, 6)
}
// Scrolls through the page: whatever comes by, the header (and the shop's filter line) lies on top. Everything can be hit for this, also what is only drawn.
const covered = async () => {
  const wrong = new Set(), style = document.createElement('style'); style.textContent = '* { pointer-events: auto !important; scroll-behavior: auto !important }'; document.head.append(style)
  const W = document.documentElement.clientWidth, over = document.documentElement.scrollHeight - innerHeight
  for (let y = 0; y <= over + 40; y += 57) {
    scrollTo(0, y); if (y % 570 === 0) await new Promise((r) => requestAnimationFrame(r))
    for (const q of ['.head', '.filters']) {
      const e = document.querySelector(q), b = e?.getBoundingClientRect()
      if (!b?.height || !e.checkVisibility() || b.bottom < 5) continue
      for (let i = 1; i < 16; i++) for (const t of [0.15, 0.9]) {
        const hit = document.elementFromPoint((W * i) / 16, b.top + b.height * t)
        if (hit && !hit.closest('.head, .fly-bead, .bar') && !(q === '.filters' && hit.closest('.filters'))) wrong.add(`${hit.closest('[class]')?.className} lies over ${q}`)
      }
    }
  }
  style.remove(); scrollTo(0, 0)
  return [...wrong].slice(0, 5)
}
async function check(browser, size) {
  const [width, height] = size.split('x').map(Number), wide = width >= 800 && height >= 700
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 1000 })
  let where = ''
  const fail = (t) => failures.push(`${size}  ${where}  ${t}`)
  page.on('pageerror', (e) => fail(`script error: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error' && !(where === 'lost' && /404/.test(m.text()))) fail(`console: ${m.text()} ${m.location().url || ''}`) })
  const shot = (n) => page.screenshot({ path: join(outDir, `${size}-${n}.png`) })
  const go = async (name, path) => { where = name; await page.goto(base + path); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(350) }
  const list = (l) => l.forEach(fail)
  const expect = (ok, text) => { if (!ok) fail(text) }
  try {
    await go('shop', '/shop/')
    list(await page.evaluate(common)); list(await page.evaluate(grid, '.goods')); list(await page.evaluate(mats)); await shot('shop')
    const want = width >= 700 ? 3 : width >= 560 ? 2 : 1
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('.goods')).gridTemplateColumns.split(' ').length) === want, `not ${want} columns`)
    if (size === '1440x900') expect(await page.evaluate(() => document.querySelector('.item').getBoundingClientRect().bottom < innerHeight), 'first row is not whole in the window')
    await page.locator('.item-add').first().click()
    expect(await page.textContent('[data-bag-count]') === '1', 'nothing in the bag after adding from the grid')
    await page.locator('.kind', { hasText: 'Bracelets' }).click()
    expect(await page.locator('.item:visible').count() === 2, 'filter does not filter'); list(await page.evaluate(grid, '.goods'))
    await page.locator('[data-open=bag]').click(); await page.waitForTimeout(450); where = 'bag'; list(await page.evaluate(common)); await shot('bag')
    await page.keyboard.press('Escape')
    await page.locator('[data-open=search]').click(); await page.fill('#q', 'cherry'); await page.waitForTimeout(450); where = 'search'
    expect(await page.locator('.search-list li').count() >= 4, 'search finds too little'); list(await page.evaluate(common)); await shot('search')

    for (const slug of ['cherry-bag-charm', 'lily-bag-charm', 'pearl-cherry-necklace']) {
      await go(slug, `/product/${slug}/`)
      const named = slug === 'pearl-cherry-necklace'
      if (named) {
        const before = await page.textContent('.buy [data-now]')
        await page.fill('#piece-name', 'alexandrina'); await page.waitForTimeout(900)
        expect(await page.textContent('.buy [data-now]') !== before, 'the price does not follow the name')
      }
      list(await page.evaluate(common)); list(await page.evaluate(column)); list(await page.evaluate(grid, '.goods')); await shot(slug)
      const thumbs = page.locator('.thumbs a')
      expect(await thumbs.count() === (slug === 'lily-bag-charm' ? 0 : 2), `${await thumbs.count()} thumbnails`)
      expect(await page.evaluate(() => { const b = document.querySelector('.gallery-in .shot').getBoundingClientRect(); return Math.abs(b.width / b.height - 4 / 3) < 0.01 }), 'the large picture is not 4:3')
      if (wide && width > 1000 && slug !== 'lily-bag-charm') expect(await page.evaluate(() => document.querySelector('.thumbs').getBoundingClientRect().bottom <= innerHeight && document.querySelector('.gallery-in').clientWidth >= 0.49 * (Math.min(innerWidth, 1366) - 88)), 'the large picture and its thumbnails are not in the first window, or it is small')
      const b = await page.evaluate(() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { top: b.top, bottom: b.bottom } }; return { add: r('[data-add]'), facts: r('.facts') } })
      expect(b.add.bottom <= height && b.add.top > 0, 'the button is out of reach')
      expect(await page.evaluate(() => { const m = document.querySelector('.buy .made'); if (!m) return true; const a = m.getBoundingClientRect(), h = document.querySelector('.buy h1').getBoundingClientRect(); return a.top >= h.bottom - 1 }), 'the handmade mark lies on the name')
      if (wide && width > 1000) expect(b.facts.bottom <= height, `the buy column ends at ${Math.round(b.facts.bottom)}`)
      if (named) {
        await page.click('[data-add]'); await page.waitForSelector('#bag[open]'); await page.waitForTimeout(400)
        expect(await page.locator('.bag-line .is-made img').count() === 1, 'no picture of her piece in the bag'); await shot('bag-made')
      }
    }

    const strand = () => page.evaluate(() => {
      const wrong = [], p = window.__make.neck.probe(), box = document.querySelector('[data-stage]').getBoundingClientRect(), row = p.row.filter((x) => !x.charm)
      for (let i = 1; i < row.length; i++) if (Math.abs(row[i].s - row[i - 1].s - (row[i].len + row[i - 1].len) / 2) > 0.03) { wrong.push('gap or overlap along the strand'); break }
      for (const x of p.row) { const u = p.unit, l = x.x - x.cx * u, t = x.y - x.cy * u; if (l < -1 || l + x.w * u > box.width + 1 || t < 0 || t + x.h * u > box.height + 2) wrong.push(`${x.key} is cut off (${[l, t, l + x.w * u, t + x.h * u].map(Math.round)} in ${Math.round(box.width)}x${Math.round(box.height)})`) }
      if (p.unit < 7) wrong.push(`beads only ${p.unit.toFixed(1)} px`)
      return wrong
    })
    await go('make', '/make/?probe&base=necklace')
    for (const kind of ['necklace', 'bracelet', 'bag-charm', 'phone-strap']) for (const name of ['', 'I', 'LAYLA', 'WWWWWWWWWWWW']) {
      where = `make ${kind} "${name}"`
      await page.evaluate(([k, n]) => { const m = window.__make; m.set(m.D.withName(m.D.starter(k), n).design) }, [kind, name])
      await page.waitForTimeout(name ? 750 : 350)
      list(await strand())
      if (name === 'LAYLA') await shot(`make-${kind}`)
    }
    where = 'make'
    list(await page.evaluate(common))
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), 'the page scrolls')
    // Tap a piece, swap it, take it off, take that back
    await page.evaluate(() => { const m = window.__make; m.set(m.D.withName(m.D.starter('necklace'), 'MIA').design) }); await page.waitForTimeout(900)
    const at = await page.evaluate(() => { const c = document.querySelector('.bench canvas').getBoundingClientRect(), p = window.__make.neck.probe(), i = p.row.findIndex((x) => x.key === 'glass-cherry'); return { x: p.row[i].x + c.left, y: p.row[i].y + c.top, n: window.__make.design.pieces.length } })
    await page.mouse.click(at.x, at.y); await page.waitForTimeout(250)
    expect(await page.locator('[data-edit]').isVisible(), 'a tap on a bead does not open it')
    list(await page.evaluate(common)); await shot('make-edit')
    await page.locator('.tile[data-piece=pearl][data-colour=wine]').click()
    expect(await page.evaluate(() => window.__make.design.pieces.some((p) => p.colour === 'wine')), 'swapping does not work')
    await page.locator('[data-edit] [data-do=remove]').click()
    expect(await page.evaluate(() => window.__make.design.pieces.length) === at.n - 1, 'removing does not work')
    await page.locator('[data-undo]').click()
    expect(await page.evaluate(() => window.__make.design.pieces.length) === at.n, 'undo does not work')
    await go('lost', '/nothing-here/'); list(await page.evaluate(common)); await shot('lost')
    await go('home', '/'); list(await page.evaluate(common)); list(await page.evaluate(grid, '.goods')); list(await page.evaluate(mats)); expect(await page.evaluate(longer), 'no handmade card'); list(await page.evaluate(mats))
    expect(!await page.evaluate(() => performance.getEntriesByType('resource').some((r) => /amiri|vazirmatn/.test(r.name))), 'Arabic letters are loaded without need')
    await go('system', '/design-system/'); list(await page.evaluate(common)); // last: it shows an Arabic name
    list(await page.evaluate(mats)); list(await page.evaluate(grid, '.goods'))
  } catch (e) { fail(`stopped: ${e.message.split('\n')[0]}`) }
  await page.close()
}
/** The shops of scripts/shops.mjs; steps: what is done with them. */
async function checkOwner(browser, size, steps) {
  const [width, height] = size.split('x').map(Number)
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 1000 }), page = await context.newPage()
  let where = ''
  const fail = (t) => failures.push(`${size}  ${where}  ${t}`), expect = (ok, text) => { if (!ok) fail(text) }
  page.on('pageerror', (e) => fail(`script error: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error' && !refused.has(page)) fail(`console: ${m.text()} ${m.location().url || ''}`) })
  const go = async (shop, path, name = path) => {
    where = `${shop} ${name}`
    await page.goto(shops[shop] + path); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(350)
    for (const w of [...await page.evaluate(common), ...await page.evaluate(grid, '.goods'), ...await page.evaluate(mats)]) fail(w)
    await page.screenshot({ path: join(outDir, `${size}-${shop}-${name.replace(/\W+/g, '') || 'home'}.png`), fullPage: true })
  }
  const shown = () => page.locator('[data-shelf] .item:visible').count()
  const bag = async () => { await page.locator('[data-open=bag]').click(); await page.waitForTimeout(450); for (const w of await page.evaluate(common)) fail(w) }
  const sums = async () => (await page.locator('[data-view=bag] .bag-end .bag-sum, [data-view=bag] .bag-total, [data-view=bag] .bag-total ~ .hint').allInnerTexts()).map((t) => t.replace(/\s+/g, ' '))
  try { await steps({ page, width, go, expect, bag, sums, shown, fail, shot: (n) => page.screenshot({ path: join(outDir, `${size}-${n}.png`) }), at: (w) => { where = w } }) } catch (e) { fail(`stopped: ${e.message.split('\n')[0]}`) }
  await context.close()
}
/** Round 3: eight pictures, the width, the header on top, every order of the home page. */
const shownPicture = () => { const s = document.querySelector('.gallery-in'), at = s.scrollLeft / s.clientWidth, on = [...document.querySelectorAll('.thumbs a')].map((a, i) => (a.hasAttribute('aria-current') ? i : -1)).filter((i) => i >= 0); return { at: Math.round(at * 100) / 100, on: on.join(), y: scrollY } }
async function album({ page, width, go, expect, shot, fail }) {
  for (const [path, name] of [['/', 'home'], ['/shop/', 'shop'], ['/product/cherry-bag-charm/', 'eight'], ['/make/', 'make'], ['/nothing/', 'lost']]) {
    if (name === 'lost') refused.add(page)
    await go('album', path, name)
    for (const w of [...await page.evaluate(column), ...await page.evaluate(covered)]) fail(w)
  }
  await go('album', '/product/cherry-bag-charm/', 'pictures')
  const thumbs = page.locator('.thumbs a'), is = async (i, how) => { await page.waitForFunction((n) => { const s = document.querySelector('.gallery-in'); return Math.abs(s.scrollLeft - n * s.clientWidth) < 2 }, i, { timeout: 3000 }).catch(() => {}); await page.waitForTimeout(120); const p = await page.evaluate(shownPicture); expect(p.at === i && p.on === String(i) && p.y === y, `${how}: picture ${p.at}, marked ${p.on}, page at ${p.y} not ${y}, instead of ${i}`) }
  expect(await thumbs.count() === 8, 'not eight thumbnails')
  await thumbs.nth(2).scrollIntoViewIfNeeded()
  let y = await page.evaluate(() => { scrollTo(0, Math.max(40, scrollY)); return scrollY })
  await is(0, 'first'); await thumbs.nth(2).click(); await is(2, 'a click')
  await page.keyboard.press('ArrowRight'); await is(3, 'an arrow key'); expect(await page.evaluate(() => document.activeElement.getAttribute('href')) === '#picture-4', 'the focus does not go along')
  await page.keyboard.press('End'); await is(7, 'the End key'); await shot('album-last')
  await page.waitForTimeout(700)
  const row = await page.evaluate(() => { const r = document.querySelector('.thumbs').getBoundingClientRect(), a = document.querySelector('.thumbs [aria-current]').getBoundingClientRect(); return a.left >= r.left - 1 && a.right <= r.right + 1 && a.width >= 44 && a.height >= 44 })
  expect(row, 'the marked thumbnail is out of sight or too small')
  await page.keyboard.press('ArrowRight'); await is(7, 'an arrow key at the end')
  if (width < 1000) {
    const cdp = await page.context().newCDPSession(page), b = await page.locator('.gallery-in').boundingBox(), finger = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: b.y + b.height * 0.8 }] })
    await finger('touchStart', b.x + b.width * 0.15); for (let k = 1; k <= 10; k++) { await finger('touchMove', b.x + b.width * (0.15 + k * 0.07)); await page.waitForTimeout(16) } await finger('touchEnd'); await page.waitForTimeout(500)
    await is(6, 'a swipe')
  }
  await page.locator('.gallery-in .shot:not([tabindex="-1"])').click(); expect(await page.locator('.closer[open] img').count() === 1, 'no closer look'); await page.keyboard.press('Escape')
}
/** Without scripts every picture can be reached; every order of the home page keeps its air and its parts. One shop, one size after the other. */
async function orders(browser, sizes) {
  const { base: at, call } = albumOf, names = { featured: '.strand', ready: '#ready-title', handmade: '#hand-title', make: '#make-title' }, all = Object.keys(names)
  const plain = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } }), bare = await plain.newPage()
  await bare.goto(`${at}/product/cherry-bag-charm/`); await bare.locator('.thumbs a').nth(4).click(); await bare.waitForTimeout(700)
  const seen = await bare.locator('.gallery-in .shot').nth(4).boundingBox(); if (!(seen && seen.x >= 0 && seen.x < 200)) failures.push(`without scripts  a thumbnail does not lead to its picture: ${JSON.stringify(seen)}`)
  await plain.close()
  const lists = [...all.map((_, i) => [...all.slice(i), ...all.slice(0, i)]), ['make', 'ready', 'handmade', 'featured'], ['handmade', 'featured'], ['ready', 'featured'], ['featured'], ['make'], []]
  for (const list of lists) {
    await call('PUT', '/home', { parts: [...list, ...all.filter((id) => !list.includes(id))].map((id) => ({ id, on: list.includes(id) })) })
    await Promise.all(sizes.map(async (size) => {
      const [width, height] = size.split('x').map(Number), page = await browser.newPage({ viewport: { width, height } }), fail = (t) => failures.push(`${size}  home ${list.join(' ') || 'with nothing'}  ${t}`)
      page.on('pageerror', (e) => fail(`script error: ${e.message}`))
      await page.goto(at); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(400)
      const got = await page.evaluate((n) => Object.entries(n).map(([id, q]) => [id, document.querySelector(q)?.closest('section')]).filter(([, e]) => e).map(([id, e]) => { const inner = [...e.querySelectorAll('h2, .card, .btn, .shot, .item-text, .pend.is-here .pend-row')].filter((x) => x.checkVisibility()).map((x) => x.getBoundingClientRect()), b = e.getBoundingClientRect(); return { id, top: b.top, bottom: b.bottom, first: Math.min(...inner.map((r) => r.top)), last: Math.max(...inner.filter((r) => r.bottom <= b.bottom + 1).map((r) => r.bottom)) } }).sort((a, b) => a.top - b.top), names)
      if (got.map((g) => g.id).join() !== list.join()) fail(`shows ${got.map((g) => g.id)}`)
      const foot = await page.evaluate(() => document.querySelector('.foot').getBoundingClientRect().top), least = width < 700 ? 56 : Math.min(90, width * 0.085 - 1)
      got.forEach((g, i) => { const gap = (got[i + 1]?.first ?? foot + 40) - g.last; if (gap < least || gap > 330) fail(`${Math.round(gap)} px between ${g.id} and ${got[i + 1]?.id || 'the footer'}`) })
      for (const w of [...await page.evaluate(common), ...await page.evaluate(column), ...await page.evaluate(covered)]) fail(w)
      await page.screenshot({ path: join(outDir, `${size}-order-${list.join('-') || 'none'}.png`), fullPage: true }); await page.close()
    }))
  }
  // Links in the footer: words first and on the edge of the other words, signs in one row below them
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } }); await page.goto(`${at}/shop/`)
  const links = await page.evaluate(() => { const l = (q) => [...document.querySelectorAll(q)].map((e) => e.getBoundingClientRect()); return { words: l('.foot-reach .reach > span, .foot-social .reach > span').map((b) => Math.round(b.left)), rows: new Set(l('.foot-social .is-sign').map((b) => b.top)).size, below: Math.min(...l('.foot-social .is-sign').map((b) => b.top)) >= Math.max(...l('.foot-social .reach').map((b) => b.bottom)) - 1, names: [...document.querySelectorAll('.foot-social a')].map((a) => a.getAttribute('aria-label')) } })
  if (new Set(links.words).size !== 1 || links.words.length !== 4 || links.rows !== 1 || !links.below || links.names.join('|') !== 'Facebook: صفحتنا على فيسبوك|TikTok: @example|Instagram|YouTube') failures.push(`footer links are not in order: ${JSON.stringify(links)}`)
  await page.close()
}
async function owner({ page, width, go, expect, bag, sums, shown, shot, at }) {
  // Tags, sold out, contact
  await go('dressed', '/shop/', 'shop')
  expect(await page.evaluate(() => new Set([...document.querySelectorAll('.filters fieldset, .filters .select')].map((e) => Math.round(e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2))).size === 1), 'the filters are not on one line')
  expect(await page.locator('.item-add:disabled').count() === 2, 'two pieces should be sold out')
  await page.selectOption('[name=tag]', { label: 'Gift' })
  expect(await shown() === 3 && /[?&]tag=\d+/.test(page.url()), 'the tag does not filter')
  await page.locator('.kind', { hasText: 'Necklaces' }).click()
  expect(await shown() === 1, 'tag and category do not work together')
  await page.locator('[data-open=search]').click(); await page.fill('#q', 'gift')
  expect(await page.locator('.search-list li').count() === 3, 'search does not find the tag')
  await page.keyboard.press('Escape')
  await go('dressed', '/product/cherry-bag-charm/', 'tagged')
  await page.locator('.buy-tags a', { hasText: 'Gift' }).click(); await page.waitForTimeout(350)
  expect(await shown() === 3, 'the tag of a product does not lead to its pieces')
  const foot = page.locator('.foot')
  expect(await foot.locator('.foot-reach > *').count() === 5 && await foot.locator('.foot-social a').count() === 8, 'contact or social links are missing')
  await go('dressed', '/product/heart-necklace/', 'soldout')
  expect(await page.locator('[data-add]').isDisabled() && await page.locator('.gallery .ribbon.is-gone').isVisible(), 'sold out is not marked')
  // A bag from before: one line is fine, one sold out, one gone, one hidden, one broken
  await page.evaluate(() => localStorage.setItem('ceila.bag', JSON.stringify([{ slug: 'cherry-bag-charm', qty: 2 }, { slug: 'heart-necklace', qty: 1 }, { slug: 'never-there', qty: 1 }, { slug: 'cherry-mug', qty: 1 }, 5])))
  await go('dressed', '/shop/', 'bagged'); at('dressed bag')
  await bag()
  expect(await page.locator('.bag-line').count() === 2 && await page.locator('.bag-line.is-gone').count() === 1, 'the old bag is not put in order')
  expect((await sums()).join('|') === 'Goods $48|Shipping $4.50|Total $52.50|Two to four days', `the sums say ${await sums()}`)
  await shot('dressed-bag')
  await page.locator('.bag-line.is-gone [data-do=remove]').click()
  expect(await page.locator('.bag-line').count() === 1, 'a sold-out line cannot be taken out')
  // A dearer pearl is dearer in the customiser at once
  await go('dressed', '/make/?base=necklace', 'make')
  expect(await page.textContent('[data-total]') === '$75', `the necklace costs ${await page.textContent('[data-total]')}`)

  // Nothing, one, many
  for (const path of ['/', '/shop/']) await go('empty', path)
  expect(await page.locator('.own').isVisible() && !await page.locator('[data-empty]').isVisible() && !await page.locator('.filters').isVisible(), 'the empty shop is not in order')
  for (const path of ['/', '/shop/', '/product/piece-14/']) await go('single', path)
  expect(await page.locator('.gallery .shot').count() === 1 && await page.locator('.also').count() === 1, 'the only product is not in order')
  for (const path of ['/', '/shop/', '/product/cherry-bag-charm/']) await go('many', path)
  at('many shop')
  await page.goto(`${shops.many}/shop/`)
  expect(await shown() === 60, `${await shown()} of 60 products`)
  if (width < 1180) expect(await page.evaluate(() => document.querySelector('.filters').offsetHeight < 64), 'the filters take more than one line')
}
/** The shop that is open for orders: ribbons, tags, the charm strand, the news, the coupon and the order. */
const refused = new Set() // pages where an answer is refused on purpose
async function busy({ page, width, go, expect, bag, sums, shown, shot, at, fail }) {
  const text = async (q) => (await page.locator(q).first().innerText()).replace(/\s+/g, ' ').trim(), look = async () => { for (const w of await page.evaluate(common)) fail(w) }
  // The news: the bar, and once the pop-up with a code to copy
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await go('busy', '/shop/', 'news')
  expect(/Free gift wrap/.test(await text('.bar')), 'no bar')
  expect(await page.locator('.gift[open]').count() === 0, 'the pop-up comes before she has seen anything')
  await page.mouse.move(width / 2, 260); await page.mouse.wheel(0, 500)
  await page.waitForSelector('.gift[open]', { timeout: 15000 }); await page.waitForTimeout(500); await look(); await shot('busy-popup')
  await page.locator('.gift [data-copy]').click(); await page.waitForTimeout(150)
  expect(await page.evaluate(() => navigator.clipboard.readText()) === 'SPRING10', 'the code is not copied')
  await page.keyboard.press('Escape'); await page.locator('.bar button').click()
  // Ribbons and tags
  await go('busy', '/shop/', 'shop')
  expect(await page.locator('.bar:visible').count() === 0, 'the bar comes back')
  const ribbons = await page.evaluate(() => [...document.querySelectorAll('.item .ribbon')].map((e) => e.classList.contains('is-gone')))
  expect(ribbons.filter((x) => !x).length === 3 && ribbons.filter((x) => x).length === 1, `the ribbons are not right: ${ribbons}`)
  expect(/Now \$18.*\$24/.test((await page.locator('[data-slug=cherry-bag-charm] .ptag').textContent()).replace(/\s+/g, ' ')), 'the tag does not say both prices')
  expect(await page.evaluate(() => [...document.querySelectorAll('.ribbon > span')].every((e) => e.offsetWidth < e.parentNode.offsetWidth * 0.86)), 'the words do not fit the ribbon')
  await page.selectOption('[name=tag]', { label: 'On sale' })
  expect(await shown() === 3, `on sale: ${await shown()} pieces`)
  await page.locator('[data-open=search]').click(); await page.fill('#q', 'name'); await page.waitForTimeout(300); at('busy search'); await look()
  expect(await page.locator('.search-list .ptag').count() >= 1, 'no tag in the search'); await shot('busy-search'); await page.keyboard.press('Escape')
  // The sale goes along while she builds
  await go('busy', '/product/name-bracelet/', 'product')
  const dollars = async (q) => +(await text(q)).replace(/[^\d.]/g, ''), plain = await dollars('.buy [data-now]')
  await page.fill('#piece-name', 'maya'); await page.waitForTimeout(500)
  const now = await dollars('.buy [data-now]'), was = await dollars('.buy [data-was]')
  expect(now > plain && Math.abs(now - was * 0.85) < 0.011, `the sale does not follow the name: ${now} of ${was}`)
  await page.click('[data-more]'); await page.waitForURL(/make/); await page.waitForTimeout(700); at('busy make'); await look(); await shot('busy-make')
  expect(await dollars('[data-now]') === now && /from=name-bracelet/.test(page.url()), 'the customiser forgets the sale')
  await page.click('[data-add]'); await page.waitForSelector('#bag[open]')
  expect((await page.evaluate(() => JSON.parse(localStorage.getItem('ceila.bag')))).every((l) => l.slug === 'name-bracelet' && l.design), 'product and design do not stay together')
  await page.evaluate(() => localStorage.setItem('ceila.bag', JSON.stringify([{ slug: 'cherry-bag-charm', qty: 1 }, { slug: 'heart-necklace', qty: 1 }, { slug: 'cherry-mug', qty: 1 }])))

  // The charm strand
  await go('busy', '/?probe', 'home')
  await page.waitForFunction(() => window.__hero?.strand)
  const strand = () => page.evaluate(() => window.__hero.strand.probe())
  const still = async () => { await page.waitForTimeout(60); await page.waitForFunction(() => { const p = window.__hero.strand.probe(); return p.pos === p.goal }, null, { timeout: 12000 }).catch(async () => { const { pos, goal, busy } = await strand(); throw Error(`the strand does not come to rest: ${JSON.stringify({ pos, goal, busy })}`) }) }
  const middle = async () => { const at = await page.evaluate(() => { document.querySelector('[data-charms]').scrollIntoView({ block: 'center', behavior: 'instant' }); const b = document.querySelector('[data-view]').getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(Math.min(innerHeight - 60, Math.max(110, b.top + 180))) } }); await page.waitForTimeout(200); return at }
  const m = await middle(); await still(); await look(); await shot('busy-strand')
  expect(await page.locator('[data-charms] li h3').count() === 6, 'not six pieces on the strand')
  await page.locator('[data-turn="1"]').click(); await still(); expect((await strand()).here === 1, 'the button does not turn the strand')
  await page.locator('[data-turn="-1"]').focus(); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await still(); expect((await strand()).here === 5, 'the arrow keys do not turn it, or it does not go round')
  const n = await middle(), { step } = await strand()
  await page.mouse.move(n.x, n.y); await page.mouse.down(); await page.mouse.move(n.x - step, n.y + 4, { steps: 8 }); await page.waitForTimeout(120); await page.mouse.up(); await still()
  expect((await strand()).here === 0 && /probe/.test(page.url()), `a drag brings piece ${(await strand()).here}`)
  if (width < 1000) {
    // A thumb: upright the page goes past, sideways the strand goes
    const cdp = await page.context().newCDPSession(page), y = () => page.evaluate(() => scrollY)
    const finger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
    const swipe = async (dx, dy) => { await finger('touchStart', n.x, n.y); for (let k = 1; k <= 10; k++) { await finger('touchMove', n.x + (dx * k) / 10, n.y + (dy * k) / 10); await page.waitForTimeout(16) } await finger('touchEnd'); await page.waitForTimeout(200) }
    const y0 = await y(); await swipe(0, 160); expect(y0 - await y() > 110 && (await strand()).here === 0, `the strand holds the page: ${y0 - await y()} px`)
    await middle(); const y1 = await y(); await swipe(-Math.round(step * 0.8), 6); await still(); expect((await strand()).here === 1 && Math.abs(await y() - y1) < 3, `a swipe brings piece ${(await strand()).here}`)
  }

  // The bag, a wrong and a right coupon, the form, an order
  await go('busy', '/shop/', 'bagged'); at('busy bag'); await bag()
  expect(await page.locator('.bag-line').count() === 3 && await page.locator('.bag-line.is-gone').count() === 1, 'the sold-out line is not marked')
  await page.fill('#coupon', 'nothing'); await page.click('[data-coupon-use]'); await page.waitForFunction(() => document.querySelector('#coupon-says')?.textContent)
  expect(await page.inputValue('#coupon') !== '', 'the wrong code is thrown away')
  await page.fill('#coupon', 'spring10'); await page.keyboard.press('Enter'); await page.waitForSelector('[data-coupon-off]'); await look(); await shot('busy-bag')
  expect((await sums()).join('|') === 'Goods $60|Sale −$6|SPRING10 10% off −$5.40|Shipping $4.50|Total $53.10|Two to four days', `the sums say ${(await sums()).join('|')}`)
  await page.click('[data-order]'); at('busy form'); await page.click('.order [type=submit]'); await page.waitForTimeout(150); await look(); await shot('busy-form')
  expect(await page.locator('.order [aria-invalid]').count() === 4, 'an empty form is not refused')
  expect(await page.evaluate(() => document.activeElement.id) === 'order-name' && (await page.$$eval('.order .field-label', (l) => l.map((x) => x.textContent.split(' ')[0]))).join() === 'Your,Email,Phone,Address,Anything', 'the form is not in its order, or the first mistake has no focus')
  // The phone: where the shop is at first; a number that says its country sets it; what she chose stays
  const land = () => page.inputValue('.order [name=country]')
  expect(await page.waitForFunction(() => document.querySelector('.order [name=country]').value === 'GB', null, { timeout: 5000 }).catch(() => null) && await page.locator('.order [name=country] option').count() > 230, `the country starts as "${await land()}"`)
  // The code is written over the select: it can be read at rest, under the pointer, while the list has the focus, and beside a number being typed
  const code = page.locator('.order .is-code'), dark = async (how) => { await page.waitForTimeout(250); const b = await code.boundingBox(), { channels } = await sharp(await page.screenshot({ clip: { x: b.x + 14, y: b.y + 12, width: b.width - 54, height: b.height - 24 } })).stats(); expect(channels[1].min < 90, `the country code cannot be read ${how}`) }
  await code.scrollIntoViewIfNeeded(); await dark('at rest'); await code.hover(); await dark('under the pointer'); await page.focus('.order [name=country]'); await dark('with the focus'); await page.mouse.move(2, 2); await dark('with the focus alone'); await page.focus('#order-phone'); await dark('beside the number')
  await page.fill('#order-phone', '٠٠٩٦٣ ٩٣٣ ١١١'); expect(await land() === 'SY', `00963 is taken for ${await land()}`)
  await page.fill('#order-email', 'layla@example'); await page.click('.order [type=submit]'); await page.waitForTimeout(100)
  expect(await page.evaluate(() => ['email', 'phone'].map((k) => document.getElementById(`order-${k}-wrong`).textContent).join('|')) === 'Write an email address like name@example.com.|This number does not look complete. Look at it once more, and at its country.', 'a wrong email or half a number is not said'); await look(); await shot('busy-form-wrong')
  await page.selectOption('.order [name=country]', 'TR'); expect(await page.inputValue('#order-phone') === '933111', `another country leaves "${await page.inputValue('#order-phone')}"`)
  await page.fill('#order-phone', '0532 111 22 33'); expect(await land() === 'TR', 'the country she chose does not stay')
  // The same after a reload, however late the answer about her country comes
  let late = 0; await page.route('**/api/shop/country', async (r) => { late++; await new Promise((ok) => setTimeout(ok, 400)); await r.fulfill({ json: { country: 'FR' } }) })
  await page.reload(); await bag(); await page.click('[data-order]'); await page.waitForFunction(() => document.querySelector('.order [name=country]').value); await page.waitForTimeout(600)
  expect(await land() === 'TR' && await page.inputValue('#order-phone') === '0532 111 22 33', `after a reload the country is ${await land()}`)
  await page.evaluate(() => sessionStorage.clear()); await page.reload(); await bag(); await page.click('[data-order]'); await page.waitForFunction(() => document.querySelectorAll('.order [name=country] option').length > 1); await page.selectOption('.order [name=country]', 'LB'); await page.waitForTimeout(700)
  expect(late > 0 && await land() === 'LB', `a late answer changes what she chose to ${await land()}`)
  const typed = { name: 'ليلى مثال', email: 'layla@example.com', phone: '+44 7700 900111', address: '1 Example Street' }
  for (const [k, v] of Object.entries(typed)) await page.fill(`#order-${k}`, v)
  refused.add(page)
  await page.route('**/api/shop/orders', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }), { times: 1 })
  await page.click('.order [type=submit]'); await page.waitForFunction(() => document.querySelector('[data-order-says]').textContent)
  expect(await page.inputValue('#order-name') === typed.name && await page.inputValue('#order-address') === typed.address, 'an error costs her what she typed')
  await page.click('.order [type=submit]'); await page.waitForSelector('.done', { timeout: 6000 }); await page.waitForTimeout(300); at('busy sent'); await look(); await shot('busy-sent')
  expect(/CE-[A-Z0-9]{4}/.test(await text('.done-tag')) && /wa\.me/.test(await page.getAttribute('.done-chat', 'href')), 'no number, or no way to write')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ceila.bag')).every((l) => l.slug === 'cherry-mug')), 'the bag is not empty after the order')

  // Her link: on the thank-you view, in the bag until the order has ended, and the page behind it, with and without scripts
  const link = await page.inputValue('#done-link'), path = new URL(link).pathname; expect(/^https:\/\/ceila\.saltimedia\.com\/order\/[\w-]{32}$/.test(link), `the link is ${link}`)
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']); await page.click('[data-copy-link]'); await page.waitForFunction(() => document.querySelector('[data-copy-link]').textContent === 'Copied')
  const asked = []; page.on('request', (r) => { if (/\/seen$/.test(r.url())) asked.push(r.url()) })
  await go('busy', path, 'order'); at('busy order'); await look(); await shot('busy-order')
  expect(await text('.thread .is-now') === 'Received' && await page.locator('.track-line').count() === 2 && !/ليلى|layla@|7700 900111|1 Example Street\b(?!\nLondon)/.test(await page.locator('.track').innerText()), 'the page of the order is not right, or says too much')
  expect(asked.length === 0 && await page.locator('[data-popup]').count() === 0, 'the page of an order is counted, or a card lies over it')
  const noScript = await page.context().browser().newContext({ javaScriptEnabled: false, viewport: page.viewportSize() }), bare = await noScript.newPage(); await bare.goto(new URL(path, page.url()).href)
  expect(await bare.locator('.track-line').count() === 2 && await bare.locator('.thread .is-now').textContent() === 'Received', 'the page of the order needs scripts'); await noScript.close()
  await bag(); expect(/^Follow your order CE-/.test(await text('.bag-follow .link')) && await page.getAttribute('.bag-follow .link', 'href') === path, 'the bag does not keep the link'); await look(); await shot('busy-follow')
  await busyCall('PATCH', `/orders/${(await text('.bag-follow .link')).slice(-7)}`, { state: 'done' })
  await go('busy', path, 'order-done'); at('busy order done'); await look(); await shot('busy-order-done'); expect(await text('.track h1') === 'This order is complete' && !/CE-|\$/.test(await page.locator('.track').innerText()), 'an order that is complete still says something')
  await bag(); await page.waitForFunction(() => !document.querySelector('.bag-follow'), null, { timeout: 4000 }).catch(() => fail('the link stays in the bag after the order is complete'))
}
async function arabic({ page, go, expect, bag, shot, fail }) {
  // Arabic and mixed words: her words turn, the card and the price do not; the letters have their own faces, and room
  const faces = () => [...document.fonts].filter((f) => /Amiri|Vazir/.test(f.family) && f.status === 'loaded').length === 2
  for (const [path, name] of [['/', 'home'], ['/shop/', 'shop'], ['/product/cherry-bag-charm/', 'product'], ['/product/heart-necklace/', 'mixed'], ['/product/name-bracelet/', 'yours']]) {
    await go('arabic', path, name)
    expect(await page.waitForFunction(faces, null, { timeout: 5000 }).catch(() => null), 'the Arabic letters are not loaded')
    for (const w of await page.evaluate(() => {
      const wrong = []
      for (const e of document.querySelectorAll('[data-rtl]')) { const s = getComputedStyle(e); if (e.checkVisibility() && parseFloat(s.lineHeight) < 1.5 * parseFloat(s.fontSize)) wrong.push(`no room for the marks: ${e.textContent.slice(0, 20)}`) }
      const seen = (i) => i.checkVisibility(), at = (i, c) => Math.round(i.querySelector(c).getBoundingClientRect().left - i.getBoundingClientRect().left)
      for (const g of document.querySelectorAll('.goods:not(.has-lead)')) if (new Set([...g.querySelectorAll('.item')].filter(seen).map((i) => at(i, '.item-price'))).size > 1) wrong.push('the prices do not stand on one edge')
      return wrong
    })) fail(w)
  }
  await go('arabic', '/shop/', 'shop')
  await page.locator('[data-open=search]').click()
  for (const [q, n] of [['زجاجيه', 1], ['سِوار', 1], ['هديه', 2], ['اساور', 1], ['פפיון', 1]]) { await page.fill('#q', q); expect(await page.locator('.search-list li').count() === n, `search "${q}" finds ${await page.locator('.search-list li').count()}, not ${n}`) }
  await page.fill('#q', 'قلب'); await page.waitForTimeout(400); await shot('arabic-search')
  await page.keyboard.press('Escape')
  await page.evaluate(() => localStorage.setItem('ceila.bag', JSON.stringify([{ slug: 'cherry-bag-charm', qty: 1 }, { slug: 'heart-necklace', qty: 2 }])))
  await go('arabic', '/shop/', 'bagged'); await bag(); await shot('arabic-bag')
}
const run = async (size, what, steps) => { const b = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] }); await what(b, size, steps); await b.close() }
// Two turns, so that the machine keeps up with what moves
await Promise.all(SIZES.flatMap((s) => [run(s, check), ...(shops.dressed ? [run(s, checkOwner, arabic)] : [])]))
if (shops.dressed) await Promise.all(SIZES.flatMap((s) => [owner, busy].map((steps) => run(s, checkOwner, steps))))
if (shops.album) await Promise.all([...SIZES.map((s) => run(s, checkOwner, album)), ...(only ? [] : ['2560x1300', '1366x768'].map((s) => run(s, checkOwner, album)))])
if (shops.album) await run(only ? SIZES : ['390x844', '820x1180', '1440x900', '2560x1300'], orders)
await Promise.all(servers.map((s) => s.close()))
console.log(failures.length ? failures.join('\n') : 'all well')
console.log(`${SIZES.length} sizes, ${failures.length} failures. Pictures: ${outDir}`)
process.exit(failures.length ? 1 : 0)
