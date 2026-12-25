// The Git backup in the agent (manager/git-backup-screen.md): one send or pull at a time, never beside a job, with the
// policy and the private catalog of this computer. Git itself runs in the thread of tools.ts.
import { applyPull } from '@specialist-agent/core/node/git-backup'
import { homeTilde, inLanguage } from '@specialist-agent/core/node/security-report'
import { showHidden } from '@specialist-agent/core/private-catalog'
import type { GitBackupFailure, GitBackupInfo, GitPullResult, GitPushResult, GitSent, Lang } from '../shared/types.ts'
import type { PolicyFiles } from '../shared/policy.ts'
import { gitController, gitFailure } from './git-tasks.ts'
import type { RunTool, ToolPlace } from './tools.ts'

export interface GitBackupDeps {
  /** This computer, with the catalog the agent has now (the private one joined). */
  place: () => ToolPlace
  /** The private catalog is on this computer and cannot be used: what is private is not known. */
  privateUnread: () => boolean
  policy: () => PolicyFiles
  tool: RunTool
  /** An install or removal job is running. */
  jobsBusy: () => boolean
}

const failure = (error: GitBackupFailure['error'], detail = ''): GitBackupFailure => ({ ok: false, error, detail })

export function createGitBackup(d: GitBackupDeps) {
  let running = false

  /** One at a time, with the checks both ways share; an invalid policy stops both (core/git-backup.md R22). */
  async function exclusive<T>(fn: (policies: PolicyFiles['sources']) => Promise<T>): Promise<T | GitBackupFailure> {
    if (running) return failure('busy')
    if (d.jobsBusy()) return failure('jobs')
    const policy = d.policy()
    const invalid = policy.files.find((f) => !f.valid)
    if (invalid) return failure('policy', homeTilde(invalid.file, d.place().home))
    running = true
    try {
      return await fn(policy.sources)
    } finally {
      running = false
    }
  }

  return {
    info: (): Promise<GitBackupInfo> => d.tool({ tool: 'gitInfo', place: d.place() }),

    push: (url: string | null, sent: GitSent | null, lang: Lang): Promise<GitPushResult> =>
      exclusive(async (policies) => {
        // Asked first: it also takes a private catalog the terminal changed meanwhile, before the catalog is read.
        if (d.privateUnread()) return failure('private')
        return d.tool({ tool: 'gitPush', place: d.place(), lang, url, policies, sent })
      }),

    /** The plan, or the pull when `mark` is still the plan's. */
    pull: (url: string | null, mark: string | null, different: boolean, lang: Lang): Promise<GitPullResult> =>
      exclusive(async (policies): Promise<GitPullResult> => {
        d.privateUnread()
        const place = d.place()
        const r = await d.tool({ tool: 'gitPull', place, lang, url, policies, different })
        if (!r.ok) return r
        const { plan, view } = r
        if (plan.changes && mark !== view.mark) return { ok: true, state: 'plan', plan: view, ...(mark === null ? {} : { changed: true }) }
        // A job may have started while git worked. From here on nothing pauses, so none starts in the middle.
        if (plan.changes && d.jobsBusy()) return failure('jobs')
        try {
          const done = inLanguage(lang, () => applyPull(gitController(place), plan))
          if (!plan.changes) return { ok: true, state: 'nothing', plan: view }
          const items = done.items.map((i) => ({ id: showHidden(i.id, { exact: true }) || '?', ai: i.ai, status: i.status, ...(i.error ? { error: showHidden(i.error, { exact: true }) } : {}) }))
          const problem = done.profilesError || done.routerError
          return { ok: true, state: 'done', plan: { ...view, items, profiles: done.profiles }, ...(problem ? { problem } : {}) }
        } catch (e) {
          return gitFailure(e, place.home)
        }
      }),
  }
}
