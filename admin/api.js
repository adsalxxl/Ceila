// Talks to the server. When the session is gone it asks for the login over the open page and then does the same call again,
// so nobody who is saving notices more than the question.
import { T } from './texts.js'

export class Failure extends Error {
  constructor(code, message, { status = 0, fields = {}, wait = 0, count = 0 } = {}) { super(message); Object.assign(this, { code, status, fields, wait, count }) }
}
let askAgain = null
export const onSignedOut = (f) => { askAgain = f }
let asking = null
export const signedOut = () => (asking ||= askAgain().finally(() => { asking = null }))

async function failure(status, body, headers) {
  const e = body?.error || {}
  const message = status === 404 ? T.errors.missing : status >= 500 || !e.message ? T.errors.server : e.message
  return new Failure(e.code || (status >= 500 ? 'server' : 'refused'), message, { status, fields: e.fields || {}, count: e.count || 0, wait: Number(headers('Retry-After')) || 0 })
}

export async function api(method, path, body, { own = false } = {}) {
  for (;;) {
    let res, data
    try {
      res = await fetch(`/api/admin${path}`, { method, headers: body === undefined ? (method === 'GET' ? {} : { 'Content-Type': 'application/json' }) : { 'Content-Type': 'application/json' }, body: body === undefined ? (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) ? '{}' : undefined) : JSON.stringify(body), signal: AbortSignal.timeout(30000), credentials: 'same-origin', cache: 'no-store' })
      const text = await res.text()
      try { data = text ? JSON.parse(text) : null } catch { data = null }
    } catch { throw new Failure('offline', T.errors.offline) }
    if (res.ok) return data
    if (res.status === 401 && !own && data?.error?.code === 'signed_out') { await signedOut(); continue }
    throw await failure(res.status, data, (k) => res.headers.get(k))
  }
}

/** Sends one photo, tells how far it is (0 to 100). */
export function sendPhoto(blob, onProgress) {
  let xhr
  const once = () => new Promise((done, fail) => {
    xhr = new XMLHttpRequest()
    const form = new FormData()
    form.append('photo', blob, 'photo')
    xhr.open('POST', '/api/admin/photos')
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)) }
    // No fixed limit on a slow line, only on one that stands still.
    let still
    const alive = () => { clearTimeout(still); still = setTimeout(() => xhr.abort(), 60000) }
    xhr.upload.addEventListener('progress', alive); alive()
    xhr.onloadend = () => clearTimeout(still)
    xhr.onerror = xhr.onabort = () => fail(new Failure('offline', T.errors.offline))
    xhr.onload = async () => {
      let data = null
      try { data = JSON.parse(xhr.responseText) } catch { /* not ours */ }
      if (xhr.status >= 200 && xhr.status < 300 && data) return done(data)
      if (xhr.status === 401) { await signedOut(); onProgress(0); return once().then(done, fail) }
      fail(await failure(xhr.status, data, (k) => xhr.getResponseHeader(k)))
    }
    xhr.send(form)
  })
  return { done: once(), stop: () => xhr?.abort() }
}

// What the screens share. Shown at once from here, then asked for again.
export const shop = { products: null, deleted: null, categories: null, tags: null, settings: null, user: '' }
export async function load(...what) {
  await Promise.all(what.map(async (k) => {
    if (k === 'products') Object.assign(shop, await api('GET', '/products'))
    else if (k === 'settings') shop.settings = await api('GET', '/settings')
    else shop[k] = (await api('GET', `/${k}`))[k]
  }))
  return shop
}
/** Puts a changed product into the list that is already here. */
export function keep(p) {
  if (!shop.products) return
  const i = shop.products.findIndex((x) => x.id === p.id)
  if (i >= 0) shop.products[i] = p; else shop.products.unshift(p)
  if (shop.deleted) shop.deleted = shop.deleted.filter((x) => x.id !== p.id)
}

// What was typed and not saved yet stays on this device, also when the phone closes the page while the camera is open.
const KEY = 'ceila-admin-draft:'
export const drafts = {
  get(k) { try { return JSON.parse(localStorage.getItem(KEY + k)) } catch { return null } },
  set(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)) } catch { /* full or not allowed: the page itself still has it */ } },
  drop(k) { try { localStorage.removeItem(KEY + k) } catch { /* nothing to do */ } },
  clear() { try { for (const k of Object.keys(localStorage)) if (k.startsWith(KEY)) localStorage.removeItem(k) } catch { /* nothing to do */ } },
}
