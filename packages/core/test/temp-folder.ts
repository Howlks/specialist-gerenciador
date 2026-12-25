// Temporary folders for the tests, removed when the test file ends. Every folder a test creates under the system
// temp folder goes through `tempFolder`, so local runs do not pile up `sa-*` folders in %TEMP% or /tmp.
// The same helper lives in packages/cli/test/temp-folder.ts.
import { chmodSync, lstatSync, mkdtempSync, readdirSync, rmSync, rmdirSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll } from 'vitest'

const created: string[] = []

/** Creates `<temp>/<prefix>XXXXXX` and registers it to be removed after the test file. */
export function tempFolder(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  created.push(dir)
  return dir
}

const pause = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

// On Windows an antivirus, or a process that has just ended, can hold a file for a moment: tries again for about 2 s.
function retry(remove: () => void): void {
  for (let attempt = 0; ; attempt++) {
    try {
      return remove()
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code ?? ''
      if (code === 'ENOENT') return
      if (attempt >= 20 || !['EBUSY', 'EPERM', 'EACCES', 'ENOTEMPTY'].includes(code)) throw e
      pause(100)
    }
  }
}

/**
 * Removes a tree by hand (readdir, unlink, rmdir), because `fs.rmSync` on older Node 24 skips paths with non-ASCII
 * letters on Windows. Read-only files and folders get write permission first. Links are removed, never followed.
 */
export function removeTree(path: string): void {
  let st
  try {
    st = lstatSync(path)
  } catch {
    return
  }
  if (st.isSymbolicLink()) {
    // A link to a folder (or a junction) on Windows only goes away with rmdir.
    return retry(() => {
      try {
        unlinkSync(path)
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EPERM' && (e as NodeJS.ErrnoException).code !== 'EISDIR') throw e
        rmdirSync(path)
      }
    })
  }
  if (st.isDirectory()) {
    try {
      chmodSync(path, 0o755)
    } catch {
      // not ours to change: the removal below says whether it matters
    }
    for (const name of readdirSync(path)) removeTree(join(path, name))
    return retry(() => rmdirSync(path))
  }
  try {
    chmodSync(path, 0o666)
  } catch {
    // idem
  }
  retry(() => unlinkSync(path))
}

/** A file another process still holds: an antivirus scan, or a child process that has just ended. */
const busy = (e: unknown) => ['EBUSY', 'EPERM', 'EACCES', 'ENOTEMPTY'].includes((e as NodeJS.ErrnoException).code ?? '')

afterAll(() => {
  for (const dir of created.splice(0)) {
    try {
      removeTree(dir)
    } catch (e) {
      if (!busy(e)) throw e
      // Still held after the 2 s above, which a busy Windows machine can take: Node's own retries, 200 ms longer each
      // time, for about 4 s more. A folder still held then is left in the system temp folder; the tests do not check the
      // cleanup.
      try {
        rmSync(dir, { recursive: true, force: true, maxRetries: 6, retryDelay: 200 })
      } catch (again) {
        if (!busy(again)) throw again
      }
    }
  }
  // A file with hundreds of folders takes more than the default 10 s to clean on Windows.
}, 120_000)
