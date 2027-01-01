// The owner's work with orders, stock, sales, the home page, coupons, news and numbers, against the real server, on a phone and on a
// computer; then every one of those screens at four widths, in a busy, an Arabic and an empty shop. All side by side, about a minute.
//   node scripts/check-work.mjs [--only 390x844] [--part orders] [--out DIR]
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { serve } from './serve.mjs'
import { SHOPS } from './shops.mjs'
import { SOUND } from './sound.mjs'
import { MAILBOX, mailServer } from '../test/smtp.js'

const args = process.argv.slice(2), opt = (n) => { const i = args.indexOf(n); return i < 0 ? null : args[i + 1] }
const only = opt('--only'), onlyPart = opt('--part'), out = opt('--out') || mkdtempSync(join(tmpdir(), 'work-'))
mkdirSync(out, { recursive: true })
const started = Date.now(), wrong = []
const PHOTO = { name: 'news.jpg', mimeType: 'image/jpeg', buffer: await sharp({ create: { width: 900, height: 600, channels: 3, background: '#e9b3bd' } }).jpeg().toBuffer() }

async function open(name, size, shopOf, more) {
  const [width, height] = size.split('x').map(Number), phone = width < 700
  const s = await serve(shopOf, more), browser = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox'] })
  const context = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone, reducedMotion: 'reduce' })
  context.setDefaultTimeout(5000)
  const page = await context.newPage(), t = { ...s, phone, page, context, step: 'start' }
  t.fail = async (text) => { wrong.push(`${name} ${size}, ${t.step}: ${text}`); await page.screenshot({ path: join(out, `${name}-${size}-${t.step.replace(/\W+/g, '-')}.png`) }).catch(() => {}) }
  t.is = async (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) await t.fail(`${what}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`) }
  t.yes = async (v, what) => { if (!v) await t.fail(what) }
  page.on('pageerror', (e) => t.fail(`script error: ${e.message}`))
  page.on('dialog', (d) => { t.fail(`browser pop-up: ${d.message()}`); d.dismiss().catch(() => {}) })
  page.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d|net::ERR_|^Blocked /.test(m.text())) t.fail(`console: ${m.text()}`) })
  t.$ = (q) => page.locator(q); t.press = (n, within = page) => within.getByRole('button', { name: n, exact: true }).click()
  t.label = (n) => page.getByLabel(n, { exact: true }); t.text = (x) => page.getByText(x).first().waitFor()
  t.said = (x) => page.locator('#toasts', { hasText: x }).waitFor(); t.quiet = () => page.evaluate(() => document.getElementById('toasts').replaceChildren())
  t.go = async (hash, wait) => { await page.evaluate((x) => { location.hash = x }, hash); await page.locator(wait).first().waitFor() }
  t.save = async () => { await t.quiet(); await page.locator('.save-bar .btn:not(.is-quiet)').click() }
  t.sound = async () => { for (const x of await page.evaluate(SOUND)) await t.fail(x) }
  t.signIn = async (where = page) => { if (where === page) await page.locator('[name=username]').fill(s.owner.username); await where.locator('[name=password]').fill(s.owner.password); await where.locator('button[type=submit]').click() }
  t.part = async (step, f) => { t.step = step; const at = Date.now(); try { await f() } catch (e) { await t.fail(e.message.split('\n').slice(0, 3).join(' ')); await context.setOffline(false); await page.unrouteAll({ behavior: 'ignoreErrors' }); await page.evaluate(() => localStorage.clear()).catch(() => {}); await page.goto('about:blank'); await page.goto(s.base + '/admin/#/products'); await page.locator('.list-screen, .sign-form').first().waitFor(); if (await page.locator('.sign-form').count()) { await t.signIn(); await page.locator('.list-screen').first().waitFor() } } if (args.includes('--times')) console.log(`${size} ${step}: ${Date.now() - at} ms`) }
  t.done = async () => { await browser.close(); await s.close() }
  await page.goto(s.base + '/admin/'); await t.signIn()
  return t
}
const product = async (t, name) => (await t.call('GET', '/products')).products.find((p) => p.name === name)

