// Runs the shop the way its owner does, against the real server, on a phone and on a computer. Three parts per size, each with a
// server, a folder and browsers of its own, all at the same time: under a minute.
//   node scripts/check-admin.mjs [--only 390x844] [--out DIR] [--no-build]
// Pictures of what went wrong are in the folder it names at the end.
import { execFileSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { SOUND } from './sound.mjs'

const root = resolve(import.meta.dirname, '..'), args = process.argv.slice(2)
const opt = (n) => { const i = args.indexOf(n); return i < 0 ? null : args.splice(i, 2)[1] }
const only = opt('--only'), out = opt('--out') || mkdtempSync(join(tmpdir(), 'admin-'))
mkdirSync(out, { recursive: true })
if (!args.includes('--no-build') || !existsSync(join(root, 'dist'))) execFileSync('npm', ['run', 'build'], { cwd: root, stdio: 'ignore' })

const SIZES = [['390x844', true], ['1440x900', false]].filter(([s]) => !only || only === s)
const started = Date.now(), wrong = [], HALVES = ['products', 'shop', 'arabic']
const freePort = () => new Promise((r) => { const s = createServer().listen(0, () => { const { port } = s.address(); s.close(() => r(port)) }) })

// Photos: one of 12 MP as a phone writes it (lying, with the note "turn me"), a PNG, an iPhone HEIC in name and first bytes, a text.
const plate = (width, height, a, b) => sharp({ create: { width, height, channels: 3, background: a } }).composite([{ input: { create: { width: Math.round(width / 3), height: Math.round(height / 3), channels: 3, background: b } }, left: 40, top: 40 }])
const FILES = {
  phone: { name: 'IMG_0001.jpg', mimeType: 'image/jpeg', buffer: await plate(4000, 3000, '#d9a0a8', '#7a1238').withMetadata({ orientation: 6 }).jpeg({ quality: 97 }).toBuffer() },
  second: { name: 'second.png', mimeType: 'image/png', buffer: await plate(1200, 1200, '#f2dccd', '#4f5b22').png().toBuffer() },
  heic: { name: 'IMG_0002.HEIC', mimeType: 'image/heic', buffer: Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic\0\0\0\0mif1heic'), randomBytes(4000)]) },
  text: { name: 'list.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a photo at all, only words') },
}

/** What makes the card look like it does: compared between the preview and the store. */
function LOOKS(card) {
  const pick = (s, keys) => { const e = s ? card.querySelector(s) : card, c = e && getComputedStyle(e); return c && Object.fromEntries(keys.map((k) => [k, c[k]])) }
  return {
    card: pick('', ['backgroundColor', 'borderTopColor', 'borderTopWidth', 'boxShadow']), name: pick('.item-name', ['fontFamily', 'fontSize', 'lineHeight', 'color', 'fontWeight', 'direction', 'textAlign']),
    text: pick('.item-text', ['fontSize', 'lineHeight', 'color', 'direction', 'textAlign']), price: pick('.item-price', ['fontSize', 'fontWeight', 'color']),
    add: pick('.item-add', ['backgroundColor', 'color', 'fontWeight', 'minHeight', 'borderTopLeftRadius']), shot: pick('.shot', ['aspectRatio', 'backgroundImage']),
  }
}
/** With a finger on the phone (touch events through the browser itself), with the mouse on the computer. */
async function drag(page, phone, from, to, hold = false) {
  await from.scrollIntoViewIfNeeded()
  const a = await from.boundingBox(), b = await to.boundingBox()
  const p = [a.x + a.width / 2, a.y + a.height / 2], q = [b.x + b.width / 2, b.y + b.height / 2]
  const way = Array.from({ length: 12 }, (_, i) => [p[0] + ((q[0] - p[0]) * (i + 1)) / 12, p[1] + ((q[1] - p[1]) * (i + 1)) / 12])
  if (phone) {
    const cdp = await page.context().newCDPSession(page), send = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] })
    await send('touchStart', p); if (hold) await page.waitForTimeout(400)
    for (const w of way) { await send('touchMove', w); await page.waitForTimeout(25) }
    await page.waitForTimeout(120); await send('touchEnd')
  } else {
    await page.mouse.move(...p); await page.mouse.down()
    for (const w of way) { await page.mouse.move(...w); await page.waitForTimeout(25) }
    await page.waitForTimeout(120); await page.mouse.up()
  }
  await page.waitForTimeout(100)
}

