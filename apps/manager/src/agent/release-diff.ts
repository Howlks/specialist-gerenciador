// What a released commit changes, before updating (rollback-skip-whats-new.md R25 to R31): the catalog's summary of the last
// release move, what the new version starts to ask for, and the text of each changed instruction file before and after.
//
// Nothing here writes in the item's folder: a commit already there is read with read-only git commands; a commit that is not
// goes to a new temporary folder (a depth-1 fetch, as the update of a shallow clone makes), which is deleted at the end.
import { mkdtempSync } from 'node:fs'
import { lstat, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, posix } from 'node:path'
import { INSTRUCTION_FILE, INSTRUCTION_TEXT_MAX, readReleaseChanges, startsToAsk } from '@specialist-agent/core/release-changes'
import type { CatalogItem } from '../shared/catalog.ts'
import type { Entry, InstructionChange, InstructionSide, InstructionWhy, PreviousVersion, ReleaseView, StatusInfo } from '../shared/types.ts'
import { MAX_OUT, type ExecLike } from './exec.ts'
import { realPath } from './files.ts'
import { removeTree } from './own-trash.ts'
import { releasedCommit } from './status.ts'

/** Each side of a file is cut at this many characters. */
export const MAX_TEXT = INSTRUCTION_TEXT_MAX
/** Files with their text; the rest is only counted. */
export const MAX_FILES = 10
/** A file over this size comes without its text (the scan reads up to the same size). */
export const MAX_BLOB = 300 * 1024
const FETCH_MS = 120000
const READ_MS = 20000
const FULL = /^[0-9a-f]{40}$/

const full = (c: string | null | undefined) => (c && FULL.test(c.toLowerCase()) ? c.toLowerCase() : null)

/**
 * One side of a file, cut at `MAX_TEXT` characters. A cut between the two halves of a surrogate pair (an emoji) would leave
 * half a character on screen, so the cut moves one back.
 */
export function cutText(text: string): InstructionSide {
  if (text.length <= MAX_TEXT) return { text, cut: false }
  const last = text.charCodeAt(MAX_TEXT - 1)
  return { text: text.slice(0, last >= 0xd800 && last <= 0xdbff ? MAX_TEXT - 1 : MAX_TEXT), cut: true }
}

/** The temporary folder goes even when Windows still holds a file for a moment (an antivirus, a git that was just killed). */
async function removeTemp(dir: string, tries = 5): Promise<void> {
  for (let n = 1; ; n++) {
    try {
      return await removeTree(dir)
    } catch {
      if (n >= tries) return
      await new Promise((r) => setTimeout(r, 200 * n))
    }
  }
}

/** The name of a temporary folder made here: the prefix plus the 6 letters or digits `mkdtemp` adds. */
const TEMP_PREFIX = 'sa-changes-'
const TEMP_NAME = /^sa-changes-[A-Za-z0-9]{6}$/
/** A temporary folder untouched for this long was left by a read that did not finish (the agent closed mid-fetch). */
export const STALE_MS = 24 * 3600 * 1000

/**
 * Removes the temporary folders earlier reads left in `root` (R32): only the names made here, only real folders (a link or a
 * junction is never followed nor removed) and only those untouched for 24 h. Anything else in `root` stays.
 */
export async function removeStale(root: string, now = Date.now()): Promise<void> {
  let list
  try {
    list = await readdir(root, { withFileTypes: true })
  } catch {
    return
  }
  for (const d of list) {
    if (!d.isDirectory() || !TEMP_NAME.test(d.name)) continue
    const path = join(root, d.name)
    try {
      const st = await lstat(path)
      if (st.isDirectory() && !st.isSymbolicLink() && now - st.mtimeMs > STALE_MS) await removeTemp(path)
    } catch {
      // gone in the meantime
    }
  }
}

/** Links read on each side: past them, a link counts as the short text git keeps for it. */
export const MAX_LINKS = 50

/** An instruction file of one commit: the blob with its text and, behind a link, the path the text comes from. */
interface Instruction {
  blob: string
  to?: string
}

/** The path a link leads to inside the repository, following the links on the way; null when it leaves it or never ends. */
async function follow(path: string, target: (link: string) => Promise<string | null | undefined>): Promise<string | null> {
  let parts = path.split('/')
  for (let hops = 0, n = 1; n <= parts.length; n++) {
    const text = await target(parts.slice(0, n).join('/'))
    if (text === undefined) continue
    if (text === null || ++hops > 20 || posix.isAbsolute(text)) return null
    const next = posix.normalize(posix.join(...parts.slice(0, n - 1), text, ...parts.slice(n))).replace(/\/$/, '')
    if (next === '..' || next.startsWith('../')) return null
    parts = next.split('/')
    n = 0
  }
  return parts.join('/')
}

