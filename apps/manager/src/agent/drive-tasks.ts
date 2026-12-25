// The part of the Drive restore that reads and writes the library (manager/drive-backup-and-export.md R13 to R15). It
// runs in the thread of tools.ts and gets the text of the copy, never the sign-in.
import { createHash } from 'node:crypto'
import { withoutRefused, type RefusedRecord } from '@specialist-agent/core/backup/refused'
import { blockedNote } from '@specialist-agent/core/filters'
import { createContextController } from '@specialist-agent/core/node/context-controller'
import { BackupError, copyConfigs, parseBackup, restoreBackup, shownConnector } from '@specialist-agent/core/node/drive-backup'
import { inLanguage } from '@specialist-agent/core/node/security-report'
import { refusalText, type PolicySource } from '@specialist-agent/core/policy'
import { showHidden } from '@specialist-agent/core/private-catalog'
import type { BackupCopy, Lang, RestoreResult } from '../shared/types.ts'
import type { ToolPlace } from './tools.ts'

export interface DriveTask {
  tool: 'driveRestore'
  place: ToolPlace
  lang: Lang
  /** The copy in Drive, and its text. */
  id: string
  text: string
  policies: readonly PolicySource[]
  /** The person asked for the other version of what is here too (R14b). */
  different: boolean
  /** Of the plan the person confirmed; null: only the plan. */
  mark: string | null
  /** The id of this computer. */
  device: string
  /** Where the temporary folder goes (tests). */
  tempRoot?: string
}
/** Why an item of the copy does not come in (R13a). */
function refusedWhy(x: RefusedRecord, lang: Lang): string {
  if ('policy' in x) return (lang === 'en' ? 'team policy, ' : 'política da equipe, ') + refusalText(x.policy)[lang]
  return [lang === 'en' ? 'blocked by curation' : 'bloqueado pela curadoria', blockedNote(x.blocked, lang)].filter(Boolean).join(': ')
}

/** The plan of a copy, or its import when `mark` is still the plan's: with anything different the new plan comes back. */
export function driveRestore({ place, lang, id, text, policies, different, mark, device, tempRoot }: DriveTask): RestoreResult {
  try {
    const controller = createContextController({ home: place.home, project: null, env: place.env, os: place.os, catalog: place.catalog })
    const backup = parseBackup(text)
    const { stored, refused, risk: risky } = withoutRefused(Array.isArray(backup.manifest.stored) ? backup.manifest.stored : [], { catalog: place.catalog, policies, configOf: copyConfigs(backup.files) })
    backup.manifest = { ...backup.manifest, stored }
    const where = { different, ...(tempRoot ? { tempRoot } : {}) }
    let connectors: ReturnType<typeof shownConnector>[] = []
    const plan = inLanguage(lang, () => restoreBackup(controller, backup, { ...where, simulate: true, check: (_, all) => void (connectors = all.map(shownConnector)) }))
    // What comes in and the security analysis found risk in, as in the plan of a Git pull (R13a).
    const risk = [...new Set(risky.filter((x) => plan.items.some((i) => i.id === x.id && i.ai === x.ai && i.status === 'imported')).map((x) => x.item.id))]
    const now = createHash('sha256').update(JSON.stringify([text, plan.items.map((i) => [i.id, i.ai, i.status]), plan.profiles, refused.map((x) => [x.id, x.ai]), risk, connectors])).digest('hex')
    // Another file under the same id, or something that changed here: the person sees the plan of now, and nothing is written.
    const go = mark === now
    const r = go ? inLanguage(lang, () => restoreBackup(controller, backup, where)) : plan
    // The copy may have been written by somebody else: a hidden character shows as its code.
    const shown = (v: string) => showHidden(v, { exact: true })
    const fieldsOf = (itemId: string, ai: string) => backup.stripped.find((s) => s.id === itemId && s.ai === ai)?.fields ?? []
    const copy: BackupCopy = { id, computer: backup.computer.name, at: backup.at, size: Buffer.byteLength(text), here: backup.computer.id === device }
    return {
      ok: true,
      done: go,
      ...(mark !== null && !go ? { changed: true } : {}),
      mark: now,
      different,
      copy,
      items: [
        ...r.items.map((i) => ({ id: shown(i.id) || '?', ai: i.ai, status: i.status, ...(i.error ? { error: shown(i.error) } : {}), fields: fieldsOf(i.id, i.ai).map(shown) })),
        ...refused.map((x) => ({ id: shown(x.id) || '?', ai: x.ai, status: 'refused' as const, error: refusedWhy(x, lang), fields: [] })),
      ],
      risk,
      connectors: connectors.map((c) => ({ ...c, id: shown(c.id) || '?' })),
      profiles: r.profiles,
      router: r.router,
      ...(r.profilesError || r.routerError ? { problem: r.profilesError || r.routerError } : {}),
    }
  } catch (e) {
    if (e instanceof BackupError) return { ok: false, error: e.code, message: e.message }
    throw e
  }
}
