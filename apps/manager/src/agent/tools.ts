// What takes long enough to freeze the window if it ran in the agent's own thread: comparing every project. It runs in
// workers/tools-worker.ts; the tests call it directly. Data in, data out: both sides cross a thread.
import { homeTilde } from '@specialist-agent/core/node/security-report'
import { analyzeOverlap } from '@specialist-agent/core/node/overlap'
import type { Catalog } from '../shared/catalog.ts'
import type { OS, OverlapView } from '../shared/types.ts'

export interface ToolPlace {
  home: string
  env: Record<string, string | undefined>
  os: OS
  catalog: Catalog | null
}

export type ToolTask = { tool: 'overlap'; place: ToolPlace }

export interface ToolResults {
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

export function runTool<T extends ToolTask>(task: T): ToolResults[T['tool']] {
  return overlap(task.place)
}

/** Runs one of them: in a thread in the agent, directly in the tests. */
export type RunTool = <T extends ToolTask>(task: T) => Promise<ToolResults[T['tool']]>