const WORK = {
  /** Local pickup: switched on here, chosen in the store, followed on the order's page (which uses the whole column on a large screen), made ready. */
  async pickup(t) {
    const { $, press, label, text, said, is, yes, part, page, sound, go, save, base } = t, size = page.viewportSize()
    const shut = async () => { await page.waitForTimeout(500); if (await $('dialog[open]').count()) await page.keyboard.press('Escape') }
    let path
    await part('switch on pickup', async () => {
      await page.locator('.list-screen').first().waitFor(); await go('#/shop', '.part'); await page.getByText('Offer local pickup').click(); await is([await label('From').inputValue(), await label('Until').inputValue(), await label('Price of pickup').inputValue()], ['14:00', '17:00', ''], 'free, two to five'); await sound()
      await label('Until').fill('13:00'); await label('Pickup address').fill(''); await save(); await $('[aria-invalid=true]').nth(1).waitFor(); await label('Until').fill('17:00'); await label('Pickup address').fill('2 Side Street\nBack door'); await save(); await said('Saved')
    })
    await part('order with pickup', async () => {
      await page.goto(`${base}/product/glass-bead-bracelet/`); await shut(); await $('.buy-go .btn').first().click(); await page.waitForTimeout(500); if (!await $('[data-order]').isVisible()) await $('[data-open=bag]').click(); await $('[data-order]').click()
      await is(await $('input[name=way]:checked').inputValue(), 'shipping', 'shipping comes first'); await yes(await $('.order [name=address]').isVisible(), 'shipping asks for the address')
      await $('input[name=way][value=pickup]').click(); await yes(await $('.order [name=address]').isVisible(), 'pickup asks for the address too'); for (const x of ['Between 2:00 pm and 5:00 pm', '2 Side Street']) await $('.pickup-says', { hasText: x }).waitFor(); await yes(await page.evaluate(() => !!(document.querySelector('.order [name=note]').compareDocumentPosition(document.querySelector('.order-way')) & 4)), 'the choice comes last'); await yes(await page.evaluate(() => document.querySelector('.pickup-says').getBoundingClientRect().bottom <= document.querySelector('.order .bag-end').getBoundingClientRect().top + 1), 'the details come into view'); await page.screenshot({ path: join(out, `way-${size.width}.png`) }); await page.waitForTimeout(400); for (const x of await page.evaluate(SOUND)) await yes(/: website$/.test(x), x) // the field nobody sees is small
      for (const [n, v] of [['name', 'Mona'], ['email', 'mona@example.com'], ['phone', '+963 933 111 222']]) await $(`.order [name=${n}]`).fill(v)
      await press('Send order'); await $('#order-address-wrong', { hasText: 'We need your address.' }).waitFor(); await $('.order [name=address]').fill('9 Her Street'); await press('Send order'); path = new URL(await $('#done-link').inputValue()).pathname
    })
    await part('the page of the order', async () => {
      for (const [width, height] of t.phone ? [[390, 844]] : [[1024, 768], [1440, 900], [1920, 1080], [2560, 1440], [3840, 2160]]) {
        await page.setViewportSize({ width, height }); await page.goto(base + path); await shut(); await sound()
        const [logo, far, last] = await page.evaluate(() => ['.track h1', '.track-far', '.track dl, .track [class*=sum]'].map((q) => { const r = document.querySelector(q)?.getBoundingClientRect(); return r && { left: r.left, right: r.right, width: r.width } }))
        const column = Math.min(width, 1366); await yes(far.width > column * 0.85 && Math.abs(logo.left - far.left) < 2 && Math.abs(far.left - (width - far.right)) < 20, `at ${width} the order is ${Math.round(far.width)} wide`); await yes(!last || last.width > 200, `at ${width} the sums are squeezed`)
      }
      await text('Local pickup, between 2:00 pm and 5:00 pm.'); await text('2 Side Street'); await page.screenshot({ path: join(out, `track-${size.width}.png`) }); await yes(/Ready/.test(await $('.thread').innerText()), 'the last step is Ready'); await page.setViewportSize(size)
    })
    await part('ready for pickup', async () => {
      await page.goto(base + '/admin/#/orders'); await $('.list-screen').first().waitFor(); await page.getByText('Mona').first().click(); await text('Between 2:00 pm and 5:00 pm'); await press('Start making'); await said('You are making it now'); await sound()
      await press('Ready for pickup'); await said('It is ready for pickup'); await page.goto(base + path); await text('It is ready for you.')
    })
  },
  /** The mailbox, against a mail server on this machine; what the order says about its email; the link of the customer. */
  async email(t) {
    const { $, press, label, text, said, is, yes, part, page, call, send, sound, go, quiet, save, post, base } = t
    const on = $('.is-switch input'), test = async (to = 'me@example.com') => { await label('Send it to').fill(to); await press('Send a test email') }, note = () => $('.form-note')
    const order = async (name, email) => { const lines = [{ slug: 'cherry-earrings', qty: 1 }], { total } = await send('/check', { lines }, '203.0.113.9'); return send('/orders', { lines, name, email, phone: '+963 933 111 222', address: 'x street', note: '', total, key: `an-order-about-email-${name}` }, '203.0.113.9') }
    const look = async ({ number }) => { await go('#/email', '.is-switch'); await go(`#/orders/${number}`, '.order-them h2') }
    await part('an order before email is set up', async () => {
      const o = await order('Before', 'before@example.com'); await look(o); await text('Email is not set up.'); await sound()
      await yes((await page.getByRole('link', { name: 'Write an email to before@example.com' }).getAttribute('href')).startsWith('mailto:before@example.com?subject='), 'tap the address to write'); await text('+963 933 111 222')
      await page.context().grantPermissions(['clipboard-read', 'clipboard-write']); await press('Copy tracking link'); await said('The link is copied'); await is(await page.evaluate(() => navigator.clipboard.readText()), o.link, 'the link')
      await $('.order-them').getByRole('link', { name: 'Set up email' }).click(); await $('.is-switch').waitFor()
    })
    await part('the switch waits for a test', async () => {
      await is([await on.isDisabled(), await label('Server').inputValue(), await label('Port').inputValue(), await label('Sender').inputValue()], [true, 'smtp.hostinger.com', '465', 'Ceila'], 'as it starts'); await sound()
      await test('nobody'); await text('Type the password of this mailbox.'); await is(await page.evaluate(() => document.activeElement.type), 'email', 'the first mistake has the focus')
      await label('Email address').fill(MAILBOX.address); await label('Password of the mailbox').fill('not this one'); await label('Server').fill(MAILBOX.host); await label('Port').fill(String(post.port).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]))
      await test(); await note().filter({ hasText: 'does not accept this address with this password' }).waitFor(); await yes(await on.isDisabled(), 'a failed test switches nothing free'); await sound()
      await page.waitForTimeout(350); await yes(!(await page.evaluate(() => JSON.stringify(localStorage))).includes('not this one'), 'the password is kept on the device')
      await label('Password of the mailbox').fill(MAILBOX.password); await test(); await note().filter({ hasText: 'It went out to me@example.com.' }).waitFor(); await is(post.inbox.length, 1, 'one test email'); await sound()
      await on.check(); await save(); await said('New orders are sent by email'); await is([await label('Password of the mailbox').inputValue(), await on.isChecked()], ['', true], 'saved, and the password is gone from the page')
      await label('Port').fill('587'); await is([await on.isChecked(), await on.isDisabled()], [false, true], 'another port needs another test'); await press('Undo changes'); await is(await on.isChecked(), true, 'undone')
      await page.reload(); await $('.is-switch').waitFor(); await is([await on.isChecked(), await label('Password of the mailbox').inputValue()], [true, ''], 'after a reload')
    })
    await part('what became of an email', async () => {
      const o = await order('After', 'after@example.com'); await look(o); await text('The email went out:'); await is(post.inbox.at(-1).to, ['after@example.com'], 'to her'); await sound()
      post.say = { rcpt: '550 no' }; await quiet(); await press('Send again'); await text('The email did not go out. The mail server refuses to send to this address.'); await sound(); post.say = {}
      await press('Send again'); await text('The email went out:'); await is(post.inbox.length, 3, 'three emails')
      await quiet(); await $('.order-bar .bar-more').click(); await page.locator('dialog.menu').getByText('It is done', { exact: true }).click(); await said('It is done'); await is(await page.getByRole('button', { name: 'Copy tracking link' }).count() + await page.getByRole('button', { name: 'Send again' }).count(), 0, 'the link has ended')
      const store = await t.context.newPage(); await store.goto(base + new URL(o.link).pathname); await is(await store.locator('h1').textContent(), 'This order is complete', 'her page'); await store.close(); await page.bringToFront()
    })
    await part('taking the mailbox away', async () => {
      await go('#/email', '.is-switch'); await press('Remove this mailbox'); await press('Remove it'); await said('The mailbox is removed'); await page.waitForFunction(() => document.querySelector('.is-switch input').disabled); await is((await call('GET', '/mail')).hasPassword, false, 'gone')
    })
  },
  async orders(t) {
    const { $, press, label, text, said, is, yes, part, page, call, sound, go, quiet } = t
    const row = (n) => $('.row').filter({ hasText: n }).first(), one = async (n) => { await go('#/orders', '.is-orders .row'); await row(n).locator('.row-name').click(); await $('.order-line').first().waitFor() }
    const main = () => $('.order-bar .btn:not(.is-quiet)').click(), more = async (what) => { await quiet(); await press('More for this order'); await page.locator('dialog.menu').getByText(what, { exact: true }).click() }
    const number = () => page.evaluate(() => location.hash.split('/').pop())
    await part('landing on new orders', async () => {
      await $('.is-orders .row').first().waitFor(); await is(await $('.nav .badge').textContent(), '3 new', 'three new ones at the menu'); await sound()
      await press('New 3', $('.picks').first()).catch(() => $('.pick-one').filter({ hasText: 'New' }).click()); await page.waitForFunction(() => document.querySelectorAll('.is-orders .row').length === 3)
      await $('.pick-one').filter({ hasText: 'All' }).click(); await $('.search').fill('سارة'); await page.waitForFunction(() => document.querySelectorAll('.is-orders .row').length === 1); await $('.search').fill(''); await row('Layla').waitFor()
    })
    await part('one order from new to done', async () => {
      await one('Layla'); await sound(); const n = await number()
      await is(await $('.letters').first().textContent(), 'LAYLA', 'the letters in a row'); await yes(await $('.line-look svg, .line-look canvas, .line-look img').count(), 'the strand is drawn')
      await is(await $('.parts-list li').first().innerText().then((x) => x.replace(/\s+/g, ' ')), '8 Pearl bead White', 'what to lay out'); await text('Not enough in Stock')
      await is(await page.getByRole('link', { name: 'Call' }).getAttribute('href'), 'tel:+447700900101', 'call'); await yes((await page.getByRole('link', { name: /WhatsApp/ }).getAttribute('href')).startsWith('https://wa.me/447700900101?text='), 'WhatsApp')
      await $('.line-look').first().click(); await $('.strand-large').waitFor(); await press('Close', $('dialog[open]'))
      await main(); await said('You are making it now'); await is(await $('.nav .badge').textContent(), '2 new', 'one new one less')
      await quiet(); await page.getByRole('switch', { name: 'Paid' }).click(); await said('Marked as paid')
      await quiet(); await label('Note for yourself').fill('علبة هدية, red ribbon'); await label('Note for yourself').blur(); await page.waitForTimeout(900)
      await main(); await said('It is on its way'); await quiet(); await main(); await said('It is done')
      const o = await call('GET', `/orders/${n}`); await is([o.state, o.paid, o.ownNote], ['done', true, 'علبة هدية, red ribbon'], 'on the server')
      await more('Back to Sent'); await said('It is on its way'); await is((await call('GET', `/orders/${n}`)).state, 'sent', 'one step back')
    })
    await part('cancel and undo, an Arabic customer', async () => {
      const mug = (await product(t, 'Glass heart necklace')).stock; await one('Nour'); await more('Cancel the order'); await press('Cancel the order', $('dialog.ask')); await said('cancelled'); await is((await product(t, 'Glass heart necklace')).stock, mug + 2, 'the pieces are back')
      await press('Undo', $('#toasts')); await page.waitForTimeout(400); await is((await product(t, 'Glass heart necklace')).stock, mug, 'and taken again')
      await one('سارة'); await sound(); await is(await $('.order-head h1 bdi, .order-head h1').first().evaluate((e) => getComputedStyle(e).direction), 'rtl', 'the name from the right'); await text('أرجو الاتصال مساءً')
      await more('Remove their details'); await press('Remove details', $('dialog.ask')); await said('removed'); const o = await call('GET', `/orders/${await number()}`); await is([o.name || '', o.phone || '', o.address || ''], ['', '', ''], 'nothing kept')
    })
    await part('print', async () => {
      await one('Maya'); await text('For one of them. You make 6.'); await page.emulateMedia({ media: 'print' }); await is([await $('.nav').isVisible(), await $('.order-bar').isVisible(), await $('.parts-list').first().isVisible()], [false, false, true], 'on paper'); await page.emulateMedia({ media: null })
    })
    const write = async () => { await go('#/orders/new', '.sold'); await press('Choose a product'); await page.locator('.pick-item').first().waitFor() }
    await part('write down a sale', async () => {
      const was = (await product(t, 'Cherry bag charm')).stock
      await write(); await sound(); await $('.pick-item').filter({ hasText: 'Cherry bag charm' }).click(); await press('One more: Cherry bag charm').catch(() => $('.stepper .round').last().click()); await page.getByLabel(/^Price for one/).fill('٢٠'); await sound(); await t.save(); await said('It is written down')
      await is((await product(t, 'Cherry bag charm')).stock, was - 2, 'two less in Stock'); const { orders } = await call('GET', '/orders'); await is([orders[0].total, orders[0].pieces, orders[0].source], [40, 2, 'owner'], 'in the list')
      await write(); await $('.pick-item.is-also').click(); await label('What was it?').fill('بروش قديم'); await page.getByLabel(/^Price for one/).fill('15'); await t.save(); await said('It is written down'); await $('.is-orders .row').first().waitFor()
    })
    await part('no line, a lost answer, the session gone', async () => {
      const count = async () => (await call('GET', '/orders')).orders.filter((o) => o.lines[0]?.name === 'Glass bead ring').length
      await go('#/orders/new', '.sold'); await press('Choose a product'); await $('.pick-item.is-also').click(); await label('What was it?').fill('Glass bead ring'); await page.getByLabel(/^Price for one/).fill('9')
      await t.context.setOffline(true); await t.save(); await text('Nothing is lost'); await is(await label('What was it?').inputValue(), 'Glass bead ring', 'still there'); await t.context.setOffline(false)
      await page.route('**/api/admin/orders', async (r) => { if (r.request().method() !== 'POST') return r.continue(); await r.fetch(); await r.abort() }); await t.save(); await text('Nothing is lost'); await page.unroute('**/api/admin/orders')
      await t.context.clearCookies(); await t.save(); const again = $('dialog.again'); await again.waitFor(); await t.signIn(again); await said('It is written down'); await is(await count(), 1, 'written down once')
      await one('Dima'); await t.context.setOffline(true); await quiet(); await main(); await page.locator('#toasts p').first().waitFor(); await t.context.setOffline(false); await is((await call('GET', `/orders/${await number()}`)).state, 'making', 'nothing happened without a line')
    })
  },

  async stock(t) {
    const { $, press, label, text, said, is, yes, part, page, call, sound, go, quiet, phone } = t
    const row = (n) => $('.row.is-stock').filter({ hasText: n }).first(), left = async (n) => (await product(t, n)).stock
    const until = async (f, want, what) => { let v; for (let i = 0; i < 25; i++) { v = await f(); if (JSON.stringify(v) === JSON.stringify(want)) return; await page.waitForTimeout(100) } await is(v, want, what) }
    await part('count, one more, one less', async () => {
      await $('.rows .row').first().waitFor(); await go('#/stock', '.row.is-stock'); await sound()
      const was = await left('Cherry bag charm'); await press('One more: Cherry bag charm'); await press('One more: Cherry bag charm'); await press('One less: Cherry bag charm'); await until(() => left('Cherry bag charm'), was + 1, 'one more')
      await is(await left('Pearl and cherry necklace'), null, 'not counted'); await press('Count Pearl and cherry necklace'); await label('How many: Pearl and cherry necklace').fill('١٢'); await label('How many: Pearl and cherry necklace').press('Enter'); await until(() => left('Pearl and cherry necklace'), 12, 'counted')
      await $('.pick-one').filter({ hasText: 'Out' }).click(); await is(await $('.row.is-stock').count(), 1, 'one is out'); await $('.pick-one').filter({ hasText: 'All' }).click()
    })
    await part('where it is kept, and what came and went', async () => {
      await row('Cherry bag charm').locator('.row-name').click(); await label('Where it is kept').waitFor(); await $('.stock-past li').first().waitFor(); await sound()
      await label('Where it is kept').fill('درج ٣'); await label('Warn me at').fill('4'); await press('Save', $('dialog[open]')); await $('dialog[open]').waitFor({ state: 'detached' }); const p = await product(t, 'Cherry bag charm'); await is([p.keptIn, p.low], ['درج ٣', 4], 'saved'); await text('درج ٣')
    })
    await part('beads and letters', async () => {
      await $('.pick-one').filter({ hasText: 'Beads and letters' }).click(); await $('.cell').first().waitFor(); await sound()
      const part = async (id) => (await call('GET', '/stock')).parts.find((p) => p.id === id).stock
      await press('Count letters'); const b = page.getByLabel('How many: Letter B, Pearl white'); await b.fill('33'); await press('Save', $('.letters-box')); await said('1 letter changed'); await is(await part('letter:white:B'), 33, 'B is counted')
      const was = await part('star:gold'); await press('One more: Small star, Gold-tone'); await until(() => part('star:gold'), was + 1, 'a star came')
    })
    await part('a sale from the list', async () => {
      await go('#/products', '.rows .row'); await $('.row').filter({ hasText: 'Bow bag charm' }).locator('.row-more').click(); await $('dialog.menu').getByText('Put on sale', { exact: true }).click()
      await $('dialog[open]').getByLabel('How much off').fill('25'); await $('.sale-says').filter({ hasText: '$16.50' }).waitFor(); await sound(); await press('Put on sale', $('dialog[open]')); await said('is on sale')
      const p = await product(t, 'Bow bag charm'); await is([p.onSale, p.now], [true, 16.5], 'on sale'); const html = await (await fetch(t.base + p.url)).text(); await yes(html.includes('16.50'), 'on the store')
      await quiet(); await $('.row').filter({ hasText: 'Bow bag charm' }).locator('.row-more').click(); await $('dialog.menu').getByText('End the sale', { exact: true }).click(); await said('has ended'); await is((await product(t, 'Bow bag charm')).onSale, false, 'ended with one tap')
    })
    await part('several on sale at once', async () => {
      await quiet(); await press('Put several on sale'); for (const n of ['Crocheted lily charm', 'Cherry drop earrings']) await page.getByRole('checkbox', { name: n }).click(); await sound()
      await press('Put on sale', $('.choose-bar')); await $('dialog[open]').getByLabel('How much off').fill('10'); await press('Put on sale', $('dialog[open]')); await said('2 products are on sale'); await is((await product(t, 'Cherry drop earrings')).now, 28.8, '10% off')
      await press('Undo', $('#toasts')); await said('Undone').catch(() => {}); await until(async () => (await product(t, 'Cherry drop earrings')).onSale, false, 'taken back')
    })
    await part('sale and stock in the form', async () => {
      await go('#/products', '.rows .row'); await $('.row').filter({ hasText: 'Glass bead bracelet' }).locator('.row-name').click(); await label('Name').waitFor(); await page.getByRole('switch', { name: 'On sale' }).click()
      await t.save(); await text('Write a number from 1 to 99.'); await press('New price'); await page.getByRole('textbox', { name: 'New price' }).fill('99'); await t.save(); await text('This has to be less than $26.'); await page.getByRole('textbox', { name: 'New price' }).fill('20')
      await text('instead of $26'); await sound(); if (phone) await press('Preview'); await yes(await $('.stage .card').getByText('$20').first().isVisible(), 'the price in the preview'); await yes(await $('.stage .card .ribbon, .stage .card [class*=ribbon]').count(), 'the ribbon in the preview'); if (phone) await press('Close', $('dialog.show-card'))
      const stock = $('details.more').filter({ hasText: 'Where it is kept' }); if (!await stock.evaluate((d) => d.open)) await stock.locator('summary').click(); await label('How many are left').fill('7'); await label('Where it is kept').fill('Box C'); await t.save(); await said('Saved')
      const p = await product(t, 'Glass bead bracelet'); await is([p.now, p.stock, p.keptIn], [20, 7, 'Box C'], 'all saved')
    })
  },

  async store(t) {
    const { $, press, label, text, said, is, yes, part, page, call, sound, go, quiet } = t
    const store = async (path) => (await fetch(t.base + path)).text()
    await part('close and open orders', async () => {
      await $('.rows .row').first().waitFor(); await go('#/shop', 'form'); await sound(); await page.getByRole('switch', { name: 'Take orders' }).click(); await label('What shoppers read about paying and delivery').fill('نتصل بك لنتفق على الدفع.'); await t.save(); await said('The store shows it now')
      const s = await call('GET', '/settings'); await is([s.orders.open, s.orders.says], [false, 'نتصل بك لنتفق على الدفع.'], 'closed')
      await go('#/orders', '.note.is-closed'); await sound(); await press('Open orders'); await press('Open orders', $('dialog.ask')); await said('Orders are open'); await is(await $('.note.is-closed').count(), 0, 'the note is gone'); await is((await call('GET', '/settings')).orders.open, true, 'open')
    })
    await part('home page', async () => {
      await go('#/home', '.line.is-home'); await sound(); const names = () => $('.lines:not(.is-parts)').first().locator('.line-text b').allTextContents(), was = await names()
      if (t.phone) { await press(`More for ${was[0]}`, $('.lines:not(.is-parts)').first()); await $('dialog.menu').getByText(/down$/).click() } else await press(`Move ${was[0]} down`, $('.lines:not(.is-parts)').first()); await page.waitForTimeout(700); await is(await names(), [was[1], was[0], ...was.slice(2)], 'one down')
      const html = await store('/'); const at = (n) => html.indexOf(`>${n}<`); await yes(at(was[1]) > 0 && at(was[1]) < at(was[0]), 'in this order on the store')
      const before = was.length; await page.getByRole('button', { name: 'Add pieces' }).first().click(); await $('.pick-item:not([disabled])').last().click(); await sound(); await press('Add 1', $('dialog[open]')); await said('on the home page'); await is((await names()).length, before + 1, 'one more')
    })
    await part('order of the home page', async () => {
      await go('#/home', '.line.is-part'); await quiet()
      const names = () => $('.is-part[data-id] b').allTextContents(), start = ['Featured pieces', 'Ready to go as they are', 'Made by hand', 'Make yours'], TITLES = { 'Featured pieces': 'id="strand-title"', 'Ready to go as they are': 'id="ready-title"', 'Made by hand': 'id="hand-title"', 'Make yours': 'id="make-title"' }
      const seen = async () => { const html = await store('/'); return Object.entries(TITLES).map(([n, m]) => [n, html.indexOf(m)]).filter((x) => x[1] > 0).sort((a, b) => a[1] - b[1]).map((x) => x[0]) }
      await is(await names(), start, 'the order a shop starts with'); await is(await $('.is-part').first().innerText().then((x) => /Always first/.test(x)) && await $('.is-part.is-fixed button, .is-part.is-fixed input').count(), 0, 'the hero stays where it is')
      await press('Move Featured pieces down'); await said('The home page has the new order'); const next = [start[1], start[0], start[2], start[3]]
      await is(await names(), next, 'one down'); await is(await seen(), next, 'on the store'); await is(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Move Featured pieces down', 'the button keeps the focus')
      await quiet(); await page.getByRole('switch', { name: 'Show Made by hand' }).click(); await said('Made by hand is hidden'); await sound(); await is(await seen(), next.filter((n) => n !== 'Made by hand'), 'hidden on the store')
      await press('Undo', $('#toasts')); await said('Undone'); await is(await seen(), next, 'back again')
      // By dragging the last one to the top
      await quiet(); const a = await $('.is-part[data-id=make] .grip').boundingBox(), b = await $('.is-part[data-id=ready] .grip').boundingBox()
      await page.mouse.move(a.x + 20, a.y + 20); await page.mouse.down(); for (let k = 1; k <= 14; k++) { await page.mouse.move(a.x + 20, a.y + 20 + ((b.y - a.y) * k) / 14); await page.waitForTimeout(25) } await page.waitForTimeout(150); await page.mouse.up()
      await said('The home page has the new order'); const dragged = ['Make yours', ...next.slice(0, 3)]; await is(await names(), dragged, 'dragged to the top'); await is(await seen(), dragged, 'dragged, on the store')
      for (const n of start) { await quiet(); await page.getByRole('switch', { name: `Show ${n}` }).click(); await said(`${n} is hidden`) } await is(await seen(), [], 'all hidden'); await sound()
      await call('PUT', '/home', { parts: ['featured', 'ready', 'handmade', 'make'].map((id) => ({ id, on: true })) })
    })
    await part('coupons', async () => {
      await go('#/coupons/new', '.save-bar'); await t.save(); await text('Type a code'); await press('Make one up'); await yes(/^[A-Z0-9-]{4,}$/.test(await label('Code').inputValue()), 'a code made up')
      await label('Code').fill('gift5'); await press('Amount', $('.picks').first()); await label('How much off').locator('visible=true').fill('٥'); await label('Only for orders of at least').fill('30'); await $('.coupon-back').filter({ hasText: 'GIFT5' }).filter({ hasText: '$5 off' }).filter({ hasText: '$30' }).waitFor(); await sound(); await t.save(); await said('GIFT5 is ready')
      await sound(); const { lines } = { lines: [{ productId: (await product(t, 'Glass heart necklace')).id, slug: 'heart-necklace', qty: 1 }] }, c = await t.send('/check', { lines, coupon: 'gift5' }); await is(c.discount ?? c.off ?? c.coupon?.off, 5, 'it works in the bag')
      await quiet(); await press('More for GIFT5'); await $('dialog.menu').getByText('Switch off', { exact: true }).click(); await said('is switched off'); await quiet(); await press('More for GIFT5'); await $('dialog.menu').getByText('Delete', { exact: true }).click(); await press('Delete coupon', $('dialog.ask')); await said('is deleted')
      await is((await call('GET', '/coupons')).coupons.some((x) => x.code === 'GIFT5'), false, 'gone')
    })
    await part('news', async () => {
      await go('#/news', '.running'); await sound(); await go('#/news/new', '.kinds'); await $('.kind').filter({ hasText: 'Card that comes up' }).click(); 
      // Letter by letter, as a person types: the preview must never take the cursor out of the field.
      for (const [name, words] of [['Headline', 'عيد سعيد'], ['Text', 'خصم ١٠٪ على كل القطع.']]) { await label(name).click(); await page.keyboard.type(words, { delay: 15 }); await yes(await label(name).inputValue() === words, `typed into ${name}: ${await label(name).inputValue()}`) }
      await label('Coupon to show').selectOption({ index: 1 }); await $('input[type=file]').setInputFiles([PHOTO]); await $('.one-photo img').waitFor(); await label('Button').selectOption({ label: 'To the shop' }); await sound()
      if (t.phone) await press('Preview'); await page.frameLocator('iframe').getByText('عيد سعيد').first().waitFor(); if (t.phone) { await sound(); await press('Close', $('dialog[open]')) }
      await t.save(); await said('It is on the store'); await $('.running').filter({ hasText: 'عيد سعيد' }).waitFor(); await yes((await store('/')).includes('عيد سعيد') || (await store('/api/shop/news').catch(() => '')).includes('عيد سعيد'), 'on the store')
      await quiet(); await $('.row.is-news').filter({ hasText: 'عيد سعيد' }).locator('.row-more').click(); await $('dialog.menu').getByText('Switch off', { exact: true }).click(); await said('off the store')
    })
    await part('numbers', async () => {
      await go('#/numbers', '.num-hero'); await sound(); for (const d of ['7 days', '90 days', 'A year', '30 days']) { await press(d); await $('.num-hero').filter({ hasText: d === 'A year' ? 'year' : d }).waitFor() }
      const n = await call('GET', '/numbers?days=30'); await yes((await $('.num-hero').textContent()).replace(/\D/g, '').startsWith(String(Math.floor(n.sales.now ?? n.sales))), 'the sum the server gives')
      await yes((await $('.num-hero').boundingBox()).y < 300, 'the sum is seen first'); await $('.chart-list summary').click(); await $('.chart-list table').waitFor(); await sound()
    })
  },
}

