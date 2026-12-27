// A fresh volume belongs to root. In the container the program starts as root, makes the data folder its own and goes on as "node".
import { lchownSync, mkdirSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { join } from 'node:path'

export function stepDown(dir, uid = 1000, gid = 1000) {
  mkdirSync(dir, { recursive: true })
  if (process.getuid() !== 0) return
  // lchown: a link is changed itself, never the file it points to.
  lchownSync(dir, uid, gid)
  for (const f of readdirSync(dir, { recursive: true })) lchownSync(join(dir, f), uid, gid)
  process.setgroups([])
  process.setgid(gid)
  process.setuid(uid)
}

/** Is the folder on a disk that was mounted into the container? Without one it goes with the container. Where that cannot be told: yes. */
export function onVolume(dir, mounts) {
  try {
    const at = realpathSync(dir)
    // The fifth word of each line is where something is mounted, a space in it written as \040.
    return (mounts ?? readFileSync('/proc/self/mountinfo', 'utf8')).split('\n').map((line) => line.split(' ')[4]?.replaceAll('\\040', ' '))
      .some((point) => point && point !== '/' && `${at}/`.startsWith(`${point}/`))
  } catch { return true }
}
