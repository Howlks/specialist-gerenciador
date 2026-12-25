// MCP tools of the context controller: the AI finds and loads only what the job needs, on demand,
// and sees what a profile would enable. Local ranking: no network and no model. No tool changes the disk.
// The controller is the specialist-context library; the tools have its names, parameters and reply keys, so the
// library's own texts (errors, notes, `howToEnable`) name them right.
import type { ContextController, ProfileChangeResult } from '@specialist-agent/core/node/context-controller'
import { DEFAULT_PROFILE_IDS, type Ai } from 'specialist-context'
import { cacheCost } from '../cache-cost.ts'
import { MCP_CLIENTS } from '../context-controller.ts'
import { say as tx } from '../lang.ts'
import { contextRefusals, type ContextPolicy } from '../policy.ts'
import { tilde } from '../ui.ts'

export const CONTEXT_TOOLS = [
  {
    name: 'find_skills',
    description:
      "Find the user's stored skills, subagents, commands and MCP servers that fit a task. They live in the Specialist Agent library, out of the context, to save tokens. Local ranking, no network. Call it before work in a new area (video, web, data, games...); then call load_skill with an id.",
    short: 'Find stored skills, agents and MCP servers for a task (local, no network).',
    inputSchema: { type: 'object', properties: { task: { type: 'string', description: 'The task in a few words, e.g. "edit a video with captions"' }, limit: { type: 'number', minimum: 1, maximum: 10 } }, required: ['task'] },
  },
  {
    name: 'load_skill',
    description: 'Return the instructions of one item found by find_skills (progressive disclosure): follow them for this task. For a skill, also lists its other files to read when needed.',
    short: 'Load the instructions of an item from find_skills.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
  },
  {
    name: 'activate_profile',
    description:
      `Preview a task profile (${DEFAULT_PROFILE_IDS.join(', ')} or one of the user's) for this AI: what would come back from the library and what would be stored. It never changes the disk: tell the user to run the returned "command" in a terminal to apply it.`,
    short: 'Preview a task profile (video, web, data, games...). Never changes anything: returns the command for the user to run.',
    inputSchema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
  },
  {
    name: 'restore_profile',
    description:
      'Preview going back to how this AI was before the first task profile: what would turn on again and what would be stored. It never changes the disk: tell the user to run the returned "command" in a terminal to go back.',
    short: 'Preview going back to before the task profiles. Never changes anything: returns the command for the user to run.',
    inputSchema: { type: 'object', properties: {} },
  },
]

type Args = Record<string, unknown>

/** The MCP client did not identify itself as one of the supported ones: nothing is read or changed in any AI. */
export const UNKNOWN_CLIENT = `Unknown MCP client. Clients served: ${MCP_CLIENTS}.`

/** The policies the tools obey, or the error they answer with when a policy file is not valid. */
export type ReadRules = () => ContextPolicy | { error: string; problems: string[] }

export function contextTools(ctl: () => ContextController, ai: () => Ai | null, rules: ReadRules) {
  /** The simulated change with the command, or why the policy stops it. It sends nothing to the window: the user runs the command. */
  const preview = (r: ProfileChangeResult, command: string, what: 'apply the profile' | 'go back', policy: ContextPolicy) => {
    // The terminal would refuse the command, so it is not offered (core/team-policy.md R15).
    const stopped = contextRefusals({ enable: r.enable, leave: r.store }, policy)
    if (stopped.refused.length || stopped.required.length)
      return {
        refused: stopped.refused.map((x) => ({ id: x.id, reason: x.reason, file: tilde(x.file) })),
        required: stopped.required.map((x) => ({ id: x.id, file: tilde(x.file) })),
        notice: `The team policy does not let the user ${what}: it would turn on a refused item or stash a required one. Tell the user which items and which file decided; do not look for another way.`,
      }
    const cost = cacheCost(ctl(), r)
    return {
      enabled: r.enable.map((i) => i.id),
      stored: r.store.length,
      savings: r.savings,
      filtered: (r.toolFilters?.filtered ?? []).map((x) => ({ connector: x.connector, enabled: x.enabled.length, total: x.total })),
      unfiltered: (r.toolFilters?.whole ?? []).map((x) => ({ connector: x.connector, reason: x.reason, ...(x.estimated ? {} : { tokens: x.tokens }) })),
      restart: r.restartNeeded ? 'MCP servers, plugins and subagents change in a new session.' : null,
      // Before it: how many open Claude Code sessions, this one included, read up to how many tokens again, once.
      ...(cost ? { openSessions: cost } : {}),
      command,
      notice: `Nothing was changed. Ask the user to run "command" in a terminal to ${what}; the terminal or the open manager window asks them to confirm.${cost ? ' Tell them first: the open sessions in "openSessions" lose their prompt cache and read up to that many tokens again, once.' : ''}`,
    }
  }

  return {
    find_skills({ task, limit = 5 }: Args) {
      const text = String(task || '').trim()
      if (!text) return { error: 'Missing "task".' }
      const who = ai()
      if (!who) return { items: [], profile: null, notice: UNKNOWN_CLIENT }
      const r = ctl().find(text, { ai: who, limit: Number(limit) || 5 })
      return {
        items: r.items.map((i) => ({ id: i.id, name: i.name, kind: i.kind, summary: i.summary })),
        profile: r.profile?.id || null,
        tip: r.items.length ? 'load_skill(id) for the best fit.' : 'Nothing stored fits; go on with what is loaded.',
      }
    },
    load_skill({ id }: Args) {
      if (!id) return { error: 'Missing "id".' }
      const who = ai()
      if (!who) return { error: UNKNOWN_CLIENT }
      // The library's reply as it is: id, name, kind, instructions, folder, files and note; or enabled, parts and howToEnable.
      return ctl().load(String(id), { ai: who }) as Record<string, unknown>
    },
    activate_profile({ name }: Args) {
      if (!name) return { error: 'Missing "name".' }
      const who = ai()
      if (!who) return { error: UNKNOWN_CLIENT }
      try {
        // Only simulates: the user is the one who changes the disk, in the terminal. There is no "confirmed": the AI does not confirm for them.
        const policy = rules()
        if ('error' in policy) return policy
        const r = ctl().applyProfile(String(name), who, { simulate: true })
        return { profile: r.profile, ...preview(r, `specialist-agent profile ${r.profile} --ai ${who}`, 'apply the profile', policy) }
      } catch (e) {
        return { error: e instanceof Error ? e.message : String(e) }
      }
    },
    restore_profile() {
      const who = ai()
      if (!who) return { error: UNKNOWN_CLIENT }
      try {
        const policy = rules()
        if ('error' in policy) return policy
        const r = ctl().restore(who, { simulate: true })
        if (!r) return { active: false, notice: 'No task profile is active in this AI: there is nothing to go back to.' }
        return { active: true, profile: ctl().library.read().profiles[who]?.active ?? null, ...preview(r, `specialist-agent profile --restore --ai ${who}`, 'go back', policy) }
      } catch (e) {
        return { error: e instanceof Error ? e.message : String(e) }
      }
    },
  }
}