/**
 * The instruction files of a tree (`ls-tree -r -z`) as an AI finds them on disk: a file that is a link, or sits behind a folder
 * that is one, has the text of the place the link leads to. `read` gives the text of a link's blob.
 */
export async function instructionsIn(list: string, read: (blob: string) => Promise<string | null>): Promise<Map<string, Instruction>> {
  const files = new Map<string, string>()
  const links = new Map<string, string>()
  for (const line of list.split('\0')) {
    // `<mode> blob <id>\t<path>`: -z writes the path as it is, with no quoting.
    const m = /^(\d+) blob ([0-9a-f]+)\t(.+)$/s.exec(line)
    if (m) (m[1] === '120000' ? links : files).set(m[3]!, m[2]!)
  }
  const out = new Map<string, Instruction>()
  for (const [path, blob] of files) if (INSTRUCTION_FILE.test(path)) out.set(path, { blob })
  const targets = new Map<string, Promise<string | null>>()
  const target = async (path: string) => {
    const blob = links.get(path)
    if (!blob) return undefined
    if (!targets.has(path)) targets.set(path, targets.size < MAX_LINKS ? read(blob) : Promise.resolve(null))
    return targets.get(path)
  }
  // The links with an instruction's name first: they are the ones the limit must not leave out.
  for (const path of [...links.keys()].sort((a, b) => Number(INSTRUCTION_FILE.test(b)) - Number(INSTRUCTION_FILE.test(a)))) {
    const to = await follow(path, target)
    const blob = to === null ? undefined : files.get(to)
    if (INSTRUCTION_FILE.test(path)) {
      const text = blob || to !== null ? to : await target(path)
      out.set(path, { blob: blob ?? links.get(path)!, ...(text ? { to: text } : {}) })
    }
    if (blob || !to) continue
    for (const [file, id] of files) {
      const behind = path + file.slice(to.length)
      if (file.startsWith(to + '/') && INSTRUCTION_FILE.test(behind)) out.set(behind, { blob: id, to: file })
    }
  }
  return out
}

type Git = Pick<ExecLike, 'tool' | 'has'>
type TextPart = { files: InstructionChange[]; more: number; fetched: string[] } | { why: InstructionWhy }

/**
 * The instruction files that differ between `from` and `to`, with their text. `folder` is the item's folder: each commit it has
 * is read there without writing; the others are fetched from `url` into a temporary folder under `tmpRoot` (both when `from` is
 * not in the folder). `fetched` says which commits were fetched (for the tests). With a commit to fetch and `net` false, nothing.
 */
export async function instructionChanges(o: { exec: Git; folder: string | null; url: string; from: string; to: string; net: boolean; tmpRoot?: string }): Promise<TextPart> {
  const git = (args: string[], timeout = READ_MS) => o.exec.tool('git', args, { timeout })
  const root = o.tmpRoot ?? tmpdir()
  await removeStale(root)
  if (!o.exec.has('git')) return { why: 'no-git' }
  // `--no-optional-locks`: not even git's own optional index refresh writes in the item's folder.
  const inFolder = (dir: string, args: string[]) => git(['--no-optional-locks', '-C', dir, ...args])
  const has = async (c: string) => !!o.folder && (await inFolder(o.folder, ['cat-file', '-e', `${c}^{commit}`])).code === 0
  const fromHere = await has(o.from)
  const toHere = fromHere && (await has(o.to))
  const fetch = fromHere ? (toHere ? [] : [o.to]) : [o.from, o.to]
  if (fetch.length && !o.net) return { why: 'no-net' }
  let tmp: string | null = null
  try {
    if (fetch.length) {
      tmp = mkdtempSync(join(root, TEMP_PREFIX))
      if ((await git(['init', '--quiet', tmp])).code !== 0) return { why: 'fetch-failed' }
      const r = await git(['-C', tmp, 'fetch', '--quiet', '--no-tags', '--depth', '1', o.url, ...fetch], FETCH_MS)
      if (r.code !== 0) return { why: 'fetch-failed' }
    }
    const where = (c: string) => (fetch.includes(c) ? tmp! : o.folder!)
    const tree = async (c: string): Promise<Map<string, Instruction> | null | 'too-big'> => {
      const r = await inFolder(where(c), ['ls-tree', '-r', '-z', c])
      if (r.code !== 0) return null
      // The runner keeps up to MAX_OUT characters: a list cut there would show files as added or removed that were not.
      if (r.out.length >= MAX_OUT) return 'too-big'
      return instructionsIn(r.out, async (blob) => {
        const link = await inFolder(where(c), ['cat-file', 'blob', blob])
        return link.code === 0 && link.out ? link.out : null
      })
    }
    const before = await tree(o.from)
    const after = await tree(o.to)
    if (before === 'too-big' || after === 'too-big') return { why: 'too-many-files' }
    if (!before || !after) return { why: 'fetch-failed' }
    // A link to a file that is in the list by its own name shows only when the link itself is new, gone or leads elsewhere.
    const listed = (p: string) => {
      const [b, a] = [before.get(p), after.get(p)]
      return !!b?.to && b.to === a?.to && INSTRUCTION_FILE.test(b.to)
    }
    const paths = [...new Set([...before.keys(), ...after.keys()])].filter((p) => before.get(p)?.blob !== after.get(p)?.blob && !listed(p)).sort()
    const side = async (c: string, blob: string | undefined): Promise<InstructionSide | null> => {
      if (!blob) return null
      const size = Number((await inFolder(where(c), ['cat-file', '-s', blob])).out.trim())
      if (!Number.isFinite(size) || size > MAX_BLOB) return { text: null, cut: false }
      const r = await inFolder(where(c), ['cat-file', 'blob', blob])
      if (r.code !== 0) return { text: null, cut: false }
      return cutText(r.out)
    }
    const files: InstructionChange[] = []
    for (const path of paths.slice(0, MAX_FILES)) {
      const b = before.get(path)
      const a = after.get(path)
      const to = (a ?? b)!.to
      files.push({ path: to ? `${path} → ${to}` : path, status: !b ? 'added' : !a ? 'removed' : 'changed', before: await side(o.from, b?.blob), after: await side(o.to, a?.blob) })
    }
    return { files, more: paths.length - files.length, fetched: fetch }
  } finally {
    // Item by item: `fs.rm` of an older Node skips a path with an accent on Windows (a user name like José).
    if (tmp) await removeTemp(tmp)
  }
}

