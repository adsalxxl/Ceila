// Checks shop, product, customiser, bag, search and the lost page at six sizes, in under a minute.
// Then what the owner can do to the store: tags, sold out, contact, shipping, Arabic and mixed words, and shops of 0, 1 and 60 products (scripts/shops.mjs).
//   node scripts/check-pages.mjs [http://localhost:8080] [--out DIR] [--only 390x844,1440x900]
// Fails on: sideways scroll, script errors, missing pictures (except photographs still to come), a crooked grid, text out of
// its box, targets under 44 px, a buy column or a customiser that does not fit the window, a strand cut off, a wrong price.
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'

const args = process.argv.slice(2)
const opt = (name) => { const i = args.indexOf(name); return i < 0 ? null : args.splice(i, 2)[1] }
const outDir = opt('--out') || mkdtempSync(join(tmpdir(), 'pages-')), only = opt('--only')
let base = args.find((a) => a.startsWith('http')), servers = []
// Without an address: a server of its own, and more shops the owner could have made (with an address only the first part runs).
let shops = {}
if (!base) {
  const { serve } = await import('./serve.mjs'), { SHOPS } = await import('./shops.mjs')
  const [first, ...others] = await Promise.all([serve(), ...Object.values(SHOPS).map((s) => serve(s))])
  servers = [first, ...others]
  base = first.base
  shops = Object.fromEntries(Object.keys(SHOPS).map((k, i) => [k, others[i].base]))
}
mkdirSync(outDir, { recursive: true })
const SIZES = ['320x568', '390x844', '820x1180', '844x390', '1440x900', '1920x1080'].filter((s) => !only || only.split(',').includes(s))
const failures = []

