// The team policy in the agent (core/team-policy.md R14, R15): the machine's file, read again on every use. The agent does
// not know the folder of a project, so a project's policy does not count here.
import { loadPolicy } from '@specialist-agent/core/node/policy'
import type { CatalogItem } from '../shared/catalog.ts'
import { type PolicyFiles, policyStops } from '../shared/policy.ts'
import type { Ctx } from './env.ts'

/** A change the policy does not let happen: the server answers 403 `policy` with the reasons, and nothing is queued. */
export class PolicyRefused extends Error {
  readonly reasons: { pt: string; en: string }[]
  constructor(reasons: { pt: string; en: string }[]) {
    super('policy')
    this.name = 'PolicyRefused'
    this.reasons = reasons
  }
}

type PolicyCtx = Pick<Ctx, 'home' | 'policyFolder'> & { data?: string }

/** The policy of this computer, valid or not; in the terminal, also the open project's. */
export const readPolicy = (ctx: PolicyCtx): PolicyFiles => loadPolicy({ home: ctx.home, ...(ctx.data ? { root: ctx.data } : {}), ...(ctx.policyFolder ? { project: ctx.policyFolder } : {}) })

export type PolicyChange = Parameters<typeof policyStops>[0]

export function createPolicy({ ctx, byId }: { ctx: PolicyCtx; byId: () => Record<string, CatalogItem | undefined> }) {
  const stops = (change: PolicyChange) => policyStops(change, byId(), readPolicy(ctx))
  return {
    read: () => readPolicy(ctx),
    stops,
    /** Throws `PolicyRefused` when the policy does not let the change happen. */
    check(change: PolicyChange): void {
      const reasons = stops(change)
      if (reasons.length) throw new PolicyRefused(reasons)
    },
  }
}

export type AgentPolicy = ReturnType<typeof createPolicy>
