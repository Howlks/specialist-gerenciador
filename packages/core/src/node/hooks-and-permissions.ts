// Claude Code hooks and permission rules for the manager (spec manager/hooks-and-permissions.md). The read, the stash and
// the restore are the specialist-context library's (`readHooksAndPermissions`, `stashSetting`, `restoreSetting`); this
// file only shapes them for the window: paths with `~`, the risk flags, the item that switches a hook off, and the
// stashed entries with their masked text. Reading changes nothing; nothing here runs a hook.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  SETTINGS_STASH_FILE,
  hookRun,
  isBroadAllow,
  maskSecrets,
  readHooksAndPermissions,
  restoreSetting,
  settingsStashFromDisk,
  stashSetting,
  stashedSettings,
  type Env,
  type Environment,
  type HookRun,
  type OS,
  type PermissionList,
  type SettingResult,
} from 'specialist-context'
import { hookOwner, type HooksView, type StashedView } from '../hooks-view.ts'
import { unreadableReason } from './context-controller.ts'
import { homeTilde, inLanguage, type ReportLanguage } from './security-report.ts'

export type { HooksView }

/** Where to read: the home folder, its variables and system, the project folders to read and (tests) the managed policy files. */
export interface HooksPlace {
  home: string
  env: Env
  os: OS
  /** The project folders whose settings, skills, subagents and plugins are read (manager/usage.md R23). */
  projects?: readonly string[]
  /** Replaces the system's managed policy files (tests). */
  managedSettings?: readonly string[]
}

/** The stash the library shares with the manager, in ~/.specialist-agent. */
export const settingsStashPath = (home: string) => join(home, '.specialist-agent', SETTINGS_STASH_FILE)

const environment = (p: HooksPlace): Environment => ({ home: p.home, project: null, env: p.env, os: p.os })
const options = (p: HooksPlace) => ({ projects: p.projects || [], ...(p.managedSettings ? { managedSettings: p.managedSettings } : {}) })

/** What the stash notes say, masked: the note keeps the entry's JSON text, which may carry a secret. */
function stashedText(file: string): Map<string, { run?: HookRun; rule?: string; matcher?: string }> {
  const out = new Map<string, { run?: HookRun; rule?: string; matcher?: string }>()
  let raw: unknown
  try {
    raw = JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, ''))
  } catch {
    return out
  }
  for (const note of settingsStashFromDisk(raw)?.stashed || []) {
    let value: unknown
    try {
      value = JSON.parse(note.value)
    } catch {
      continue
    }
    const matcher = typeof note.group?.matcher === 'string' ? maskSecrets(note.group.matcher) : undefined
    if (note.kind === 'hook') out.set(note.id, { run: hookRun(value), ...(matcher ? { matcher } : {}) })
    else if (typeof value === 'string') out.set(note.id, { rule: maskSecrets(value) })
  }
  return out
}

/** Paths with `~` for the home folder: the file and, for a project entry, its folder. */
const whereIn = (home: string) => (e: { file: string; project?: string }) => ({ file: homeTilde(e.file, home), ...(e.project ? { project: homeTilde(e.project, home) } : {}) })

/** The switched-off entries, masked, reading only the stash (R7, R8): `unreadable` when the stash could not be read. */
export function readStashed(home: string): { stashed: StashedView[]; unreadable: boolean } {
  const stashFile = settingsStashPath(home)
  const where = whereIn(home)
  try {
    const text = stashedText(stashFile)
    const stashed = stashedSettings(stashFile).map((s) => {
      // The place in the file: `hooks.<event>...` or `permissions.<list>.<n>`.
      const a = s.path[1]
      const t = text.get(s.id) || {}
      const head = s.kind === 'hook' ? { event: String(a) } : { list: a as PermissionList }
      return { id: s.id, kind: s.kind, source: s.source, ...where(s), ...head, ...t, at: s.at }
    })
    return { stashed, unreadable: false }
  } catch {
    return { stashed: [], unreadable: true }
  }
}

/**
 * Every Claude Code hook and permission rule with its source, the switched-off entries and the files that could not be
 * read, for the window (R1 to R4, R7, R8). Reads only. The reasons of an unreadable file come in `lang`.
 */
export function readHooksView(p: HooksPlace, lang: ReportLanguage): HooksView {
  const r = readHooksAndPermissions(environment(p), options(p))
  const tilde = (path: string) => homeTilde(path, p.home)
  const where = whereIn(p.home)
  const { stashed, unreadable: stashUnreadable } = readStashed(p.home)
  return {
    hooks: r.hooks.map((h) => {
      const owner = hookOwner(h.source, h.item)
      return {
        id: h.id,
        source: h.source,
        ...where(h),
        ...(owner ? { owner } : {}),
        event: h.event,
        ...(h.matcher !== undefined ? { matcher: maskSecrets(h.matcher) } : {}),
        run: h.run,
        enabled: h.enabled,
        stashable: h.stashable,
        addsToContext: h.addsToContext,
        plainSecret: h.plainSecret,
      }
    }),
    permissions: r.permissions.map((x) => ({ id: x.id, source: x.source, ...where(x), list: x.list, rule: x.rule, stashable: x.stashable, broad: x.list === 'allow' && isBroadAllow(x.rule) })),
    modes: r.modes.map((m) => ({ source: m.source, ...where(m), mode: m.mode, bypass: m.mode === 'bypassPermissions' })),
    stashed,
    unreadable: inLanguage(lang, () => r.unreadable.map((u) => ({ file: tilde(u.file), error: unreadableReason(tilde(u.file), u.error) }))),
    projects: new Set(options(p).projects).size,
    ...(stashUnreadable ? { stashUnreadable } : {}),
  }
}

/** Whether a new read has this id and it can be switched off here (R6). */
export function canSwitchOff(p: HooksPlace, id: string): { kind: 'hook' | 'permission'; label: string; file: string } | null {
  const r = readHooksAndPermissions(environment(p), options(p))
  const hook = r.hooks.find((h) => h.id === id)
  if (hook) return hook.stashable ? { kind: 'hook', label: hook.matcher ? `${hook.event} (${maskSecrets(hook.matcher)})` : hook.event, file: homeTilde(hook.file, p.home) } : null
  const rule = r.permissions.find((x) => x.id === id)
  return rule?.stashable ? { kind: 'permission', label: rule.rule, file: homeTilde(rule.file, p.home) } : null
}

/** Whether this id is switched off now (R7). */
export function isSwitchedOff(home: string, id: string): boolean {
  try {
    return stashedSettings(settingsStashPath(home)).some((s) => s.id === id)
  } catch {
    return false
  }
}

/** Takes the entry out of its settings file into the library's stash (R6). The library refuses an unreadable file. */
export const switchOff = (p: HooksPlace, id: string): SettingResult => stashSetting(environment(p), settingsStashPath(p.home), id, options(p))

/** Puts the stashed entry back, byte for byte when the file did not change (R7). */
export const switchOn = (home: string, id: string): SettingResult => restoreSetting(settingsStashPath(home), id)