const SCREENS = [['#/orders', '.list-screen'], ['#/orders/new', '.sold'], ['ORDER', '.order-line'], ['#/products', '.list-screen'], ['PRODUCT', 'form'], ['#/stock', '.list-screen'], ['#/stock?tab=parts', '.cell'], ['#/numbers', '.numbers, .is-numbers'], ['#/more', '.places'], ['#/news', '.list-screen'], ['#/news/new', '.kinds'], ['#/coupons', '.list-screen'], ['#/coupons/new', '.save-bar'], ['#/home', '.home-add, .lines, .line-none'], ['#/email', '.is-switch'], ['#/shop', 'form'], ['#/email', '.is-switch'], ['#/tags', 'input'], ['#/beads', 'form']]
async function widths(name, t) {
  await t.$('.list-screen').first().waitFor()
  const { orders } = await t.call('GET', '/orders'), { products } = await t.call('GET', '/products')
  for (const width of [320, 390, 820, 940, 1440]) {
    await t.page.setViewportSize({ width, height: 800 })
    for (const [hash, wait] of SCREENS) {
      const to = hash === 'ORDER' ? orders[0] && `#/orders/${orders[0].number}` : hash === 'PRODUCT' ? products[0] && `#/products/${products[0].id}` : hash
      if (!to || (to === '#/more' && width > 1000)) continue
      await t.part(`${to} at ${width}`, async () => { await t.go(to, wait); await t.page.waitForTimeout(60); await t.sound() })
    }
  }
}
const arabic = async (call, more) => { await SHOPS.arabic(call); await call('PATCH', '/settings', { orders: { open: true, says: 'نتصل بك.' } }); const { products } = await call('GET', '/products'), p = products.find((x) => x.slug === 'heart-necklace'); const lines = [{ slug: p.slug, qty: 1 }], { total } = await more.send('/check', { lines }); await more.send('/orders', { lines, name: 'سارة عبد الرحمن المثال الطويل', email: 'a.very.long.address.for.the.checks@mail.example.com', phone: '+963 900 000 102', address: 'شارع المثال ١٢\nدمشق', note: 'هدية', total, key: 'an-order-for-the-checks-ar' }) }

const jobs = []
for (const size of ['390x844', '1440x900']) if (!only || only === size) for (const [name, f] of Object.entries(WORK)) if (!onlyPart || onlyPart === name) jobs.push([name, size, SHOPS.busy, f])
if (!only) for (const [name, shop] of [['busy', SHOPS.busy], ['arabic', arabic], ['empty', SHOPS.empty]]) if (!onlyPart || onlyPart === 'widths') jobs.push([name, '1440x800', shop, (t) => widths(name, t)])
await Promise.all(jobs.map(async ([name, size, shop, f]) => {
  let t, post
  try { post = name === 'email' && await mailServer(); t = await open(name, size, shop, post ? { mailServer: { tls: post.tls, direct: [] } } : {}); t.post = post; await f(t) } catch (e) { wrong.push(`${name} ${size}: ${e.message.split('\n')[0]}`) } finally { await t?.done(); if (post) await post.close() }
}))
const said = [...new Set(wrong)]
const seconds = Math.round((Date.now() - started) / 1000)
if (said.length) { console.error(`${said.length} things are wrong (${seconds} s), pictures in ${out}\n- ${said.join('\n- ')}`); process.exit(1) }
console.log(`The owner's work goes as it should, ${seconds} s.`); process.exit(0)
