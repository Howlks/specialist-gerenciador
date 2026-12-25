// One file read safely, for the readers that go through folders of a person or of a stranger: it is opened once, and what is
// checked and read is what was opened, so a change of the file in between passes no check.
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs'

/** A pipe never blocks the open. */
const OPEN = constants.O_RDONLY | (constants.O_NONBLOCK ?? 0)
/** Not on Windows, where a link is looked for after the open. */
const NO_LINK = constants.O_NOFOLLOW ?? 0
const CHUNK = 64 * 1024

/** Whether the path is a link, or now leads to something else than what was opened. */
function moved(path: string, fd: number): boolean {
  const now = lstatSync(path, { bigint: true })
  return now.isSymbolicLink() || now.ino !== fstatSync(fd, { bigint: true }).ino
}

/**
 * The bytes of a regular file, `max` at most: `big` when it has more, whatever size it said before, and null when it is not
 * a regular file or, unless `links`, when it is a link. Throws what the system says when it cannot be opened or read.
 */
export function readRegular(path: string, max: number, { links = false }: { links?: boolean } = {}): Buffer | 'big' | null {
  let fd: number
  try {
    fd = openSync(path, links ? OPEN : OPEN | NO_LINK)
  } catch (e) {
    if (!links && (e as NodeJS.ErrnoException).code === 'ELOOP') return null
    throw e
  }
  try {
    const st = fstatSync(fd)
    if (!st.isFile() || (!links && moved(path, fd))) return null
    if (st.size > max) return 'big'
    const parts: Buffer[] = []
    let total = 0
    for (;;) {
      // The first piece holds the size it says and one byte more, which shows whether there is more.
      const part = Buffer.allocUnsafe(Math.min(max + 1 - total, total ? CHUNK : st.size + 1))
      const got = readSync(fd, part, 0, part.length, null)
      if (!got) return Buffer.concat(parts, total)
      total += got
      if (total > max) return 'big'
      parts.push(part.subarray(0, got))
    }
  } finally {
    closeSync(fd)
  }
}
