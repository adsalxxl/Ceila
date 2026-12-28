// Phone numbers: read however they are written, kept as +963933111222. "Possible" is asked, not "valid": a country opens new ranges
// sooner than any list knows them.
import { isSupportedCountry, parsePhoneNumberFromString } from 'libphonenumber-js/min'

const known = (country) => (typeof country === 'string' && isSupportedCountry(country) ? country : undefined)
const plain = (s) => s.replace(/[^\d+]/g, '').replace(/^00/, '+')
const parse = (s, country) => { const p = parsePhoneNumberFromString(plain(s), { defaultCountry: country, extract: false }); return p?.isPossible() ? p : null }

/** What a shopper wrote, with the country she chose. Throws a sentence for her. */
export function readPhone(s, country) {
  const n = plain(s)
  if (n.replace(/\D/g, '').length < 4 || !/^[+\d\s()./-]+$/.test(s) || n.lastIndexOf('+') > 0) throw 'Write a phone number we can reach you at.'
  if (n[0] !== '+' && !known(country)) throw 'Choose the country of this number, or write it with its country code, such as +44.'
  const p = parse(s, known(country))
  if (!p) throw 'This number does not look complete. Look at it once more, and at its country.'
  return p.number
}
/** A number the owner writes down: with a country code it is put into the same form, anything else stays as she wrote it. */
export const international = (s) => (/^\s*(\+|00)/.test(s) ? parse(s)?.number ?? s : s)
/** +963 933 111 222, easier to read out. */
export const readable = (s) => (/^\+\d+$/.test(s) ? parse(s)?.formatInternational() ?? s : s)

/** The country the page starts with: where Cloudflare says she is, else that of the shop's own phone, else none. XX: not known, T1: Tor. */
export function countryFor(seen, own) {
  if (known(seen)) return seen
  for (const s of own) { const p = s && parse(s), c = p && (p.country || p.getPossibleCountries()[0]); if (c) return c }
  return null
}

