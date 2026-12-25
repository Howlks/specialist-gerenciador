// The Git backup in the agent (manager/git-backup-screen.md): one send or pull at a time, never beside a job, with the
// policy and the private catalog of this computer. Git and the import run in the thread of tools.ts.
import { homeTilde } from '@specialist-agent/core/node/security-report'
import type { GitBackupFailure, GitBackupInfo, GitPullResult, GitPushResult, GitSent, Lang } from '../shared/types.ts'
import type { PolicyFiles } from '../shared/policy.ts'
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
  /** Runs a change while no job starts: the ones asked for wait. */
  holdJobs: <T>(fn: () => Promise<T>) => Promise<T>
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
        const bring = () => d.tool({ tool: 'gitPull', place: d.place(), lang, url, policies, different, mark })
        // The library is written in the other thread: no job starts from the plan to the last item.
        return mark === null ? bring() : d.holdJobs(bring)
      }),
  }
}
