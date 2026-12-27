// Pictures from the owner: opened and written again by sharp, under a name of our own. Nothing of the original file is kept.
import { randomBytes } from 'node:crypto'
import { copyFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { Problem } from './problem.js'

export const MAX_BYTES = 15 * 1024 * 1024
const MAX_PIXELS = 80e6
sharp.cache(false)

export const fileOf = (dir, id, small) => join(dir, 'photos', `${id}${small ? '-600' : ''}.webp`)
const newId = () => randomBytes(9).toString('base64url').replace(/[-_]/g, 'x')

/** By the first bytes, not by what the browser says. */
function kindOf(b) {
  const head = b.toString('latin1', 0, 32)
  if (head.startsWith('\xff\xd8\xff') || head.startsWith('\x89PNG\r\n') || head.startsWith('GIF8') || (head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP')) return 'ok'
  if (head.slice(4, 8) !== 'ftyp') return null
  if (/avi[fs]/.test(head.slice(8))) return 'ok'
  return /hei[cxms]|hev[cmsx]|mif1|msf1/.test(head.slice(8)) ? 'heic' : null
}

let last = Promise.resolve() // one at a time: large pictures need memory
export function takeIn(dir, buffer) {
  const kind = kindOf(buffer)
  if (kind === 'heic') throw new Problem(415, 'heic', 'This photo is in the iPhone format HEIC, which browsers cannot show. On the iPhone choose Settings, Camera, Formats, Most Compatible, or send the photo to yourself first: it then becomes a JPEG.')
  if (!kind) throw new Problem(415, 'not_a_picture', 'This file is not a picture we can read. Use a JPEG, PNG, WebP, AVIF or GIF.')
  const job = last.then(() => write(dir, buffer))
  last = job.catch(() => {})
  return job
}
async function write(dir, buffer) {
  const id = newId()
  const open = () => sharp(buffer, { limitInputPixels: MAX_PIXELS, failOn: 'error' }).autoOrient()
  try {
    const size = (w, h) => ({ width: w, height: h, fit: 'inside', withoutEnlargement: true })
    const large = await open().resize(size(1200, 4000)).webp({ quality: 84, smartSubsample: true }).toBuffer({ resolveWithObject: true })
    const small = await sharp(large.data).resize(size(600, 2000)).webp({ quality: 80, smartSubsample: true }).toBuffer()
    await writeFile(fileOf(dir, id), large.data)
    await writeFile(fileOf(dir, id, true), small)
    return { id, width: large.info.width, height: large.info.height }
  } catch (e) {
    await drop(dir, id)
    if (/pixel limit/i.test(e.message)) throw new Problem(413, 'too_large', 'This picture has too many pixels. Send one with at most 80 megapixels.')
    if (e.code) throw e // the disk, not the picture
    throw new Problem(415, 'not_a_picture', 'This picture is damaged or not complete. Try to save it again, or use another one.')
  }
}
/** A picture of the first stock, as it is. */
export async function seedPhoto(dir, file) {
  const id = newId(), { width, height } = await sharp(file).metadata()
  await copyFile(file, fileOf(dir, id))
  await sharp(file).resize(600).webp({ quality: 80, smartSubsample: true }).toFile(fileOf(dir, id, true))
  return { id, width, height }
}
export async function duplicate(dir, id) {
  const to = newId()
  await copyFile(fileOf(dir, id), fileOf(dir, to))
  await copyFile(fileOf(dir, id, true), fileOf(dir, to, true))
  return to
}
export async function drop(dir, id) {
  for (const small of [false, true]) await rm(fileOf(dir, id, small), { force: true })
}
