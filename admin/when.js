// Days and times as a person says them, in the time zone of the shop.
import { shop } from './api.js'
import { T } from './texts.js'

const zone = () => shop.settings?.timeZone || 'Asia/Damascus'
const write = (d, o) => new Intl.DateTimeFormat('en-GB', { timeZone: zone(), ...o }).format(d)
/** The day of a moment as it is stored: 2027-01-31. */
export const dayOf = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: zone(), year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(d))
export const today = () => dayOf(Date.now())
const noon = (day) => Date.parse(`${day}T12:00:00Z`)
export const shiftDay = (day, n) => new Date(noon(day) + n * 864e5).toISOString().slice(0, 10)
export const daysFrom = (a, b) => Math.round((noon(b) - noon(a)) / 864e5)
const plain = (day, o) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o }).format(noon(day))
/** "31 January", with the year only where it could be another one. */
export function dayText(day, { short = false } = {}) {
  if (!day) return ''
  return plain(day, { day: 'numeric', month: short ? 'short' : 'long', ...(Math.abs(daysFrom(today(), day)) > 300 ? { year: 'numeric' } : {}) })
}
export const monthText = (day) => plain(day, { month: 'long' })
export const monthShort = (day) => plain(day, { month: 'short' })
/** "Today", "Yesterday", "Wednesday", "3 January". */
export function dayName(day) {
  const n = daysFrom(day, today())
  return n === 0 ? T.when.today : n === 1 ? T.when.yesterday : n > 1 && n < 7 ? plain(day, { weekday: 'long' }) : dayText(day)
}
/** The same inside a sentence. */
export const dayInside = (day) => { const n = daysFrom(day, today()); return n === 0 || n === 1 || n === -1 ? T.when.inside[n] : dayText(day) }
export function whenText(iso) {
  const min = Math.floor((Date.now() - new Date(iso)) / 6e4)
  if (min >= 0 && min < 60) return min < 1 ? T.when.now : T.when.minutes(min)
  return `${dayName(dayOf(iso))}, ${write(new Date(iso), { hour: '2-digit', minute: '2-digit' })}`
}
