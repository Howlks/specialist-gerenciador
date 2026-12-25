// What takes long enough to freeze the window if it ran in the agent's own thread: comparing every project, git, and
// the analysis of what is outside the catalog. It
// runs in workers/tools-worker.ts; the tests call it directly. Data in, data out: both sides cross a thread.
import { homeTilde } from '@specialist-agent/core/node/security-report'
import { analyzeOverlap } from '@specialist-agent/core/node/overlap'
import type { OutsideAnalysis } from '@specialist-agent/core/node/analyze-outside'
import type { GitRunner } from '@specialist-agent/core/node/git-backup'
import type { Catalog } from '../shared/catalog.ts'
import type { OS, OverlapView } from '../shared/types.ts'
import { type AnalysisNet, type AnalysisTask, analysisTask } from './analysis.ts'
import { gitInfo, gitPull, gitPush, type GitResults, type GitTask } from './git-tasks.ts'

export interface ToolPlace {
  home: string
  env: Record<string, string | undefined>
  os: OS
  catalog: Catalog | null
}

export type ToolTask = { tool: 'overlap'; place: ToolPlace } | GitTask | AnalysisTask

export interface ToolResults extends GitResults {
  overlap: OverlapView
  analyze: OutsideAnalysis | null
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

function run(task: ToolTask, git: GitRunner | undefined, net: AnalysisNet | undefined): ToolResults[ToolTask['tool']] | Promise<ToolResults['analyze']> {
  switch (task.tool) {
    case 'overlap':
      return overlap(task.place)
    case 'gitInfo':
      return gitInfo(task, git)
    case 'gitPush':
      return gitPush(task, git)
    case 'gitPull':
      return gitPull(task, git)
    case 'analyze':
      return analysisTask(task, net)
  }
}

/** `git` and `net`: the tests give a git with its own settings and answers without the internet; without them, the real ones. */
export const runTool = async <T extends ToolTask>(task: T, git?: GitRunner, net?: AnalysisNet) => (await run(task, git, net)) as ToolResults[T['tool']]

/** The thread of a task ended without an answer: `code` is the exit code, when it said nothing else. */
export class ToolError extends Error {
  readonly code: string
  constructor(reason: string | undefined, code: string) {
    super(reason || `tools-worker ${code}`)
    this.name = 'ToolError'
    this.code = code
  }
}

/** Runs one of them: in a thread in the agent, directly in the tests. `signal` stops an analysis, which then throws. */
export type RunTool = <T extends ToolTask>(task: T, signal?: AbortSignal) => Promise<ToolResults[T['tool']]>
