// The parts of the Git backup that run git and wait for the network (manager/git-backup-screen.md). They run in the
// thread of tools.ts. The rules are the core's (core/git-backup.md); here only the view the window shows.
import { createHash } from 'node:crypto'
import { blockedNote } from '@specialist-agent/core/filters'
import { createContextController, type ContextController } from '@specialist-agent/core/node/context-controller'
import { GitBackupError, applyPull, applyPush, gitBackupConfig, gitBackupHistory, planPull, planPush, systemGit, type GitRunner, type PullPlan, type PushPlan } from '@specialist-agent/core/node/git-backup'
import { homeTilde, inLanguage } from '@specialist-agent/core/node/security-report'
import { refusalText, type PolicySource } from '@specialist-agent/core/policy'
import { showHidden } from '@specialist-agent/core/private-catalog'
import type { GitBackupFailure, GitBackupInfo, GitPullResult, GitPullView, GitPushResult, GitPushView, GitSent, Lang } from '../shared/types.ts'
import type { ToolPlace } from './tools.ts'

interface GitRequest {
  place: ToolPlace
  lang: Lang
  /** The address typed in the window; null: the one kept. */
  url: string | null
  policies: readonly PolicySource[]
}

export type GitTask =
  | { tool: 'gitInfo'; place: ToolPlace }
  /** `sent`: the plan the person confirmed; null: only the plan. */
  | ({ tool: 'gitPush'; sent: GitSent | null } & GitRequest)
  /** `mark`: of the plan the person confirmed; null: only the plan. `different`: the person asked for the other version of what is here too (core/git-backup.md R28). */
  | ({ tool: 'gitPull'; different: boolean; mark: string | null } & GitRequest)

export interface GitResults {
  gitInfo: GitBackupInfo
  gitPush: GitPushResult
  gitPull: GitPullResult
}

export const gitController = (p: ToolPlace): ContextController => createContextController({ home: p.home, project: null, env: p.env, os: p.os, catalog: p.catalog })

export function gitFailure(e: unknown, home: string): GitBackupFailure {
  if (!(e instanceof GitBackupError)) throw e
  // Without a message of its own, the error carries its code.
  return { ok: false, error: e.code, detail: e.message === e.code ? '' : homeTilde(e.message, home) }
}

const digest = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex')

/** What the person confirms: the same plan has the same mark, whatever the time of the second reading. */
const pushMark = (p: PushPlan) =>
  digest([p.remote, p.branch, p.head, p.leftOut, p.kept, p.stripped, p.profilesPrivate, [...p.payload].map(([path, data]) => [path, createHash('sha256').update(data).digest('hex')]).sort(([a], [b]) => (a! < b! ? -1 : 1))])

const pushView = (p: PushPlan, at: string): GitPushView => ({
  remote: p.remote,
  branch: p.branch,
  privacy: p.privacy,
  added: p.added,
  removed: shown(p.removed),
  changed: shown(p.changed),
  leftOut: p.leftOut,
  kept: shown(p.kept),
  profilesPrivate: p.profilesPrivate,
  stripped: p.stripped,
  files: p.files,
  sent: { at, mark: pushMark(p) },
})

/** A name from the repository, which a stranger may have written: a hidden character in it shows as its code. */
const shown = <T extends { id: string }>(list: readonly T[]): T[] => list.map((x) => ({ ...x, id: showHidden(x.id, { exact: true }) || '?' }))

function pullView(p: PullPlan): GitPullView {
  const refused = shown(p.refused).map((r) => ({ id: r.id, ai: r.ai, ...('policy' in r ? { by: 'policy' as const, why: refusalText(r.policy) } : { by: 'curation' as const, why: { pt: blockedNote(r.blocked, 'pt'), en: blockedNote(r.blocked, 'en') } }) }))
  const items = shown(p.result.items).map((i) => ({ id: i.id, ai: i.ai, status: i.status, ...(i.error ? { error: showHidden(i.error, { exact: true }) } : {}) }))
  const risk = p.risk.map((m) => m.id)
  return { remote: p.remote, branch: p.branch, items, profiles: p.result.profiles, refused, risk, connectors: shown(p.connectors), different: p.different, changes: p.changes, mark: digest([p.remote, p.branch, p.head, items.map((i) => [i.id, i.ai, i.status]), p.result.profiles, refused, risk, p.connectors]) }
}

export function gitInfo({ place }: Extract<GitTask, { tool: 'gitInfo' }>, git: GitRunner = systemGit()): GitBackupInfo {
  const ctl = gitController(place)
  try {
    const config = gitBackupConfig(ctl)
    if (!config) return { ok: true, remote: null, commits: [] }
    let commits: ReturnType<typeof gitBackupHistory> = null
    try {
      commits = gitBackupHistory(ctl, { git, limit: 10 })
    } catch {
      // Without git the address still shows; sending says what is missing.
    }
    return { ok: true, remote: homeTilde(config.remote, place.home), commits: commits ?? [] }
  } catch (e) {
    return gitFailure(e, place.home)
  }
}

/** The plan of a send, or the send when `sent` is still the plan: with anything different the new plan comes back (R5). */
export function gitPush({ place, lang, url, policies, sent }: Extract<GitTask, { tool: 'gitPush' }>, git: GitRunner = systemGit()): GitPushResult {
  const ctl = gitController(place)
  const at = sent?.at ?? new Date().toISOString()
  try {
    return inLanguage(lang, () => {
      const plan = planPush(ctl, { catalog: place.catalog, policies, git, now: new Date(at), ...(url === null ? {} : { url }) })
      const view = pushView(plan, at)
      if (plan.same) {
        // Only the note of what is in the library here: the next send compares with it.
        applyPush(ctl, plan)
        return { ok: true, state: 'same', plan: view }
      }
      if (sent?.mark !== view.sent.mark) return { ok: true, state: 'plan', plan: view, ...(sent ? { changed: true } : {}) }
      const { commit } = applyPush(ctl, plan)
      return { ok: true, state: 'sent', commit: commit.slice(0, 7), items: plan.items, profiles: plan.profiles }
    })
  } catch (e) {
    return gitFailure(e, place.home)
  }
}

/** The plan of a pull, or the pull when `mark` is still the plan's: with anything different the new plan comes back (R7). */
export function gitPull({ place, lang, url, policies, different, mark }: Extract<GitTask, { tool: 'gitPull' }>, git: GitRunner = systemGit()): GitResults['gitPull'] {
  try {
    return inLanguage(lang, () => {
      const ctl = gitController(place)
      const plan = planPull(ctl, { catalog: place.catalog, policies, different, git, ...(url === null ? {} : { url }) })
      const view = pullView(plan)
      if (plan.changes && mark !== view.mark) return { ok: true, state: 'plan', plan: view, ...(mark === null ? {} : { changed: true }) }
      const done = applyPull(ctl, plan)
      if (!plan.changes) return { ok: true, state: 'nothing', plan: view }
      const items = done.items.map((i) => ({ id: showHidden(i.id, { exact: true }) || '?', ai: i.ai, status: i.status, ...(i.error ? { error: showHidden(i.error, { exact: true }) } : {}) }))
      const problem = done.profilesError || done.routerError
      return { ok: true, state: 'done', plan: { ...view, items, profiles: done.profiles }, ...(problem ? { problem } : {}) }
    })
  } catch (e) {
    return gitFailure(e, place.home)
  }
}