/**
 * The commits of R25: `to` is the released commit when the update goes to it (pending) or already went (the finished job);
 * `from` is the R13 `de`: the commit in use while pending, else the newest saved one. Null when the item does not follow a
 * released commit or the update does not take it.
 */
export function releaseRange(e: Entry, m: CatalogItem | null | undefined, status: StatusInfo | null | undefined, previous: PreviousVersion | null): { from: string | null; to: string } | null {
  const released = releasedCommit(e, m)
  if (!released) return null
  const inUse = full(e.commit)
  if (inUse === released) {
    const saved = full(previous?.commit)
    return { from: saved && saved !== released ? saved : null, to: released }
  }
  if (status?.status !== 'update') return null
  return { from: inUse ?? full(previous?.commit), to: released }
}

/**
 * The released commit part of what's new, with one text read per key and pair of commits while the agent runs (R30): a read
 * that failed is not kept. `net` is read on each call (SA_NO_NET); `base` replaces `https://github.com` (the tests use a local repository).
 */
export function createReleaseReader(o: { exec: () => Git | undefined; net: () => boolean; tmpRoot?: string; base?: string }) {
  const reads = new Map<string, Promise<TextPart>>()
  return async function releaseWhatsNew(e: Entry, m: CatalogItem | null | undefined, status: StatusInfo | null | undefined, previous: PreviousVersion | null): Promise<ReleaseView | null> {
    const range = releaseRange(e, m, status, previous)
    if (!range || !m) return null
    const summary = readReleaseChanges(m.security)
    const view = { commit: range.to, from: range.from, summary, partial: !!summary && summary.from !== range.from, asks: startsToAsk(summary) }
    const exec = o.exec()
    if (!range.from) return { ...view, text: { why: 'no-commit' } }
    if (!exec) return { ...view, text: { why: 'no-git' } }
    const at = `${e.key}\n${range.from}\n${range.to}`
    let read = reads.get(at)
    if (!read) {
      const folder = e.path ? (e.source === 'skill' ? realPath(e.path) : e.path) : null
      read = instructionChanges({ exec, folder, url: `${o.base ?? 'https://github.com'}/${m.repo}`, from: range.from, to: range.to, net: o.net(), tmpRoot: o.tmpRoot }).catch((): TextPart => ({ why: 'fetch-failed' }))
      reads.set(at, read)
      // A list too large stays too large: only a read that failed is tried again.
      void read.then((r) => 'why' in r && r.why !== 'too-many-files' && reads.delete(at))
    }
    const r = await read
    return { ...view, text: 'why' in r ? { why: r.why } : { files: r.files, more: r.more } }
  }
}

export type ReleaseReader = ReturnType<typeof createReleaseReader>
