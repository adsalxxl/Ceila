/** Something the owner can put right: goes out as { error: { code, message, ... } }. */
export class Problem extends Error {
  constructor(status, code, message, more = {}) {
    super(message)
    Object.assign(this, { status, code, more })
  }
}
export const gone = (what) => new Problem(404, 'not_found', `This ${what} is not there any more.`)
