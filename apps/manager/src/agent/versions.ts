// Roll back, skip a version and the what's new of each update.
//
// - Before each update, the agent stores the version in use of each item (git commit, npm version, pip
//   versions, plugin or program version) and an SA- code of the plan. "Voltar versão" uses this record.
// - "Ignorar a versão X" hides the update warning until a version different from X comes out.
// - The what's new comes from the version notes on GitHub or, for those who update by commit, from the compare link.
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { encodeSetup } from '@specialist-agent/core/codes'
import { replacedOnDisk } from '@specialist-agent/core/node/folder-mark'
import { isPrivate } from '@specialist-agent/core/private-catalog'
import type { CatalogItem } from '../shared/catalog.ts'
import type { Changelog, Entry, Lang, PreviousVersion, StatusInfo } from '../shared/types.ts'
import { fetchAgain, type Get } from '@specialist-agent/core/ask-again'
import type { FetchLike } from './catalog.ts'
import type { Ctx } from './env.ts'
import type { ExecLike } from './exec.ts'
import { repoFromUrl } from '@specialist-agent/core/catalog-links'
import { fileStamp, readJson, realPath, writeJson } from './files.ts'
import type { RunStep } from './jobs.ts'

/** How many previous versions are kept per item. */
export const MAX_PREVIOUS = 5
const MAX_NOTES = 6000
const COMMIT = /^[0-9a-f]{7,40}$/i
const VERSION = /^[\w.+-]{1,64}$/
const REPO = /^[\w.-]+\/[\w.-]+$/
const isRecord = <T>(v: unknown): v is Record<string, T> => !!v && typeof v === 'object' && !Array.isArray(v)

export interface VersionsFile {
  version: 1
  /** Per key of the installed thing: from newest to oldest. */
  previous: Record<string, PreviousVersion[]>
  /** Per key: the version the user chose to skip. */
  ignored: Record<string, string>
}

export const versionsFile = (ctx: Pick<Ctx, 'data'>) => join(ctx.data, 'previous-versions.json')

const repoOf = (e: Entry, m: CatalogItem | null | undefined) => {
  const r = m?.repo && REPO.test(m.repo) ? m.repo : repoFromUrl(e.remote)
  return r && REPO.test(r) ? r : null
}

