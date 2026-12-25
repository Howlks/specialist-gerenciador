// The library backup in the person's Drive (spec manager/drive-backup-and-export.md), in the agent: the tokens and the
// Drive calls stay here, the window only asks. What a copy carries, the secret detector and the restore are the rules
// of packages/core; the Drive requests are packages/sync's. The plan and the import run in the thread of tools.ts.
import { byNewest, copiesToPrune } from '@specialist-agent/core/backup/copies'
import { privateCheck } from '@specialist-agent/core/backup/private'
import { createContextController, type ContextController } from '@specialist-agent/core/node/context-controller'
import { BackupError, buildBackup } from '@specialist-agent/core/node/drive-backup'
import { inLanguage } from '@specialist-agent/core/node/security-report'
import type { Catalog } from '@specialist-agent/core/types'
import type { BackupEntry, BackupStore } from '@specialist-agent/sync/drive'
import type { AccountErrorCode, BackupCopy, BackupErrorCode, BackupList, BackupResult, Lang, RestoreResult } from '../../shared/types.ts'
import type { PolicyFiles } from '../../shared/policy.ts'
import type { Ctx } from '../env.ts'
import { ToolError, type RunTool, type ToolPlace } from '../tools.ts'

export interface DriveBackupDeps {
  ctx: Pick<Ctx, 'home' | 'env' | 'os'>
  /** The catalog the agent has now, with the private one of this computer joined (null before the first load). */
  catalog: () => Catalog | null
  /** The private catalog is on this computer and cannot be used: what is private is not known. */
  privateUnread: () => boolean
  /** The team policy of this computer: what it refuses does not come back (R13a). */
  policy?: () => PolicyFiles
  /** The signed-in account's copies in Drive; null when signed out. */
  store: () => BackupStore | null
  /** This computer: its fixed id and its name. */
  computer: () => { id: string; name: string }
  /** A Drive error: signs out on `signed-out` and gives the code. */
  driveError: (e: unknown) => Promise<AccountErrorCode>
  now?: () => Date
  /** Where the restore's temporary folder goes (tests). */
  tempRoot?: string
  /** Runs the plan and the import in the thread of tools.ts. */
  tool: RunTool
  place: () => ToolPlace
  /** An install or removal job is running (the job queue). */
  jobsBusy: () => boolean
  /** Runs a change while no job starts: the ones asked for wait. */
  holdJobs: <T>(fn: () => Promise<T>) => Promise<T>
}

const NAME_MAX = 60

type Failure = { ok: false; error: BackupErrorCode; message?: string }

/**
 * Backup, list, plan and restore. One backup or restore at a time (`busy`); listing can run alongside. Every failure
 * comes back as `{ ok: false, error }`, never thrown, so the window always gets an answer.
 */
