// What a marketplace offers for a plugin at a moment, as one hash (docs/specs/manager/install-update-toggle-remove.md R6):
// the plugin's whole entry in marketplace.json and, when its source is a folder of the marketplace, that folder's files.
// `claude plugin update` takes no version, so this is how the update knows it is still what the window showed.
import { createHash } from 'node:crypto'
import { lstatSync, readdirSync, readFileSync, readlinkSync } from 'node:fs'
import { isAbsolute, join, relative } from 'node:path'

/** Past these, a file counts by its name and size only: a plugin is text, and the check reads every plugin. */
const MAX_FILES = 5000
const MAX_BYTES = 50 * 1024 * 1024

export function pluginMark(loc: string, entry: { source?: unknown }): string {
  const hash = createHash('sha256').update(JSON.stringify(entry))
  if (typeof entry.source !== 'string') return hash.digest('hex')
  const root = join(loc, entry.source)
  const inside = relative(loc, root)
  if (inside.startsWith('..') || isAbsolute(inside)) return hash.digest('hex')
  let files = 0
  let bytes = 0
  const walk = (dir: string, at: string) => {
    let names: string[]
    try {
      names = readdirSync(dir).sort()
    } catch {
      hash.update(`\0unreadable ${at}`)
      return
    }
    for (const name of names) {
      if (name === '.git') continue
      const path = join(dir, name)
      const here = `${at}/${name}`
      try {
        const info = lstatSync(path)
        if (info.isDirectory()) walk(path, here)
        else if (info.isSymbolicLink()) hash.update(`\0link ${here}\0${readlinkSync(path)}`)
        else if (info.isFile()) {
          hash.update(`\0file ${here}\0${info.size}\0`)
          if (++files <= MAX_FILES && (bytes += info.size) <= MAX_BYTES) hash.update(readFileSync(path))
        }
      } catch {
        hash.update(`\0unreadable ${here}`)
      }
    }
  }
  walk(root, '')
  return hash.digest('hex')
}