async function run(size, phone, half) {
  const [width, height] = size.split('x').map(Number)
  const dir = mkdtempSync(join(tmpdir(), 'ceila-admin-')), port = await freePort(), base = `http://localhost:${port}`
  const login = { user: 'owner', pass: randomBytes(9).toString('base64url') }
  // Throwaway login, and nothing of this machine's own settings.
  const settings = { PATH: process.env.PATH, NODE_ENV: 'development', PORT: String(port), DATA_DIR: dir, ADMIN_USERNAME: login.user, ADMIN_PASSWORD: login.pass }
  const server = spawn(process.execPath, ['server/index.js'], { cwd: root, env: settings, stdio: ['ignore', 'pipe', 'pipe'] })
  let serverSays = ''
  for (const s of [server.stdout, server.stderr]) s.on('data', (d) => { serverSays += d })
  // The store has a browser of its own: headless Chromium gives hardly any frames to a page behind another one.
  const [browser, other] = await Promise.all([0, 1].map(() => chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] })))
  let page, step = 'start', steps = 0
  const fail = async (t) => { wrong.push(`${size}, ${step}: ${t}`); if (page) await page.screenshot({ path: join(out, `${size}-${step.replace(/\W+/g, '-')}.png`) }).catch(() => {}) }
  const is = async (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) await fail(`${what}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`) }
  const yes = async (v, what) => { if (!v) await fail(what) }
  try {
    for (let i = 0; ; i++) {
      try { if ((await fetch(base + '/healthz')).ok) break } catch { /* not yet */ }
      if (i > 100) throw new Error('the server does not start: ' + serverSays)
      await new Promise((r) => setTimeout(r, 100))
    }
    const [context, visitor] = await Promise.all([browser, other].map((b) => b.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone, reducedMotion: 'reduce' })))
    // A speck that never rests, so that frames keep coming.
    for (const c of [context, visitor]) { c.setDefaultTimeout(5000); await c.addInitScript(() => addEventListener('DOMContentLoaded', () => { const e = document.createElement('i'); e.animate([{ opacity: 0 }, { opacity: 0.01 }], { duration: 200, iterations: Infinity }); e.className = 'sr'; document.body.append(e) })) }
    page = await context.newPage()
    const shop = await visitor.newPage()
    for (const p of [page, shop]) {
      p.on('pageerror', (e) => fail(`script error: ${e.message}`))
      p.on('dialog', (d) => { fail(`browser pop-up: ${d.message()}`); d.dismiss().catch(() => {}) })
      p.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d|net::ERR_|^Blocked /.test(m.text())) fail(`console: ${m.text()}`) })
    }
    const $ = (s) => page.locator(s), press = (name, within = page) => within.getByRole('button', { name, exact: true }).click()
    const label = (name) => page.getByLabel(name, { exact: true }), text = (t) => page.getByText(t).first().waitFor()
    const said = (t) => page.locator('#toasts', { hasText: t }).waitFor()
    const row = (name) => $('.row').filter({ has: page.locator('.row-name', { hasText: name }) }).first()
    const open = (h) => page.evaluate((x) => { location.hash = x }, h)
    // The five places are in the bar of the phone, the others behind More; the computer has all of them at the side.
    const place = async (name) => {
      const at = page.locator('.nav').getByRole('link', { name: new RegExp(`^${name}`) })
      if (await at.isVisible()) return at.click()
      await page.locator('.nav').getByRole('link', { name: 'More' }).click(); await page.locator('.places').getByRole('link', { name: new RegExp(`^${name}`) }).click()
    }
    const names = () => page.locator('.rows .row-name').allTextContents()
    const store = (path = '/shop/') => shop.goto(base + path, { waitUntil: 'domcontentloaded' })
    const storeNames = async () => { await store(); return shop.locator('.goods .item-name').allTextContents() }
    // A message from before must not count for what comes now.
    const quiet = () => page.evaluate(() => document.getElementById('toasts').replaceChildren())
    const act = async (name, what) => { await quiet(); await row(name).locator('.row-more').click(); await page.locator('dialog.menu').getByText(what, { exact: true }).click() }
    const answer = async (what) => { await quiet(); await page.locator('dialog.ask').getByRole('button', { name: what, exact: true }).click() }
    const save = async () => { await quiet(); await page.locator('.save-bar').getByRole('button', { name: 'Save', exact: true }).click() }
    const api = (path) => page.evaluate((p) => fetch('/api/admin' + p).then((r) => r.json()), path)
    const howMany = async (name) => (await api('/products')).products.filter((p) => p.name === name).length
    const signIn = async (where, user, pass) => { if (user !== null) await where.locator('[name=username]').fill(user); await where.locator('[name=password]').fill(pass); await where.locator('button[type=submit]').click() }
    const sound = async () => { for (const t of await page.evaluate(SOUND)) await fail(t) }
    /** One part of the work. When it breaks, the next one starts again from the list. */
    const part = async (name, f) => {
      step = name; steps++; const t = Date.now()
      try { await f() } catch (e) {
        await fail(e.message.split('\n').slice(0, 3).join(' '))
        await context.setOffline(false); await page.unrouteAll({ behavior: 'ignoreErrors' })
        await page.evaluate(() => localStorage.clear()).catch(() => {}); await page.goto('about:blank'); await page.goto(base + '/admin/#/products')
        const there = page.locator('.rows, .sign-form').first(); await there.waitFor()
        if (await $('.sign-form').count()) { await signIn(page, login.user, login.pass); await $('.rows').waitFor() }
      }
      if (args.includes('--times')) console.log(`${size} ${name}: ${Date.now() - t} ms`)
    }

    await part('sign in', async () => {
      await page.goto(base + '/admin/'); await $('.sign-form').waitFor(); await sound()
      await $('button[type=submit]').click(); await text('Type your name.')
      await signIn(page, login.user, 'not the password'); await text('do not go together')
      await press('Show password'); await is(await $('[name=password]').getAttribute('type'), 'text', 'the password can be seen')
      await signIn(page, login.user, login.pass); await $('.rows .row').first().waitFor(); await sound()
    })

    if (half === 'products') {
    await part('add a product', async () => {
      await page.getByRole('link', { name: 'Add product' }).click(); await label('Name').waitFor()
      await save(); await text('Give it a name.'); await text('3 things need a look')
      const t = Date.now(), pick = $('input[type=file][multiple]')
      await pick.setInputFiles([FILES.heic, FILES.text]); await text('iPhone photo in a format'); await text('is not a photo we can use')
      const sent = page.waitForResponse((r) => r.url().endsWith('/photos'))
      await pick.setInputFiles([FILES.phone, FILES.second])
      const big = await (await sent).json(); await yes(big.width < big.height && big.height <= 2400, `the phone photo is upright and smaller: ${big.width}x${big.height}`)
      await label('Name').fill('Ribbon <b>charm</b>'); await label('Price').fill('24,50'); await label('Category').selectOption({ label: 'Bag charms' })
      await label('Tags').fill('Gift'); await label('Tags').press('Enter'); await label('A few words for the card').fill('A silk ribbon with one pearl bead.')
      await is(await $('.tile').count(), 2, 'photos in the form'); await sound()
      if (phone) { await press('Preview'); await sound() }
      const mine = await $('.stage .card').evaluate(LOOKS); if (phone) await press('Close', page.locator('dialog.show-card'))
      await save(); await said('It is on the store'); await yes(Date.now() - t < 20000, 'took too long')
      await is(await $('.row-name').first().textContent(), 'Ribbon <b>charm</b>', 'first in the list, as text')
      const link = await $('#toasts a').getAttribute('href'); await store(link); await yes((await shop.locator('h1').textContent()).includes('Ribbon'), 'the message links to the product')
      await store(); const card = shop.locator('.goods .item').first()
      await is([await card.locator('.item-name').textContent(), await card.locator('.item-price').textContent()], ['Ribbon <b>charm</b>', '$24.50'], 'on the store')
      if (!phone) await is(mine, await card.evaluate(LOOKS), 'the preview looks like the card of the store')
      await store('/shop/?tag=' + (await api('/tags')).tags[0].id); await shop.locator('.goods .item:visible').first().waitFor(); await is(await shop.locator('.goods .item:visible').count(), 1, 'found by its tag')
    })
    const mine = async () => (await api('/products')).products.find((p) => p.name.startsWith('Ribbon')).url

    await part('photos', async () => {
      await row('Ribbon').locator('.row-name').click(); await $('.tile').nth(1).waitFor()
      const ids = () => $('.tile img').evaluateAll((l) => l.map((i) => i.src)), was = await ids()
      await $('.tile-btn').nth(1).click(); await sound()
      await press('Make it the main photo'); await press('Done'); await is(await ids(), [...was].reverse(), 'main photo chosen')
      await $('.tile-btn').nth(0).click(); await $('.frame img').evaluate((i) => i.decode())
      const f = await $('.frame').boundingBox(), x = f.x + f.width / 2, y = f.y + f.height / 2
      await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y - 40, { steps: 4 }); await page.mouse.up()
      await yes(await $('.frame img').evaluate((i) => i.style.objectPosition) !== '50% 50%', 'dragging moves the photo in its frame')
      await press('Remove photo'); await is(await $('.tile').count(), 1, 'removed'); await press('Undo'); await is(await $('.tile').count(), 2, 'back again')
      await drag(page, phone, $('.tile').nth(0), $('.tile').nth(1), true); await is(await ids(), was, 'order by dragging')
      await save(); await said('Saved')
      const p = (await api('/products')).products[0]; await yes(p.photos.length === 2 && p.photos[1].y > 50, 'order and the part in view are saved')
    })

    await part('edit the price', async () => {
      await label('Find by name').fill('ribb'); await is(await $('.row').count(), 1, 'found by name')
      await row('Ribbon').locator('.row-name').click(); await label('Price').fill('30'); await save(); await said('Saved')
      await is(await label('Find by name').inputValue(), 'ribb', 'the list is as it was'); await label('Find by name').fill('')
      await store(await mine()); await is(await shop.locator('.buy-price [data-now]').textContent(), '$30', 'price on the store')
    })

    await part('hide and sold out', async () => {
      const onStore = () => row('Ribbon').getByRole('switch', { name: /On the store/ }).click(), url = await mine()
      if (phone) await act('Ribbon', 'Hide from the store'); else await onStore()
      await said('is hidden'); await is((await store(url)).status(), 404, 'hidden is not there')
      if (phone) await act('Ribbon', 'Show on the store'); else await onStore()
      await said('is on the store'); await is((await store(url)).status(), 200, 'there again')
      await act('Ribbon', 'Mark as sold out'); await said('sold out'); await store(); await yes(await shop.locator('.goods .item').first().getByText('Sold out').first().isVisible(), 'marked on the store')
      await act('Ribbon', 'Back in stock'); await said('back in stock')
      await act('Ribbon', 'Make a copy'); await said('Copied'); const copy = $('.row').filter({ hasText: 'Copy of' }); await is(await copy.count(), 1, 'a copy'); await yes(await copy.getByText('Hidden').isVisible(), 'the copy is hidden')
      await act('Copy of', 'Delete'); await answer('Delete product'); await said('is deleted')
    })

    await part('delete and undo', async () => {
      const was = await names(), second = was[1]
      await act(second, 'Delete'); await text(`Delete “${second}”?`); await sound(); await answer('Cancel'); await is(await names(), was, 'cancel deletes nothing')
      await act(second, 'Delete'); await answer('Delete product'); await said('is deleted'); await is((await storeNames()).includes(second), false, 'gone from the store')
      await press('Undo'); await said('is back'); await is(await names(), was, 'back at its place'); await is((await storeNames())[1], second, 'back on the store at its place')
      await act(second, 'Delete'); await answer('Delete product'); await said('is deleted')
      await place('Deleted products'); await $('.row.is-gone').filter({ hasText: second }).waitFor(); await sound()
      await press(`Bring ${second} back`); await said('hidden for now'); await press('Show on the store'); await said('is on the store')
      await is((await storeNames()).sort(), [...was].sort(), 'brought back')
    })

    await part('change the order', async () => {
      const saved = () => page.waitForResponse((r) => r.url().endsWith('/products/order'))
      await place('Products'); await $('.row-name').first().waitFor()
      const was = await names(), shown = () => $('.row b').allTextContents()
      await press('Change order'); await sound()
      let put = saved(); await press(`Move ${was[2]} up`); await put
      let now = [was[0], was[2], was[1], ...was.slice(3)]; await is(await shown(), now, 'with the arrows')
      put = saved(); await drag(page, phone, $('.grip').nth(0), $('.grip').nth(3)); await put
      now = [...now.slice(1, 4), now[0], ...now.slice(4)]; await is(await shown(), now, 'by dragging')
      await press('Done'); await is(await storeNames(), now, 'on the store')
      put = saved(); await act(now[3], 'Move to the top'); await said('is now first'); await put; now.unshift(...now.splice(3, 1)); await is(await storeNames(), now, 'to the top')
    })

    await part('tags and categories', async () => {
      const url = await mine()
      await place('Tags and categories'); await label('New tag').waitFor(); await sound()
      await label('New tag').fill('Summer'); await label('New tag').press('Enter'); await said('is added')
      await label('New tag').fill('gift'); await label('New tag').press('Enter'); await text('is there already')
      await press('Rename Gift'); await label('New name for Gift').fill('For a friend'); await label('New name for Gift').press('Enter'); await said('Now called')
      await store(url); await yes(await shop.getByRole('link', { name: 'For a friend' }).first().isVisible(), 'the new name is on the store')
      await press('Delete For a friend'); await text('It comes off 1 product.'); await answer('Delete tag'); await said('is deleted')
      await store(url); await is(await shop.getByText('For a friend').count(), 0, 'the tag is gone from the store')
      const cat = async (name, what) => { if (!phone) return press(what.startsWith('Move') ? `Move ${name} ${what.slice(5)}` : `${what} ${name}`); await press(`More for ${name}`); await $('dialog.menu').getByText(what, { exact: true }).click() }
      await cat('Earrings', 'Delete'); await text('still has products'); await answer('Cancel')
      if (phone) await press('More for Necklaces')
      await is(await page.getByRole('button', { name: phone ? 'Delete' : 'Delete Necklaces', exact: true }).count(), 0, 'a category of the strands cannot be deleted'); if (phone) { await press('Close', $('dialog.menu')); await $('dialog.menu').waitFor({ state: 'detached' }); await page.waitForTimeout(100) }
      await label('New category').fill('Rings'); await label('New category').press('Enter'); await said('is added'); await cat('Rings', 'Move up'); await cat('Rings', 'Delete'); await answer('Delete category'); await said('is deleted')
    })

    } else if (half === 'arabic') {
    const way = (l) => l.evaluate((e) => getComputedStyle(e).direction)
    await part('Arabic tag and category', async () => {
      await place('Tags and categories'); await label('New category').fill('خواتم'); await is(await way(label('New category')), 'rtl', 'the field turns round'); await label('New category').press('Enter'); await said('“خواتم” is added')
      await label('New tag').fill('هدية'); await label('New tag').press('Enter'); await said('“هدية” is added'); await label('New tag').fill('هدية'); await label('New tag').press('Enter'); await text('is there already'); await sound()
      await is(await page.locator('.wrong bdi').first().textContent(), 'هدية', 'the name stands by itself in the sentence')
    })
    await part('a product all in Arabic', async () => {
      await open('#/products/new'); await label('Name').waitFor(); await is(await way(label('Name')), 'ltr', 'empty field')
      await label('Name').pressSequentially('قِلادة لؤلؤ'); await is([await way(label('Name')), await label('Name').evaluate((e) => e.selectionStart === e.value.length)], ['rtl', true], 'writes from the right, cursor at the end')
      await label('Price').pressSequentially('٢٤٫٥'); await is([await label('Price').inputValue(), await way(label('Price'))], ['24.5', 'ltr'], 'digits become 0 to 9')
      await label('Category').selectOption({ label: 'خواتم' }); await label('Tags').pressSequentially('صيف، هد'); await page.locator('.offers').getByText('هدية').click()
      await is(await $('.chips .chip').allTextContents(), ['صيف', 'هدية'], 'tags: a new one by the Arabic comma, one that was there')
      await label('A few words for the card').fill('حبات لؤلؤ مع شريط من الحرير'); await is(await $('.left').textContent(), '63 left', 'counter'); await label('Description').fill('قلادة من حبات اللؤلؤ.\nطولها ٤٥ سم.')
      await $('input[type=file][multiple]').setInputFiles([FILES.second]); await $('.tile-state').waitFor({ state: 'detached' }); await sound()
      if (phone) await press('Preview')
      await page.evaluate(() => document.fonts.ready); const mine = await $('.stage .card').evaluate(LOOKS)
      if (phone) await press('Close', page.locator('dialog.show-card'))
      await save(); await said('It is on the store'); await store(await $('#toasts a').getAttribute('href')); await is([(await shop.locator('h1').textContent()).trim(), await way(shop.locator('h1'))], ['قِلادة لؤلؤ', 'rtl'], 'its page')
      await store(); const card = shop.locator('.goods .item').first(), theirs = await card.evaluate(LOOKS)
      await is(await card.locator('.item-price').textContent(), '$24.50', 'price'); if (!phone) await is(mine, theirs, 'the preview looks like the card of the store')
    })
    await part('finding and mixed', async () => {
      const find = async (q) => { await label('Find by name').fill(q); return $('.row').count() }
      for (const q of ['قلاده', 'لولو', 'قلادة', 'قـلادة']) await is(await find(q), 1, `found by ${q}`)
      await is(await find('سوار'), 0, 'not found by another word'); await label('Find by name').fill('')
      await open('#/products/new'); await label('Name').fill('Bracelet سوار ٢٠٢٦ gold'); await label('Price').fill('۱۲'); await label('Category').selectOption({ label: 'Bracelets' }); await save(); await said('It is on the store')
      await is(await names().then((l) => l.slice(0, 2)), ['Bracelet سوار ٢٠٢٦ gold', 'قِلادة لؤلؤ'], 'both in the list')
      await act('قِلادة', 'Delete'); await text('Delete “قِلادة لؤلؤ”?'); await is([await way($('dialog.ask h2')), await $('dialog.ask h2 bdi').textContent()], ['ltr', 'قِلادة لؤلؤ'], 'the question stays English'); await answer('Delete product'); await said('is deleted')
      await is(await way($('#toasts p')), 'ltr', 'the message stays English'); await press('Undo'); await said('is back')
    })
    await part('Arabic in the shop details', async () => {
      await place('Shop details'); await label('WhatsApp').pressSequentially('+٩٦٣ ٩٩٩ ٠١٠ ٠١٩'); await is(await label('WhatsApp').inputValue(), '+963 999 010 019', 'phone digits'); await label('Opening hours').fill('السبت إلى الخميس، ١٠ - ١٨')
      await page.getByText('One price for every order').click(); await label('Price of shipping').pressSequentially('٥'); await label('A line about shipping').fill('يصل خلال ٣ أيام'); await save(); await said('The store shows it now'); await sound()
      await store('/'); const foot = shop.locator('.foot'); await yes(await foot.getByText('السبت إلى الخميس').first().isVisible() && await foot.locator('a[href="https://wa.me/963999010019"]').isVisible(), 'in the footer')
      await is(await way($('.bag .bag-note dd')), 'rtl', 'the line in the bag'); await is(await page.locator('.bag').textContent().then((t) => t.includes('$5')), true, 'five')
    })
    } else {
    await part('contact and social links', async () => {
      await place('Shop details'); await label('Email').waitFor(); await sound()
      await label('Email').fill('hello@'); await label('Phone').fill('0999'); await label('TikTok').fill('https://example.com/me'); await save()
      await text('3 things need a look'); await is(await $('[aria-invalid=true]').count(), 3, 'fields marked')
      await label('Email').fill('hello@example.com'); await label('Phone').fill('+1 555 010 0199'); await label('TikTok').fill(''); await label('Instagram').fill('@ceila.test'); await label('Address').fill('شارع الورد ١٢')
      await is(await $('.social-test a').first().getAttribute('href'), 'https://www.instagram.com/ceila.test', 'the link can be tested')
      // Icon and text: as before by itself; the name of the account is proposed; with neither she is told, and nothing is saved.
      const icon = page.getByRole('switch', { name: 'Show icon, Instagram' }), words = page.getByRole('switch', { name: 'Show text, Instagram' }), own = label('Text of the link, Instagram'), see = $('.social-look:visible .social-see')
      await is([await icon.isChecked(), await words.isChecked(), await own.isVisible(), await see.locator('svg').count()], [true, false, false, 1], 'a new link shows its icon'); await is(await $('.social-look:visible').count(), 1, 'switches only where there is an address')
      await words.click(); await is(await own.inputValue(), '@ceila.test', 'the account is proposed'); await is(await see.textContent(), '@ceila.test', 'the preview'); await sound()
      await words.click(); await icon.click(); await text('Nobody will see this link'); await save(); await text('One thing needs a look'); await sound()
      await words.click(); await own.fill(''); await save(); await text('Write the text that shoppers see'); await own.fill('تابعونا هنا'); await is(await see.locator('svg').count(), 0, 'text alone')
      await save(); await said('The store shows it now'); await store('/')
      const foot = shop.locator('.foot'); for (const x of [foot.getByText('hello@example.com'), foot.getByText('شارع الورد'), foot.locator('a[href="https://www.instagram.com/ceila.test"]').getByText('تابعونا هنا'), foot.getByText('+1 555 010 0199')]) await yes(await x.first().isVisible(), `in the footer: ${x}`)
    })

    await part('shipping in the bag', async () => {
      await open('#/shop'); await label('Email').waitFor()
      const bag = async () => { if (!await shop.locator('#bag[open]').count()) await shop.locator('[data-open=bag]').click(); await shop.locator('#bag[open]').waitFor(); return shop.locator('#bag').textContent() }
      await page.getByText('One price for every order').click(); await label('Price of shipping').fill('5'); await label('A line about shipping').fill('Sent within 3 days.')
      await is((await $('.bag').textContent()).includes('$5'), true, 'the bag is shown'); await save(); await said('The store shows it now')
      await store(); await shop.locator('.goods .item', { hasText: 'Cherry bag charm' }).locator('.item-add').click(); await shop.locator('[data-bag-count]').waitFor()
      const a = await bag(); await yes(['$24', '$5', '$29', 'Sent within 3 days.'].every((x) => a.includes(x)), `goods, shipping, total: ${a}`)
      await page.getByText('Free', { exact: true }).first().click()
      const put = page.waitForResponse((r) => r.url().endsWith('/settings') && r.request().method() === 'PATCH'); await save(); await put
      await store(); await yes((await bag()).includes('Free'), 'free shipping')
    })

    await part('email is off until a test works', async () => {
      await open('#/email'); await $('.is-switch').waitFor(); await is([await $('.is-switch input').isDisabled(), await label('Server').inputValue(), await label('Port').inputValue()], [true, 'smtp.hostinger.com', '465'], 'as it starts')
      await label('Email address').fill('shop@example.com'); await label('Password of the mailbox').fill('only-for-checks'); await label('Server').fill('localhost'); await label('Port').fill('1'); await label('Send it to').fill('me@example.com')
      await press('Send a test email'); await page.locator('.form-note', { hasText: 'localhost does not answer on port 1.' }).waitFor(); await is(await $('.is-switch input').isDisabled(), true, 'a failed test leaves it off')
      const kept = page.waitForResponse((r) => r.url().endsWith('/mail') && r.request().method() === 'PUT'); await press('Save'); await kept; await page.waitForTimeout(300); await is([await label('Email address').inputValue(), await label('Password of the mailbox').inputValue()], ['shop@example.com', ''], 'kept without showing the password')
    })

    await part('bead prices', async () => {
      await place('Bead prices'); await label('Price of Pearl bead').waitFor(); await sound()
      await label('Price of Pearl bead').fill('abc'); await save(); await text('Write a price, for example 1.50.')
      await label('Price of Pearl bead').fill('2'); await save(); await said('new prices are on the store')
      await store('/product/name-bracelet/'); await is(await shop.locator('.buy-price [data-now]').textContent(), '$47', '16 pearl beads, one more each')
      await open('#/products'); await row('Name bracelet').waitFor(); await yes((await row('Name bracelet').textContent()).includes('From $47'), 'in the list')
    })

    const draft = async (name) => { await open('#/products/new'); await label('Name').fill(name); await label('Price').fill('12'); await label('Category').selectOption({ label: 'Earrings' }) }
    await part('no line while saving', async () => {
      await draft('Offline earrings'); await context.setOffline(true); await text('You are offline'); await save(); await text('Nothing is lost'); await is(await label('Name').inputValue(), 'Offline earrings', 'still there')
      await context.setOffline(false); await save(); await said('It is on the store'); await is(await howMany('Offline earrings'), 1, 'made once')
    })
    await part('the answer gets lost', async () => {
      await draft('Half-way earrings')
      await page.route('**/api/admin/products', async (r) => { if (r.request().method() !== 'POST') return r.continue(); await r.fetch(); await r.abort() })
      await save(); await text('Nothing is lost'); await page.unroute('**/api/admin/products'); await save(); await said('It is on the store'); await is(await howMany('Half-way earrings'), 1, 'made once, not twice')
    })

    await part('session gone while saving', async () => {
      await draft('Late earrings'); await context.clearCookies(); await save()
      const again = $('dialog.again'); await again.waitFor(); await sound(); await signIn(again, null, 'wrong one'); await again.getByText('do not go together').waitFor()
      await signIn(again, null, login.pass); await said('It is on the store'); await is(await howMany('Late earrings'), 1, 'saved after signing in')
    })

    await part('leaving with changes', async () => {
      await draft('Forgotten earrings'); await $('.top-back').click(); await text('Leave without saving?'); await answer('Stay here'); await is(await label('Name').inputValue(), 'Forgotten earrings', 'stays')
      await page.waitForTimeout(350); await page.reload(); await text('Everything is still here'); await is([await label('Name').inputValue(), await label('Price').inputValue()], ['Forgotten earrings', '12'], 'kept over a reload')
      await $('.top-back').click(); await answer('Leave'); await $('.rows').waitFor(); await open('#/products/new'); await label('Name').waitFor(); await is(await label('Name').inputValue(), '', 'given up means gone')
      await open('#/products'); await $('.rows').waitFor()
    })

    await part('password and signing out', async () => {
      await open('#/account'); await label('Password now').fill('wrong'); await label('New password').fill('another-one-1'); await press('Change password'); await text('not your current password')
      await label('Password now').fill(login.pass); await press('Change password'); await said('Your password is changed'); login.pass = 'another-one-1'
      await press('Sign out'); await $('.sign-form').waitFor()
      for (let i = 0; i < 12 && !await page.getByText('Too many tries').count(); i++) { const r = page.waitForResponse((x) => x.url().endsWith('/session')); await signIn(page, 'owner', 'no'); await r; await page.waitForTimeout(60) }
      await text('Too many tries')
    })
    }
  } catch (e) { await fail(e.message) } finally {
    await Promise.all([browser.close(), other.close()]); server.kill('SIGTERM'); await new Promise((r) => (server.exitCode === null ? server.once('exit', r) : r())); rmSync(dir, { recursive: true, force: true })
  }
  if (/"level":(50|60)/.test(serverSays)) wrong.push(`${size}, server: ${serverSays.slice(0, 400)}`)
  console.log(`${size}, ${half}: ${steps} parts`)
}

await Promise.all(SIZES.flatMap(([size, phone]) => HALVES.map((h) => run(size, phone, h))))
const seconds = Math.round((Date.now() - started) / 1000)
if (wrong.length) { console.error(`${wrong.length} things are wrong (${seconds} s), pictures in ${out}\n- ${wrong.join('\n- ')}`); process.exit(1) }
console.log(`The admin does what it should, ${seconds} s.`)
