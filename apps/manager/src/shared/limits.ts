// The limits of the connectors of a plan (core/sandboxed-connector.md): what the agent answers and the demo repeats.
import type { InstallAi } from '@specialist-agent/core/ai-recipe'
import { STEP_TX_EN, TXT } from '@specialist-agent/core/plan'
import { type LimitProblem, type Limits, limitKind } from '@specialist-agent/core/sandbox'

/** On a plan with a connector. The limits are the ones the person typed; without them the connectors run with none. */
export interface PlanLimits {
  /** The connectors that take limits. */
  ids: string[]
  /** Why none can be limited here; without it, the window offers the choice. */
  why?: { pt: string; en: string }
  limits?: Limits
  /** With any, the plan does not install. */
  problems?: LimitProblem[]
}

/** The connectors of the plan, before asking the computer. Null: the plan has none. */
export function connectorsOf(items: readonly (Parameters<typeof limitKind>[0] & { id: string })[], ai: InstallAi): PlanLimits | null {
  const kinds = items.flatMap((m) => {
    const kind = limitKind(m)
    return kind ? [{ id: m.id, kind }] : []
  })
  if (!kinds.length) return null
  const ids = ai === 'claude' ? kinds.filter((x) => x.kind === 'npx').map((x) => x.id) : []
  const key = ids.length ? null : ai !== 'claude' ? 'sandboxClaude' : kinds.every((x) => x.kind === 'remote') ? 'sandboxRemote' : 'sandboxOther'
  return { ids, ...(key ? { why: { pt: TXT[key], en: STEP_TX_EN[key]! } } : {}) }
}

/** The lists of a request by their strict shape; null when it is another thing. What each entry may be is the core's. */
export function readLimitLists(v: unknown): Limits | null {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const list = (x: unknown): x is string[] => Array.isArray(x) && x.length <= 50 && x.every((e) => typeof e === 'string' && e.length > 0 && e.length <= 1000)
  return list(o.network) && list(o.folders) && list(o.env) ? { network: o.network, folders: o.folders, env: o.env } : null
}