// In the page: what is wrong anywhere
const common = () => {
  const wrong = [], W = document.documentElement.clientWidth
  if (document.documentElement.scrollWidth > W) wrong.push(`sideways scroll: ${document.documentElement.scrollWidth} in ${W}`)
  for (const im of document.images) if (im.complete && !im.naturalWidth && im.checkVisibility()) wrong.push(`picture missing: ${im.getAttribute('src')}`)
  for (const e of document.querySelectorAll('a, button, input, select')) {
    if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || e.closest('.sr, .skip, .bench-list') || e.matches('.sr, .skip')) continue
    const label = e.closest('label'), b = (label || e).getBoundingClientRect()
    if (!b.width || e.closest('.item-name, .hand-lily, .bag-text')) continue // the whole card, or a link in a line of text
    if (b.height < 43.5 || b.width < 43.5) wrong.push(`small target ${Math.round(b.width)}x${Math.round(b.height)}: ${(e.getAttribute('aria-label') || e.textContent || e.name).trim().slice(0, 30)}`)
  }
  for (const e of document.querySelectorAll('h1, h2, .btn, .item-name, .item-row, .opt span, .kind4 b, .tabs button, .pay')) if (e.checkVisibility({ visibilityProperty: true }) && !e.closest('.sr') && getComputedStyle(e).position !== 'absolute' && e.scrollWidth > e.clientWidth + 1 && e.clientWidth) wrong.push(`text out of its box: ${e.textContent.trim().slice(0, 40)}`)
  const sort = document.querySelector('.filters > .select')?.getBoundingClientRect()
  if (sort?.width && W >= 1180) for (const e of document.querySelectorAll('.filters-in label, .filters-in .select')) if (e.getBoundingClientRect().right > sort.left) wrong.push(`filter lies under the sorting: ${e.textContent.trim().slice(0, 20)}`)
  return [...new Set(wrong)]
}
// The grid: columns on one left edge, everything in a row on one line, one ratio, even gaps
const grid = (sel) => {
  const wrong = []
  for (const g of document.querySelectorAll(sel)) {
    const lead = g.classList.contains('has-lead'), items = [...g.querySelectorAll('.item')].filter((i) => i.checkVisibility()).slice(lead ? 1 : 0)
    const rows = new Map(), cols = new Set()
    for (const i of items) {
      const p = i.querySelector('.shot').getBoundingClientRect(), k = Math.round(p.top)
      if (Math.abs(p.width / p.height - 0.8) > 0.01) wrong.push(`picture is not 4:5: ${i.dataset.slug}`)
      cols.add(Math.round(p.left)); rows.set(k, [...(rows.get(k) || []), i])
    }
    // Cards of a row: one top, one foot
    const tops = new Map(); for (const i of items) { const b = i.getBoundingClientRect(), k = Math.round(b.top); tops.set(k, [...(tops.get(k) || []), Math.round(b.bottom)]) }
    for (const f of tops.values()) if (Math.max(...f) - Math.min(...f) > 1) wrong.push(`cards of a row end at ${[...new Set(f)]}`)
    if (!lead && cols.size > getComputedStyle(g).gridTemplateColumns.split(' ').length) wrong.push(`pictures on ${cols.size} left edges`)
    for (const row of rows.values()) for (const part of ['.item-name', '.item-price', '.item-add']) {
      const y = new Set(row.map((i) => Math.round(i.querySelector(part).getBoundingClientRect().top)))
      if (y.size > 1) wrong.push(`${part} not on one line: ${[...y]}`)
    }
  }
  return wrong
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
    list(await page.evaluate(common)); list(await page.evaluate(grid, '.goods')); await shot('shop')
    const want = width >= 1100 ? 4 : width >= 700 ? 3 : 2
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
        const before = await page.textContent('[data-price]')
        await page.fill('#piece-name', 'alexandrina'); await page.waitForTimeout(900)
        expect(await page.textContent('[data-price]') !== before, 'the price does not follow the name')
      }
      list(await page.evaluate(common)); list(await page.evaluate(grid, '.goods')); await shot(slug)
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
    await go('home', '/'); list(await page.evaluate(common)); list(await page.evaluate(grid, '.goods'))
    expect(!await page.evaluate(() => performance.getEntriesByType('resource').some((r) => /amiri|vazirmatn/.test(r.name))), 'Arabic letters are loaded without need')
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
  page.on('console', (m) => { if (m.type() === 'error') fail(`console: ${m.text()} ${m.location().url || ''}`) })
  const go = async (shop, path, name = path) => {
    where = `${shop} ${name}`
    await page.goto(shops[shop] + path); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(350)
    for (const w of [...await page.evaluate(common), ...await page.evaluate(grid, '.goods')]) fail(w)
    await page.screenshot({ path: join(outDir, `${size}-${shop}-${name.replace(/\W+/g, '') || 'home'}.png`), fullPage: true })
  }
  const shown = () => page.locator('[data-shelf] .item:visible').count()
  const bag = async () => { await page.locator('[data-open=bag]').click(); await page.waitForTimeout(450); for (const w of await page.evaluate(common)) fail(w) }
  const sums = async () => (await page.locator('.bag-end > div p').allInnerTexts()).map((t) => t.replace(/\s+/g, ' '))
  try { await steps({ page, width, go, expect, bag, sums, shown, fail, shot: (n) => page.screenshot({ path: join(outDir, `${size}-${n}.png`) }), at: (w) => { where = w } }) } catch (e) { fail(`stopped: ${e.message.split('\n')[0]}`) }
  await context.close()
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
  expect(await page.locator('[data-add]').isDisabled() && await page.locator('.buy .gone').isVisible(), 'sold out is not marked')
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
  expect(await page.locator('.own').isVisible() && !await page.locator('.empty').isVisible() && !await page.locator('.filters').isVisible(), 'the empty shop is not in order')
  for (const path of ['/', '/shop/', '/product/piece-14/']) await go('single', path)
  expect(await page.locator('.gallery .shot').count() === 1 && await page.locator('.also').count() === 1, 'the only product is not in order')
  for (const path of ['/', '/shop/', '/product/cherry-bag-charm/']) await go('many', path)
  at('many shop')
  await page.goto(`${shops.many}/shop/`)
  expect(await shown() === 60, `${await shown()} of 60 products`)
  if (width < 1180) expect(await page.evaluate(() => document.querySelector('.filters').offsetHeight < 64), 'the filters take more than one line')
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
await Promise.all(SIZES.map((s) => run(s, check)))
if (shops.dressed) await Promise.all(SIZES.flatMap((s) => [owner, arabic].map((steps) => run(s, checkOwner, steps))))
await Promise.all(servers.map((s) => s.close()))
console.log(failures.length ? failures.join('\n') : 'all well')
console.log(`${SIZES.length} sizes, ${failures.length} failures. Pictures: ${outDir}`)
process.exit(failures.length ? 1 : 0)
