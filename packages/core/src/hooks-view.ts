// What the window shows of the Claude Code hooks and permission rules (spec manager/hooks-and-permissions.md). Types and
// pure rules only, so the window can use them; the read from disk is in node/hooks-and-permissions.ts.
import { KIND_SEGMENT, PROJECT_SEGMENT, type HookRun, type HookSource, type PermissionList, type SettingsSource } from 'specialist-context/browser'

export type { HookRun, HookSource, PermissionList, SettingsSource }

/** The item that switches a hook off when the hook itself cannot be (R5): its plugin, skill or subagent. */
export interface HookOwner {
  kind: 'plugin' | 'skill' | 'agent'
  /** The plugin id (`name@marketplace`), or the skill's folder or the subagent's name. */
  name: string
  /** A skill or subagent of a project. */
  project?: boolean
}

export interface HookView {
  id: string
  source: HookSource
  /** With `~` for the home folder. */
  file: string
  project?: string
  owner?: HookOwner
  event: string
  matcher?: string
  /** What it runs, by type, with secrets masked by the library. */
  run: HookRun
  /** Claude Code runs it. */
  enabled: boolean
  /** It can be switched off here (user, project and local settings). */
  stashable: boolean
  addsToContext: boolean
  plainSecret: boolean
}

export interface PermissionView {
  id: string
  source: SettingsSource
  file: string
  project?: string
  list: PermissionList
  /** The rule as written, with secrets masked. */
  rule: string
  stashable: boolean
  /** An allow rule that allows everything (the library's `isBroadAllow`). */
  broad: boolean
}

export interface ModeView {
  source: SettingsSource
  file: string
  project?: string
  mode: string
  /** `bypassPermissions`: Claude Code skips every permission question. */
  bypass: boolean
}

export interface StashedView {
  id: string
  kind: 'hook' | 'permission'
  source: 'user' | 'project' | 'local'
  file: string
  project?: string
  /** A hook: its event and matcher, and what it runs (masked). */
  event?: string
  matcher?: string
  run?: HookRun
  /** A rule: its list and the rule (masked). */
  list?: PermissionList
  rule?: string
  /** When it was switched off (ISO). */
  at: string
}

export interface HooksView {
  hooks: HookView[]
  permissions: PermissionView[]
  modes: ModeView[]
  stashed: StashedView[]
  /** Files that exist and could not be read, with a fixed reason: nothing of them is read, and they are never rewritten. */
  unreadable: { file: string; error: string }[]
  /** How many project folders were read; no other project was. */
  projects: number
  /** The stash file itself could not be read: nothing is listed as switched off and nothing can be switched on. */
  stashUnreadable?: boolean
}

/** The plugin, skill or subagent behind a hook that only goes off with it (the library's `item`, R5). */
export function hookOwner(source: HookSource, item: string | undefined): HookOwner | undefined {
  if (!item || (source !== 'plugin' && source !== 'skill' && source !== 'agent')) return undefined
  // A hook of a plugin, or of a skill or subagent inside one, names the plugin's id; the others, an inventory id.
  const parts = item.split(':')
  if (source === 'plugin' || parts[0] !== 'claude') return { kind: 'plugin', name: item }
  const project = parts[1] === PROJECT_SEGMENT
  const rest = parts.slice(project ? 2 : 1)
  const kind = rest[0] === KIND_SEGMENT.agent ? 'agent' : 'skill'
  return { kind, name: rest.slice(1).join(':'), ...(project ? { project } : {}) }
}

/** Whether the read has anything to show: the tab shows only then (R11). */
export const hasHooksView = (v: HooksView | null | undefined): boolean =>
  !!v && (v.hooks.length > 0 || v.permissions.length > 0 || v.modes.length > 0 || v.stashed.length > 0 || v.unreadable.length > 0 || !!v.stashUnreadable)

/** The entries that carry a risk flag (R4): bypassPermissions, an allow rule that allows everything, a plain-text secret. */
export const riskCount = (v: HooksView): number => v.modes.filter((m) => m.bypass).length + v.permissions.filter((p) => p.broad).length + v.hooks.filter((h) => h.plainSecret).length
