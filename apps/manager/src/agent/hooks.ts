// The "Hooks e permissões" tab of Installed (spec manager/hooks-and-permissions.md): the read for the window and the
// switch-off and switch-on jobs. The rules are the specialist-context library's, through packages/core; the agent adds
// the project folders the usage index knows (usage.md R23) and runs each change as a queue job.
import { canSwitchOff, isSwitchedOff, readHooksView, switchOff, switchOn, type HooksPlace } from '@specialist-agent/core/node/hooks-and-permissions'
import { homeTilde } from '@specialist-agent/core/node/security-report'
import type { HooksView, Lang } from '../shared/types.ts'
import type { Ctx } from './env.ts'
import type { RunStep } from './jobs.ts'
import { texts } from './lang.ts'

export interface HooksDeps {
  ctx: Ctx
  /** The project folders the usage index knows, read when the call comes (never sent to the window). */
  projects: () => readonly string[]
  /** Replaces the Claude Code managed policy files (tests). */
  managedSettings?: readonly string[]
}

/** The file system code of an error (EACCES, EBUSY...), or the fixed reason: never the library's message, which may quote the file. */
const reason = (e: unknown, lang: Lang) => /\b(E[A-Z]{2,})\b/.exec(e instanceof Error ? e.message : String(e))?.[1] ?? texts(lang).settingWhy

export function createHooks({ ctx, projects, managedSettings }: HooksDeps) {
  const place = (): HooksPlace => ({ home: ctx.home, env: ctx.env, os: ctx.os, projects: projects(), ...(managedSettings ? { managedSettings } : {}) })
  const read = (lang: Lang): HooksView => readHooksView(place(), lang)
  const fn = (label: string, run: RunStep['run']): RunStep => ({ k: 'fn', label, run })

  /**
   * The switch-off job (R6): null when a new read does not have the id or it cannot be switched off here. The step reads
   * again before it writes, and the library writes the file only if it still has the text it read.
   */
  function offJob(id: string, lang: Lang): { title: string; steps: RunStep[] } | null {
    const T = texts(lang)
    const found = canSwitchOff(place(), id)
    if (!found) return null
    const title = T.settingOff(found.label)
    return {
      title,
      steps: [
        { k: 'header', key: `setting:${id}`, label: found.label },
        fn(title, (log) => {
          if (!canSwitchOff(place(), id)) {
            log('! ' + T.settingChanged)
            return { ok: false }
          }
          try {
            const r = switchOff(place(), id)
            log(T.settingOffDone(homeTilde(r.file, ctx.home)))
            return { ok: true }
          } catch (e) {
            log('! ' + T.settingFailed(found.file, reason(e, lang)))
            return { ok: false }
          }
        }),
      ],
    }
  }

  /** The switch-on job (R7): null when the id is not switched off now. */
  function onJob(id: string, lang: Lang): { title: string; steps: RunStep[] } | null {
    const T = texts(lang)
    if (!isSwitchedOff(ctx.home, id)) return null
    const note = read(lang).stashed.find((s) => s.id === id)
    const label = note?.event || note?.rule || id
    const file = note?.file || ''
    const title = T.settingOn(label)
    return {
      title,
      steps: [
        { k: 'header', key: `setting:${id}`, label },
        fn(title, (log) => {
          try {
            const r = switchOn(ctx.home, id)
            log(r.exists ? T.settingOnExists(homeTilde(r.file, ctx.home)) : T.settingOnDone(homeTilde(r.file, ctx.home), !!r.exact))
            return { ok: true }
          } catch (e) {
            log('! ' + T.settingFailed(file, reason(e, lang)))
            return { ok: false }
          }
        }),
      ],
    }
  }

  return { read, offJob, onJob }
}

export type Hooks = ReturnType<typeof createHooks>