export function createDriveBackup(d: DriveBackupDeps) {
  let running = false
  const now = d.now ?? (() => new Date())
  const controller = (): ContextController => createContextController({ home: d.ctx.home, project: null, env: d.ctx.env, os: d.ctx.os, catalog: d.catalog() })
  const copyOf = (e: BackupEntry, device: string): BackupCopy => ({ id: e.id, computer: e.computer, at: e.at, size: e.size, here: e.device === device })

  async function fail(e: unknown): Promise<Failure> {
    if (e instanceof BackupError) return { ok: false, error: e.code, message: e.message }
    return { ok: false, error: await d.driveError(e) }
  }

  /** Runs one backup or restore at a time; signed out, it does not start. */
  async function exclusive<T>(fn: (store: BackupStore) => Promise<T>): Promise<T | Failure> {
    const store = d.store()
    if (!store) return { ok: false, error: 'signed-out' }
    if (running) return { ok: false, error: 'busy' }
    running = true
    try {
      return await fn(store)
    } catch (e) {
      return fail(e)
    } finally {
      running = false
    }
  }

  /** Every copy in Drive, of every computer, newest first (R12). Reads only. */
  async function list(): Promise<BackupList> {
    const store = d.store()
    if (!store) return { ok: false, error: 'signed-out' }
    try {
      const device = d.computer().id
      return { ok: true, copies: [...(await store.list())].sort(byNewest).map((e) => copyOf(e, device)) }
    } catch (e) {
      return fail(e)
    }
  }

  /**
   * "Fazer cópia agora" (R2 to R11): builds the copy (refused before any request when the library cannot be read or it
   * is above 20 MB, and when what is private is not known), sends it, then deletes only this computer's copies beyond the 5 newest. A deletion that fails
   * leaves that copy for the next backup.
   */
  function backupNow(lang: Lang): Promise<BackupResult> {
    return exclusive(async (store) => {
      // Asked first: it also takes a private catalog the terminal changed meanwhile, before the catalog below is read (R9a).
      if (d.privateUnread()) return { ok: false as const, error: 'private' as const }
      const c = d.computer()
      const computer = { id: c.id, name: c.name.trim().slice(0, NAME_MAX) || (lang === 'en' ? 'Computer' : 'Computador') }
      const built = inLanguage(lang, () => buildBackup(controller(), { computer, check: privateCheck(d.catalog()), now: now() }))
      const at = built.backup.at
      const id = await store.upload(built.text, { device: computer.id, computer: computer.name, at })
      // The copy is saved from here on: a listing that fails only leaves the pruning for the next backup (R10).
      let pruned = 0
      let copies: BackupEntry[] | null = null
      try {
        copies = await store.list()
      } catch {
        copies = null
      }
      // The new copy may not show in the listing yet: it counts as the newest one anyway.
      const mine = !copies ? [] : copies.some((x) => x.id === id) ? copies : [...copies, { id, device: computer.id, computer: computer.name, at, size: built.bytes }]
      for (const old of copiesToPrune(mine, computer.id)) {
        if (old.id === id) continue
        try {
          await store.remove(old.id)
          pruned++
        } catch {
          // stays for the next backup
        }
      }
      const copy: BackupCopy = { id, computer: computer.name, at, size: built.bytes, here: true }
      return { ok: true as const, copy, items: built.items, leftOut: built.leftOut, profilesPrivate: built.profilesPrivate, stripped: built.backup.stripped, pruned }
    })
  }

  /**
   * Downloads a copy and gives its plan, or imports it when `mark` is still the one of the plan the person saw (R13 to
   * R15). The sign-in and the download stay here; the thread gets only the text of the copy.
   */
  function restore(id: string, lang: Lang, mark: string | null, different: boolean): Promise<RestoreResult> {
    return exclusive(async (store) => {
      const text = await store.download(id)
      if (text === null) return { ok: false as const, error: 'missing' as const }
      const policy = d.policy?.() ?? { files: [], sources: [] }
      if (policy.files.some((f) => !f.valid)) return { ok: false as const, error: 'policy' as const }
      // The restore writes the library and the AIs' configuration: never while an install or removal job runs (R14a).
      if (mark !== null && d.jobsBusy()) return { ok: false as const, error: 'jobs' as const }
      const run = () => d.tool({ tool: 'driveRestore', place: d.place(), lang, id, text, policies: policy.sources, different, mark, device: d.computer().id, ...(d.tempRoot ? { tempRoot: d.tempRoot } : {}) })
      try {
        // No job starts from the plan to the last item: the ones asked for meanwhile wait.
        return await (mark === null ? run() : d.holdJobs(run))
      } catch (e) {
        // The thread ended without an answer: an import may have been in the middle.
        if (e instanceof ToolError) return { ok: false as const, error: mark === null ? ('files' as const) : ('partial' as const) }
        throw e
      }
    })
  }

  return {
    list,
    backupNow,
    /** `different`: the person asked for the other version of what is here too (R14b). */
    plan: (id: string, lang: Lang, different = false) => restore(id, lang, null, different),
    restore: (id: string, mark: string, lang: Lang, different = false) => restore(id, lang, mark, different),
  }
}

export type DriveBackup = ReturnType<typeof createDriveBackup>
