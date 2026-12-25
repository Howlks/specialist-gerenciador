// The `recommend` tool (`core/advisor.md`): the core's advisor for the AI that called. It reads only.
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { recommend } from '@specialist-agent/core/node/recommend'
import type { Catalog, OS } from '@specialist-agent/core/types'
import type { Ai } from 'specialist-context'
import { UNKNOWN_CLIENT, type ReadRules } from './context-tools.ts'

export const RECOMMEND_TOOL = {
  name: 'recommend',
  description:
    "For a task the user describes, suggest what to turn on from their library, what to stash and what to install from the catalog, each with the reason and its weight in tokens. Use it when a task starts, or when the user asks what they need for it. Without a task, the dependencies in the package.json of the open project pick the profile. It reads only and changes nothing: tell the user the suggestion in plain words, ask first, and only after a yes give them the command to run (turnOn, stash) or go on with get_item and open_in_app (install).",
  short: 'For a task: what to turn on, stash or install, with reason and weight. Changes nothing; ask the user first.',
  inputSchema: { type: 'object', properties: { task: { type: 'string', description: 'The task in the user\'s words, e.g. "edit a video with captions". Leave it out to go by the open project.' } } },
}

export function recommendTool(ctl: () => ContextController, ai: () => Ai | null, { catalog, os, lang }: { catalog: Catalog; os: OS; lang?: 'pt' | 'en' }, rules: ReadRules) {
  return {
    recommend({ task }: Record<string, unknown>) {
      const text = String(task || '').trim()
      const who = ai()
      if (!who) return { error: UNKNOWN_CLIENT }
      const policy = rules()
      if ('error' in policy) return policy
      const r = recommend(ctl(), text, { ai: who, os, catalog, lang, project: ctl().environment.project, policy: policy.sources, policyItems: policy.byId })
      if (!text && r.project?.tie.length) return { ...r, notice: 'The project fits more than one profile (see "tie"). Ask the user what they will do now and call recommend again with that task.' }
      if (!text && !r.profile) return { ...r, notice: 'The open project gives no signal. Ask the user what they want to do and call recommend again with that task.' }
      const nothing = !r.turnOn && !r.stash && !r.install.length
      return {
        ...r,
        notice: nothing
          ? 'Nothing to change for this task: go on with what is loaded. If it needs a tool that is missing, use search_catalog.'
          : 'Nothing was changed. Explain the suggestion to the user in plain words and ask before anything. After a yes: the user runs "command" in a terminal ("undo" takes it back; connectors and plugins change in a new session); for install, explain each item with the guide of get_item, then ' + (who === 'claude' ? 'use open_in_app.' : `the user runs in a terminal: npx specialist-agent install <ids> --ai ${who}`),
      }
    },
  }
}
