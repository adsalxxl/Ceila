// A fresh volume belongs to root. In the container the program starts as root, makes the data folder its own and goes on as "node".
import { chownSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

export function stepDown(dir, uid = 1000, gid = 1000) {
  mkdirSync(dir, { recursive: true })
  if (process.getuid() !== 0) return
  chownSync(dir, uid, gid)
  for (const f of readdirSync(dir, { recursive: true })) chownSync(join(dir, f), uid, gid)
  process.setgroups([])
  process.setgid(gid)
  process.setuid(uid)
}
