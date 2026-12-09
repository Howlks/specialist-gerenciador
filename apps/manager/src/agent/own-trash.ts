// The app's own trash: the folders a removal leaves in ~/.specialist-agent/lixeira or in <base>/.sa-lixeira when the system
// trash does not take them, and the .zip files in "Para a web" that no item lists any more. They may hold many GB of the
// user's apps and models, so nothing here runs on its own: Settings shows the size, and emptying only runs from its button,
// after the window's confirmation (files-on-disk.md R15).
import { chmod, lstat, readdir, rmdir, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import type { OwnTrashInfo } from '../shared/types.ts'
import { pathKey } from './agent-sources.ts'
import type { Ctx } from './env.ts'
import type { Web } from './web.ts'
import { WEB_FOLDER } from './web.ts'

const code = (e: unknown) => (e as NodeJS.ErrnoException).code

/** The size of a file or of a whole folder, without following links. Unreadable parts count as 0. */
async function sizeOf(p: string): Promise<number> {
  try {
    const st = await lstat(p)
    if (!st.isDirectory()) return st.isFile() ? st.size : 0
    let total = 0
    for (const name of await readdir(p)) total += await sizeOf(join(p, name))
    return total
  } catch {
    return 0
  }
}

/**
 * Removes a file or a whole folder item by item, without blocking the agent: `fs.rm` of the older Node 24 skips a path with
 * an accent on Windows. A link goes as a link; a read-only file gets write permission first.
 */
export async function removeTree(p: string): Promise<void> {
  let st
  try {
    st = await lstat(p)
  } catch (e) {
    if (code(e) === 'ENOENT') return
    throw e
  }
  if (st.isDirectory()) {
    for (const name of await readdir(p)) await removeTree(join(p, name))
    return rmdir(p)
  }
  try {
    await unlink(p)
  } catch (e) {
    if (code(e) === 'ENOENT') return
    // A junction or a folder link on Windows goes as an empty folder, without going into it.
    if (st.isSymbolicLink()) return rmdir(p)
    if (code(e) !== 'EPERM' && code(e) !== 'EACCES') throw e
    await chmod(p, 0o666)
    await unlink(p)
  }
}

const children = async (dir: string) => {
  try {
    return (await readdir(dir)).map((n) => join(dir, n))
  } catch {
    return []
  }
}

export type OwnTrash = ReturnType<typeof createOwnTrash>

export function createOwnTrash(ctx: Pick<Ctx, 'trashDir' | 'base'>, web: Pick<Web, 'list'>, more: () => string[] = () => []) {
  /**
   * Where removals were kept: the agent's folder, the `.sa-lixeira` of the base folder in use and the `more` ones (the
   * `.sa-lixeira` inside the user's and the known projects' `.claude/agents`, settings.md R20).
   */
  const folders = () => {
    // One folder once, also when Windows writes it with another case: counted and emptied once (settings.md R20).
    const out = new Map<string, string>()
    for (const f of [ctx.trashDir, join(ctx.base, '.sa-lixeira'), ...more()]) if (!out.has(pathKey(f))) out.set(pathKey(f), f)
    return [...out.values()]
  }

  /** The `.zip` files in "Para a web" that no record of the web screen lists. */
  async function orphanZips(): Promise<string[]> {
    const listed = new Set(web.list().flatMap((r) => r.files.map((f) => f.file.toLowerCase())))
    return (await children(join(ctx.base, WEB_FOLDER))).filter((f) => f.toLowerCase().endsWith('.zip') && !listed.has(f.toLowerCase()))
  }

  async function items(): Promise<string[]> {
    return [...(await Promise.all(folders().map(children))).flat(), ...(await orphanZips())]
  }

  async function info(): Promise<OwnTrashInfo> {
    const list = await items()
    let bytes = 0
    for (const p of list) bytes += await sizeOf(p)
    return { items: list.length, bytes }
  }

  /** Deletes for good what is in the app's trash and the orphan `.zip` files. What cannot be deleted (in use) stays. */
  async function empty(): Promise<OwnTrashInfo> {
    for (const p of await items()) {
      try {
        await removeTree(p)
      } catch {
        // in use or without permission: stays, and the size after says so
      }
    }
    return info()
  }

  return { folders, info, empty }
}