/** The pip packages of an item ("kokoro>=0.9.4 soundfile" becomes ["kokoro", "soundfile"]). */
export function pipPackages(pkgs: string | undefined): string[] {
  return String(pkgs || '')
    .split(/\s+/)
    .map((p) => p.replace(/^["']|["']$/g, '').split(/[<>=!~[;]/)[0]!.trim().toLowerCase())
    .filter((p) => /^[a-z0-9][a-z0-9._-]*$/.test(p))
}

/** "uv pip freeze" versions of only the item's packages. */
export function freezeVersions(output: string, packages: string[]): Record<string, string> {
  const wanted = new Set(packages.map((p) => p.replace(/_/g, '-')))
  const out: Record<string, string> = {}
  for (const line of output.split(/\r?\n/)) {
    const m = /^([A-Za-z0-9._-]+)==([\w.+!-]+)$/.exec(line.trim())
    if (m && wanted.has(m[1]!.toLowerCase().replace(/_/g, '-'))) out[m[1]!.toLowerCase()] = m[2]!
  }
  return out
}

/** The version in use of an installed thing, before updating. Returns null when there is nothing to store. */
export function capture(e: Entry, m: CatalogItem | null | undefined, extra: { pip?: Record<string, string>; code: string; now?: Date }): PreviousVersion | null {
  const commit = e.commit && COMMIT.test(e.commit) ? e.commit : null
  const version = e.version && e.version !== 'latest' && VERSION.test(e.version) ? e.version : null
  const pip = extra.pip && Object.keys(extra.pip).length ? extra.pip : undefined
  if (!commit && !version && !pip) return null
  return {
    key: e.key,
    itemId: e.itemId,
    name: e.name,
    source: e.source,
    version,
    commit,
    npm: e.npm || null,
    pip,
    repo: repoOf(e, m),
    at: (extra.now || new Date()).toISOString(),
    code: extra.code,
  }
}

/**
 * The pip mark of a folder: the last change time of each site-packages of its .venv (installing, changing or removing
 * a package touches that folder's list). Without .venv, null.
 */
export function pipMark(folder: string | null | undefined): string | null {
  if (!folder) return null
  const marks = new Set<string>()
  // Windows: .venv/Lib/site-packages; Linux and macOS: .venv/lib/pythonX.Y/site-packages.
  for (const lib of ['Lib', 'lib']) {
    const dir = join(folder, '.venv', lib)
    let names: string[]
    try {
      names = readdirSync(dir)
    } catch {
      continue
    }
    for (const n of names) {
      const sp = n.toLowerCase() === 'site-packages' ? join(dir, n) : /^python/i.test(n) ? join(dir, n, 'site-packages') : null
      if (!sp) continue
      try {
        marks.add(`${n}:${statSync(sp).mtimeMs}`)
      } catch {
        // no site-packages in this one: moves on
      }
    }
  }
  return marks.size ? [...marks].sort().join('|') : null
}

const pipText = (pip: Record<string, string> | undefined) => JSON.stringify(Object.entries(pip || {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))

/** Two stored versions are the same when version, commit and pip versions match. */
export const sameVersion = (a: Pick<PreviousVersion, 'version' | 'commit' | 'pip'>, b: Pick<PreviousVersion, 'version' | 'commit' | 'pip'>) =>
  a.version === b.version && a.commit === b.commit && pipText(a.pip) === pipText(b.pip)

/** SA- code of the update plan (the public catalog items, in order: a code is made to be shared, core/private-catalog.md R16). */
export const planCode = (entries: Entry[], byId: Record<string, CatalogItem> = {}) => {
  const ids = [...new Set(entries.map((e) => e.itemId).filter((x): x is string => !!x && !isPrivate(byId[x])))]
  return ids.length ? encodeSetup(ids) : ''
}

export type RollbackMethod = 'git' | 'npm' | 'pip' | 'page' | null

/** How this thing goes back to the stored version (null = it does not go back on its own nor through a page). */
export function rollbackHow(v: PreviousVersion | null | undefined, e: Entry | null | undefined): RollbackMethod {
  if (!v || !e || v.key !== e.key) return null
  if ((e.source === 'skill' || e.source === 'folder') && v.commit && e.path) return 'git'
  if (e.source === 'folder' && v.pip) return 'pip'
  if (e.source === 'program' && v.npm && v.version) return 'npm'
  if ((e.source === 'program' || e.source === 'plugin') && v.version && v.repo) return 'page'
  return null
}

/** Page of the versions published on GitHub, already filtered by the stored version. */
export const versionPage = (repo: string, version: string) => `https://github.com/${repo}/releases?q=${encodeURIComponent(version)}&expanded=true`

/** Steps of "Voltar versão". Nothing is deleted: git goes back with --keep (refuses if there is a local change). */
export function rollbackSteps(v: PreviousVersion, e: Entry, T: { rollback: (x: string) => string; rollbackPage: (x: string, v: string) => string; replaced: (x: string) => string }): RunStep[] {
  const how = rollbackHow(v, e)
  const header: RunStep = { k: 'header', key: e.key, label: e.name }
  const target = v.version || v.commit?.slice(0, 7) || ''
  // Another folder in its place never goes back to a version of this one (scan-installed.md R8).
  if ((how === 'git' || how === 'pip') && replacedOnDisk(e)) return [header, { k: 'fn', label: T.rollback(e.name), run: async (log) => (log('! ' + T.replaced(e.name)), { ok: false }) }]
  if (how === 'git') {
    const folder = e.source === 'skill' ? realPath(e.path || '') : e.path || ''
    const steps: RunStep[] = [header, { k: 'exec', file: 'git', args: ['-C', folder, 'reset', '--keep', v.commit!], label: T.rollback(e.name) }]
    if (v.pip) steps.push(pipStep(v.pip, folder, T.rollback(e.name)))
    return steps
  }
  if (how === 'pip') return [header, pipStep(v.pip!, e.path || '', T.rollback(e.name))]
  if (how === 'npm') return [header, { k: 'exec', file: 'npm', args: ['install', '-g', `${v.npm}@${v.version}`], label: T.rollback(e.name) }]
  if (how === 'page') return [header, { k: 'open', url: versionPage(v.repo!, target), label: T.rollbackPage(e.name, target) }]
  return []
}

function pipStep(pip: Record<string, string>, cwd: string, label: string): RunStep {
  const list = Object.entries(pip)
    .filter(([p, version]) => /^[a-z0-9][a-z0-9._-]*$/.test(p) && /^[\w.+!-]+$/.test(version))
    .map(([p, version]) => `"${p}==${version}"`)
    .join(' ')
  return { k: 'shell', cmd: `uv pip install --torch-backend=auto ${list}`, cwd, label }
}

/** Status with the skipped version: the warning disappears until a version different from the skipped one comes out. */
export function withSkipped(statuses: Record<string, StatusInfo>, skippedVersions: Record<string, string>): Record<string, StatusInfo> {
  const out: Record<string, StatusInfo> = {}
  for (const [k, s] of Object.entries(statuses)) {
    const skipped = skippedVersions[k]
    out[k] = skipped && s.status === 'update' && s.latest === skipped ? { ...s, status: 'current', ignored: skipped } : s
  }
  return out
}

export function createVersions(o: { ctx: Pick<Ctx, 'data'>; exec?: Pick<ExecLike, 'tool'>; fetch?: FetchLike; now?: () => Date }) {
  const file = versionsFile(o.ctx)
  const read = (): VersionsFile => {
    // Another format (an older version's, a hand edit) starts empty.
    const d = readJson<Partial<VersionsFile> | null>(file, null)
    const ok = d?.version === 1
    return { version: 1, previous: ok && isRecord(d.previous) ? d.previous : {}, ignored: ok && isRecord(d.ignored) ? d.ignored : {} }
  }
  let stamp = fileStamp(file)
  let data = read()
  /**
   * Takes what another process of this user (the terminal, or the agent) wrote since the last read or write here. What a
   * failed write left only in memory, and a file that cannot be read, change nothing.
   */
  const refresh = () => {
    const now = fileStamp(file)
    if (unsaved || !now || now === stamp || readJson<Partial<VersionsFile> | null>(file, null)?.version !== 1) return
    data = read()
    stamp = now
  }
  // The last write failed: what is in memory is not yet on disk and disappears if the agent restarts.
  let unsaved: { file: string; error: string } | null = null
  /** Writes everything that is in memory. A write that succeeds also takes what a previous one did not write. */
  const write = (): boolean => {
    try {
      writeJson(file, data)
      stamp = fileStamp(file)
      unsaved = null
    } catch (e) {
      unsaved = { file, error: (e as NodeJS.ErrnoException).code || (e as Error).message || String(e) }
    }
    return !unsaved
  }

  /** pip versions in the item folder (the .venv environment that the installer creates). */
  async function pipOf(e: Entry, m: CatalogItem | null | undefined): Promise<Record<string, string> | undefined> {
    if (e.source !== 'folder' || !e.path || !o.exec || !m || (m.i.t !== 'pip' && m.i.t !== 'repo')) return undefined
    const packages = pipPackages(m.i.pkgs)
    if (!packages.length) return undefined
    const r = await o.exec.tool('uv', ['pip', 'freeze'], { cwd: e.path, timeout: 30000 }).catch(() => null)
    const v = r && r.code === 0 ? freezeVersions(r.out, packages) : {}
    return Object.keys(v).length ? v : undefined
  }

  /** The newest of each item (the stored object itself: it serves to see whether the top changed). */
  function all(): Record<string, PreviousVersion> {
    const out: Record<string, PreviousVersion> = {}
    for (const [k, l] of Object.entries(data.previous)) if (l[0]) out[k] = l[0]
    return out
  }

  // Things whose version in use is being stored, before the update job enters the queue.
  const preparing = new Set<string>()
  // Per key: the stored version whose pip was already read different from the current one, with the .venv mark at that time. While
  // both do not change, pip is not read again (a folder with only pip would go through it on every read).
  const pipDiffers = new Map<string, { top: PreviousVersion; mark: string }>()

  /**
   * Removes from the top the stored version equal to the one in use: the update changed nothing (failed, was cancelled, the
   * agent closed before it) or the rollback already happened (including one done by the user). Going back to it would change nothing.
   *
   * `entries` may be from a read that started earlier: `desde` are the tops from before it (without it, the current ones) and
   * `vivo` says whether the thing is, or was during the read, in a job. Both rules apply again after each
   * wait, because an update may store a version or finish midway.
   */
  async function check(entries: Entry[], byId: Record<string, CatalogItem>, o: { since?: Record<string, PreviousVersion>; alive?: (key: string) => boolean } = {}): Promise<boolean> {
    const since = o.since || all()
    let changed = false
    for (const e of entries) {
      const top = data.previous[e.key]?.[0]
      // Stays: the one that changed since before the read (the read may be from before it), the one that was just stored for
      // an update that will still enter the queue and the one of a thing in a job.
      const stays = () => data.previous[e.key]?.[0] !== top || since[e.key] !== top || preparing.has(e.key) || !!o.alive?.(e.key)
      if (!top || stays()) continue
      const m = e.itemId ? byId[e.itemId] : null
      // A different version or commit is already enough: does not even read pip.
      const noPip = capture(e, m, { code: '' })
      if ((noPip?.version ?? null) !== top.version || (noPip?.commit ?? null) !== top.commit) continue
      let pip: Record<string, string> | undefined
      if (top.pip) {
        const mark = pipMark(e.path)
        const seen = pipDiffers.get(e.key)
        if (mark && seen && seen.top === top && seen.mark === mark) continue
        pip = await pipOf(e, m)
        if (mark && pip && !sameVersion({ ...top, pip }, top)) pipDiffers.set(e.key, { top, mark })
      }
      const current = capture(e, m, { pip, code: '' })
      // Without the current pip (uv missing or failed), it cannot say it is the same: stays.
      if (!current || !sameVersion(current, top) || stays()) continue
      data.previous[e.key]!.shift()
      if (!data.previous[e.key]!.length) delete data.previous[e.key]
      changed = true
    }
    if (changed) write()
    return changed
  }

  return {
    /** Before updating: stores the version in use of each thing and returns the plan's SA- code. */
    async beforeUpdate(entries: Entry[], byId: Record<string, CatalogItem>): Promise<string> {
      const code = planCode(entries, byId)
      refresh()
      for (const e of entries) preparing.add(e.key)
      try {
        for (const e of entries) {
          const m = e.itemId ? byId[e.itemId] : null
          const v = capture(e, m, { pip: await pipOf(e, m), code, now: o.now?.() })
          if (!v) continue
          const list = (data.previous[e.key] || []).filter((x) => !sameVersion(x, v))
          data.previous[e.key] = [v, ...list].slice(0, MAX_PREVIOUS)
        }
        write()
      } finally {
        // Right after, the job enters the queue and its things are left out of the check for being in a live job.
        for (const e of entries) preparing.delete(e.key)
      }
      return code
    },
    /** On each read of what is installed (except the things of a job live during it): the stored one equal to the one in use leaves the list. */
    check,
    previous: (key: string): PreviousVersion | null => data.previous[key]?.[0] || null,
    /** The newest of each item, for the window. */
    all,
    /** After rolling back: the used version leaves the top of the list. */
    markUsed(key: string) {
      refresh()
      const l = data.previous[key]
      if (!l?.length) return
      l.shift()
      if (!l.length) delete data.previous[key]
      write()
    },
    ignored: () => ({ ...data.ignored }),
    /** Without being able to save, the choice does not count and the error goes up: the window does not show a mark that disappears on restart. */
    ignore(key: string, version: string | null) {
      refresh()
      const before = data.ignored[key]
      if (version) data.ignored[key] = version
      else delete data.ignored[key]
      if (write()) return
      if (before === undefined) delete data.ignored[key]
      else data.ignored[key] = before
      throw new Error(`could not write ${file} (${unsaved!.error})`)
    },
    /** The file and the error of the last write, if it failed (the stored versions are only valid until the agent restarts); otherwise null. */
    unsaved: () => unsaved,
    refresh,
    reload() {
      data = read()
    },
  }
}

export type Versions = ReturnType<typeof createVersions>

/** Version note text without dangerous markup: only text, short. */
const cleanNotes = (s: string) => s.replace(/\r\n/g, '\n').replace(/<[^>]*>/g, '').trim().slice(0, MAX_NOTES)

/**
 * What's new of an update. By commit: the GitHub compare link. By version: the Release notes
 * (tag v<version>, then <version>; without a known version, the latest). Without internet or without notes: only the links.
 */
export async function whatsNew(e: Entry, m: CatalogItem | null | undefined, status: StatusInfo | null | undefined, previous: PreviousVersion | null, f: FetchLike | undefined, lang: Lang): Promise<Changelog | null> {
  const repo = repoOf(e, m)
  if (!repo) return null
  const to = status?.latest || null
  // With a pending update (the drawer, the job in the queue), the "from" is the version in use: the stored one is from before the last
  // update and would bring what is already installed. After updating (the job finished in the Queue), the "from" is the one stored
  // before it: the version in use is already the new one and the comparison would come out empty.
  const alreadyLatest = !!to && ((!!e.commit && e.commit.toLowerCase().startsWith(to.toLowerCase())) || (!!e.version && e.version.replace(/^v/, '') === to.replace(/^v/, '')))
  const pending = status?.status === 'update' && !alreadyLatest
  const order = <T>(inUse: T, saved: T) => (pending ? [inUse, saved] : [saved, inUse])
  const from = order(e.commit, previous?.commit).find((c) => !!c && COMMIT.test(c)) || null
  const fromVersion = order(e.version, previous?.version).find((v) => !!v) || null
  const byCommit = !!from && COMMIT.test(from) && (!to || COMMIT.test(to))
  if (byCommit) {
    return { repo, from: from!.slice(0, 7), to: to, title: null, notes: null, url: null, compare: `https://github.com/${repo}/compare/${from}...${to || 'HEAD'}`, lang }
  }
  const version = to && VERSION.test(to) ? to : null
  const base = `https://api.github.com/repos/${repo}/releases`
  const attempts = version ? [`${base}/tags/v${encodeURIComponent(version.replace(/^v/, ''))}`, `${base}/tags/${encodeURIComponent(version)}`] : [`${base}/latest`]
  if (f) {
    for (const url of attempts) {
      try {
        const r = await fetchAgain(f as Get, { totalMs: 8000 })(url, { signal: AbortSignal.timeout(8000) })
        if (!r.ok) continue
        const j = (await r.json()) as { name?: string; tag_name?: string; body?: string; html_url?: string }
        const link = typeof j.html_url === 'string' && j.html_url.startsWith(`https://github.com/${repo}/`) ? j.html_url : `https://github.com/${repo}/releases`
        return { repo, from: fromVersion, to: version || j.tag_name || null, title: String(j.name || j.tag_name || '').slice(0, 200) || null, notes: j.body ? cleanNotes(String(j.body)) : null, url: link, compare: null, lang }
      } catch {
        // no internet: tries the next one and, at the end, returns only the link
      }
    }
  }
  return { repo, from: fromVersion, to: version, title: null, notes: null, url: `https://github.com/${repo}/releases`, compare: null, lang }
}

/**
 * The warning step that opens the update job when the version in use was not saved to disk: a line in the
 * log with the file and the error. The update goes on; the stored version is valid until the agent restarts. Saved: nothing.
 */
export function unsavedWarning(failure: { file: string; error: string } | null, T: { keepVersionWarning: string; keepVersionFailed: (file: string, error: string) => string }): RunStep[] {
  if (!failure) return []
  return [{ k: 'fn', label: T.keepVersionWarning, lenient: true, run: (log) => (log('! ' + T.keepVersionFailed(failure.file, failure.error) + '\n'), { ok: true }) }]
}