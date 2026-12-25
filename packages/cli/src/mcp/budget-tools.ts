// The context budget tool of the connector (core/context-budget.md): `context_status` shows what loads in every conversation,
// the ceiling and what to stash to fit. It never changes the disk; going back to before the profiles is `restore_profile`.
import { contextStatus } from '@specialist-agent/core/node/context-budget'
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import type { Ai } from 'specialist-context'
import { UNKNOWN_CLIENT, type ReadRules } from './context-tools.ts'

export const BUDGET_TOOLS = [
  {
    name: 'context_status',
    description:
      'Show how many tokens the installed skills, plugins, agents and MCP servers of this AI take in every conversation, the ceiling, and, above it, what to stash to fit. The numbers are estimates. It reads only and changes nothing: explain the proposal to the user, ask first, and only after a yes give them its "command" to run ("undo" takes it back). Use it when the user asks why the context fills up or how to spend fewer tokens.',
    short: 'Tokens the installed items take in every conversation, the ceiling and what to stash to fit. Changes nothing; ask the user first.',
    inputSchema: { type: 'object', properties: {} },
  },
]

export function budgetTools(ctl: () => ContextController, ai: () => Ai | null, rules: ReadRules) {
  return {
    context_status() {
      const who = ai()
      if (!who) return { error: UNKNOWN_CLIENT }
      const policy = rules()
      if ('error' in policy) return policy
      const r = contextStatus(ctl(), who, { policy: policy.sources, policyItems: policy.byId })
      const over = !!r.budget && r.total > r.budget.tokens
      return {
        ...r,
        notice: !over
          ? 'Nothing was changed, and nothing needs to be: the total is within the ceiling (or this AI has none).'
          : r.proposal
            ? `Nothing was changed. Explain the proposal in plain words and ask first. After a yes, the user runs "command" in a terminal; connectors and plugins change in a new session.${r.usageDays ? '' : ' There is no usage data, so the order is by weight only: ask which of these the user needs.'}${r.proposal.fits ? '' : ' Even so the total stays above the ceiling: the rest is pinned, has hooks or cannot be stashed.'}`
            : 'Nothing was changed. The total is above the ceiling, but nothing that is on can be stashed: it is pinned, has hooks or belongs to the project or the AI.',
      }
    },
  }
}
