// Countries and phone numbers for the order form. Fetched only when the form opens: the list of all number plans is large.
// The server checks the number again by the same rules (server/phone.js).
import { getCountries, getCountryCallingCode, parsePhoneNumberFromString, AsYouType } from 'libphonenumber-js/min'
import { fold } from './words.js'

const names = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' })
export const countries = getCountries().map((id) => ({ id, name: names.of(id) || id, code: getCountryCallingCode(id) })).sort((a, b) => a.name.localeCompare(b.name, 'en'))
/** Digits of every script to 0 to 9; only they and a + in front count. */
const plain = (text) => fold(text).replace(/[^\d+]/g, '').replace(/^00/, '+')

/** The country a number says itself, as soon as that is clear; "now" stays when several share one code (+1, +44) and it is one of them. */
export function countryOf(text, now) {
  const n = plain(text)
  if (n[0] !== '+' || n.length < 2) return ''
  const t = new AsYouType(); t.input(n)
  const code = t.getCallingCode(), exact = t.getCountry()
  if (!code) return ''
  if (exact) return exact
  return now && getCountryCallingCode(now) === code ? now : t.getNumber()?.getPossibleCountries()[0] || countries.find((c) => c.code === code)?.id || ''
}
/** She chose another country for a number that says its own: the code in front goes, the rest stays. undefined: nothing to change. */
export function without(text, country) {
  const n = plain(text)
  if (n[0] !== '+' || !country) return undefined
  const t = new AsYouType(); t.input(n)
  const code = t.getCallingCode()
  return !code ? (n === '+' ? '' : undefined) : code === getCountryCallingCode(country) ? undefined : n.slice(1 + code.length)
}
/** A sentence, or nothing when it could be a number. "Possible", not "valid": new number ranges are not refused. */
export function wrongWith(text, country, says) {
  const n = plain(text)
  if (n[0] !== '+' && !country) return says.needCountry
  const p = parsePhoneNumberFromString(n, { defaultCountry: country || undefined, extract: false })
  return p?.isPossible() ? '' : says.wrongPhone
}
