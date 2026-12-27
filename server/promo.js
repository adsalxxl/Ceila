// Coupons and news: both run from one day to another, or until they are switched off.
import { now, tx } from './db.js'
import { Problem, gone } from './problem.js'

/** Codes are compared in capitals, however they were typed. */
export const codeOf = (text) => text.normalize('NFKC').replace(/[\s\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').toUpperCase()

export function promo({ db, all, one, run, today, photoOut, field }) {
  const stateOf = (r, day, usedUp = false) => (!r.is_on ? 'off' : r.until_day && r.until_day < day ? 'over' : usedUp ? 'used-up' : r.from_day && r.from_day > day ? 'waits' : 'runs')

  const usedBy = (id) => one("SELECT count(*) AS n FROM orders WHERE coupon_id = ? AND state <> 'cancelled'", id).n
  const couponOut = (r) => {
    const used = usedBy(r.id)
    return {
      id: r.id, code: r.code, kind: r.kind, value: r.kind === 'amount' ? r.value / 100 : r.value, from: r.from_day, until: r.until_day,
      least: r.least === null ? null : r.least / 100, times: r.times, on: !!r.is_on, note: r.note, used, state: stateOf(r, today(), r.times !== null && used >= r.times),
    }
  }
  const couponRow = (id) => one('SELECT * FROM coupons WHERE id = ?', /^\d{1,15}$/.test(id) ? Number(id) : -1) || (() => { throw gone('coupon') })()
  const coupon = (id) => couponOut(couponRow(id))
  const NAMES = { from: 'from_day', until: 'until_day', on: 'is_on' }
  function save(table, id, columns) {
    const set = Object.entries(columns).map(([k, v]) => [NAMES[k] || k, typeof v === 'boolean' ? +v : v])
    if (set.length) run(`UPDATE ${table} SET ${set.map(([c]) => `${c} = ?`)} WHERE id = ?`, ...set.map(([, v]) => v), id)
    const r = one(`SELECT * FROM ${table} WHERE id = ?`, id)
    if (r.from_day && r.until_day && r.until_day < r.from_day) throw field('until', 'The last day has to come after the first one.')
    return r
  }
  function saveCoupon(id, input) {
    if (input.code !== undefined && one('SELECT 1 FROM coupons WHERE code = ? AND id <> ?', input.code, id)) throw new Problem(409, 'exists', 'There is already a coupon with this code.', { fields: { code: 'There is already a coupon with this code.' } })
    save('coupons', id, input)
  }

  const newsOut = (r) => {
    const photo = r.photo_id && one('SELECT * FROM photos WHERE id = ?', r.photo_id)
    return {
      id: r.id, kind: r.kind, title: r.title, text: r.text, button: r.button_link ? { text: r.button_text, link: r.button_link } : null, coupon: r.coupon,
      photoId: r.photo_id, photo: photo ? photoOut(photo) : null, from: r.from_day, until: r.until_day, on: !!r.is_on, look: r.look, createdAt: r.created_at, state: stateOf(r, today()),
    }
  }
  const newsRow = (id) => one('SELECT * FROM news WHERE id = ?', /^\d{1,15}$/.test(id) ? Number(id) : -1) || (() => { throw gone('news') })()
  const loosen = (photo) => photo && run('UPDATE photos SET loose_since = ? WHERE id = ?', now(), photo)
  function saveNews(id, { button, photoId, ...input }) {
    const before = one('SELECT * FROM news WHERE id = ?', id), columns = { ...input }
    if (button !== undefined) Object.assign(columns, { button_text: button?.text || '', button_link: button?.link || '' })
    if (photoId !== undefined && photoId !== before.photo_id) {
      // A photo belongs to one thing only: a product or one piece of news.
      if (photoId && !run('UPDATE photos SET loose_since = NULL WHERE id = ? AND product_id IS NULL AND loose_since IS NOT NULL', photoId).changes) throw field('photoId', 'This photo is not there any more. Add it again.')
      loosen(before.photo_id)
      columns.photo_id = photoId
    }
    const r = save('news', id, columns)
    if (r.kind === 'popup' && !r.title) throw field('title', 'Give the popup a title.')
    if (!r.title && !r.text) throw field('text', 'Write what the bar should say.')
  }

  return {
    coupons: () => ({ coupons: all('SELECT * FROM coupons ORDER BY id DESC').map(couponOut) }),
    addCoupon: (input) => coupon(tx(db, () => { const id = Number(run('INSERT INTO coupons (code, kind) VALUES (?, ?)', `\n${Math.random()}`, input.kind).lastInsertRowid); saveCoupon(id, input); return id })),
    couponKind: (id) => couponRow(id).kind,
    editCoupon(id, input) { const r = couponRow(id); tx(db, () => saveCoupon(r.id, input)); return coupon(id) },
    /** Orders keep the code and what it took off. */
    deleteCoupon: (id) => { run('DELETE FROM coupons WHERE id = ?', couponRow(id).id) },
    /** A coupon that counts today, in hundredths, or null. */
    runningCoupon(code) {
      const r = one('SELECT * FROM coupons WHERE code = ?', codeOf(code))
      return r && couponOut(r).state === 'runs' ? { id: r.id, code: r.code, kind: r.kind, value: r.value, least: r.least } : null
    },

    news: () => ({ news: all('SELECT * FROM news ORDER BY id DESC').map(newsOut) }),
    addNews: (input) => { const id = tx(db, () => { const id = Number(run('INSERT INTO news (kind, created_at) VALUES (?, ?)', input.kind, now()).lastInsertRowid); saveNews(id, input); return id }); return newsOut(newsRow(id)) },
    editNews(id, input) { const r = newsRow(id); tx(db, () => saveNews(r.id, input)); return newsOut(newsRow(id)) },
    deleteNews(id) { const r = newsRow(id); tx(db, () => { run('DELETE FROM news WHERE id = ?', r.id); loosen(r.photo_id) }) },
    /** What the store shows today: of each kind the newest that runs. A coupon that does not work is not named. */
    runningNews() {
      const running = all('SELECT * FROM news ORDER BY id DESC').map(newsOut).filter((n) => n.state === 'runs')
      return Object.fromEntries(['bar', 'popup'].map((kind) => {
        const n = running.find((x) => x.kind === kind)
        return [kind, n ? { id: n.id, title: n.title, text: n.text, button: n.button, coupon: n.coupon && this.runningCoupon(n.coupon) ? n.coupon : null, photo: n.photo, until: n.until, look: n.look } : null]
      }))
    },
  }
}
