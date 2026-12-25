// The context budget tools of the connector (core/context-budget.md): `context_status` shows what loads in every conversation,
// the ceiling and what to stash to fit; `restore_context` previews going back to before the profiles. Neither changes the disk.
import { contextStatus } from '@specialist-agent/core/node/context-budget'
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import type { Ai } from 'specialist-context'
import { contextRefusals } from '../policy.ts'
import { tilde } from '../ui.ts'
import { UNKNOWN_CLIENT, type ReadRules } from './context-tools.ts'

export const BUDGET_TOOLS = [
  {
    name: 'context_status',
    description:
      'Show how many tokens the installed skills, plugins, agents and MCP servers of this AI take in every conversation, the ceiling, and, above it, what to stash to fit. The numbers are estimates. It reads only and changes nothing: explain the proposal to the user, ask first, and only after a yes give them its "command" to run ("undo" takes it back). Use it when the user asks why the context fills up or how to spend fewer tokens.',
    short: 'Tokens the installed items take in every conversation, the ceiling and what to stash to fit. Changes nothing; ask the user first.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'restore_context',
    description: 'Preview going back to the state before the first task profile, for this AI: what would come back and what would be stored. It never changes the disk: tell the user to run the returned "command" in a terminal to apply it.',
    short: 'Preview going back to before the profiles. Never changes anything: returns the command for the user to run.',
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
    restore_context() {
      const who = ai()
      if (!who) return { error: UNKNOWN_CLIENT }
      const policy = rules()
      if ('error' in policy) return policy
      const active = ctl().library.read().profiles[who]?.active ?? null
      const r = ctl().restore(who, { simulate: true })
      if (!r) return { profile: null, notice: 'No profile is active in this AI: there is nothing to go back to.' }
      const stopped = contextRefusals({ enable: r.enable, leave: r.store }, policy)
      if (stopped.refused.length || stopped.required.length)
        return {
          profile: active,
          refused: stopped.refused.map((x) => ({ id: x.id, reason: x.reason, file: tilde(x.file) })),
          required: stopped.required.map((x) => ({ id: x.id, file: tilde(x.file) })),
          notice: 'The team policy does not let it go back: it would turn on a refused item or stash a required one. Tell the user which items and which file decided; do not look for another way.',
        }
      return {
        profile: active,
        enabled: r.enable.map((i) => i.id),
        stored: r.store.length,
        savings: r.savings,
        restart: r.restartNeeded ? 'MCP servers, plugins and subagents change in a new session.' : null,
        command: `specialist-agent profile --restore --ai ${who}`,
        notice: 'Nothing was changed. Ask the user to run "command" in a terminal to go back.',
      }
    },
  }
}
