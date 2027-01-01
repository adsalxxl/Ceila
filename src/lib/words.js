// The owner writes in any script; the site around her words stays English and left to right.
export const RTL = /[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}]/u

/** For the tag around her words: they find their own direction, and Arabic gets room for its marks (see [data-rtl] in site.css). */
export const auto = (text) => ` dir="auto"${RTL.test(text) ? ' data-rtl' : ''}`
/** Her words inside a sentence of ours where no tag can stand: a label, a title. Invisible signs keep the two apart. */
export const apart = (text) => (RTL.test(text) ? `\u2068${text}\u2069` : text)

/** For searching: without accents, short vowels and tatweel; the forms of alef, ة and ه, ى and ي count as one letter, as do the
    Persian ones; every digit is 0 to 9. */
export const fold = (text) => text.normalize('NFKD').replace(/[\p{Mn}\u0640\u200b-\u200f]/gu, '').toLowerCase()
  .replace(/ٱ/g, 'ا').replace(/ة/g, 'ه').replace(/[ىی]/g, 'ي').replace(/ک/g, 'ك').replace(/[٠-٩۰-۹]/g, (d) => d.charCodeAt(0) & 15)

/** The last day of a sale in words: "Until Sunday". Days are written 2027-01-31. */
export function until(day, today) {
  const at = (d) => Date.parse(`${d}T12:00:00Z`), left = Math.round((at(day) - at(today)) / 864e5), say = (o) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'UTC' }).format(at(day))
  return left <= 0 ? 'Only today' : left === 1 ? 'Until tomorrow' : left < 7 ? `Until ${say({ weekday: 'long' })}` : `Until ${say({ day: 'numeric', month: 'long', ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) })}`
}
/** "14:00" as 2:00 pm */
export const clock = (t) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}` }
/** The hours for local pickup, { from, until }: "between 2:00 pm and 5:00 pm" */
export const between = ({ from, until }) => `between ${clock(from)} and ${clock(until)}`
