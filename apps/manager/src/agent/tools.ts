// What takes long enough to freeze the window if it ran in the agent's own thread: comparing every project, and git. It
// runs in workers/tools-worker.ts; the tests call it directly. Data in, data out: both sides cross a thread.
import { homeTilde } from '@specialist-agent/core/node/security-report'
import { analyzeOverlap } from '@specialist-agent/core/node/overlap'
import type { GitRunner } from '@specialist-agent/core/node/git-backup'
import type { Catalog } from '../shared/catalog.ts'
import type { OS, OverlapView } from '../shared/types.ts'
import { gitInfo, gitPull, gitPush, type GitResults, type GitTask } from './git-tasks.ts'

export interface ToolPlace {
  home: string
  env: Record<string, string | undefined>
  os: OS
  catalog: Catalog | null
}

export type ToolTask = { tool: 'overlap'; place: ToolPlace } | GitTask

export interface ToolResults extends GitResults {
  overlap: OverlapView
}

function overlap({ home, env, os, catalog }: ToolPlace): OverlapView {
  const tilde = (p: string) => homeTilde(p, home)
  const r = analyzeOverlap({ home, env, os, catalog: () => catalog })
  return {
    projects: r.projects.length,
    overLimit: r.overLimit,
    invalidPolicies: r.invalidPolicies.map(tilde),
    ais: r.ais.map((a) => ({
      ...a,
      groups: a.groups.map((g) => ({
        ...g,
        newest: g.newest === null ? null : tilde(g.newest),
        places: g.places.map((p) => ({ ...p, path: tilde(p.path), project: p.project === null ? null : tilde(p.project) })),
      })),
    })),
  }
}

function run(task: ToolTask, git: GitRunner | undefined): ToolResults[ToolTask['tool']] {
  switch (task.tool) {
    case 'overlap':
      return overlap(task.place)
    case 'gitInfo':
      return gitInfo(task, git)
    case 'gitPush':
      return gitPush(task, git)
    case 'gitPull':
      return gitPull(task, git)
  }
}

/** `git`: the tests give one with its own settings; without it, the installed one. */
export const runTool = <T extends ToolTask>(task: T, git?: GitRunner) => run(task, git) as ToolResults[T['tool']]

/** The thread of a task ended without an answer: `code` is the exit code, when it said nothing else. */
export class ToolError extends Error {
  readonly code: string
  constructor(reason: string | undefined, code: string) {
    super(reason || `tools-worker ${code}`)
    this.name = 'ToolError'
    this.code = code
  }
}

/** Runs one of them: in a thread in the agent, directly in the tests. */
export type RunTool = <T extends ToolTask>(task: T) => Promise<ToolResults[T['tool']]>
