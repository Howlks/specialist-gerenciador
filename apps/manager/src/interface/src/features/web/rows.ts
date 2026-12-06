// The "Na web" screen, one row per skill: what is still to send (changed since the upload first) and what is already in Claude.ai.
import { type Entry, type WebFile, type WebFileState, type WebRecord, isOtherAi } from '../../../../shared/types'

export interface WebRow {
  /** Key of the installed item (a standalone skill or a plugin). */
  key: string
  /** Skill folder name: the name of the .zip and of the skill in Claude.ai. */
  name: string
  /** The installed item; null when it left this computer. */
  entry: Entry | null
  /** The .zip already built, or null. */
  file: WebFile | null
  /** `todo`: never built; the rest as the agent compared it (on-the-web.md R20). */
  state: 'todo' | WebFileState
}

const lastSegment = (p: string) => p.split(/[\\/]/).filter(Boolean).pop() || p

/** Real name of the .zip in the folder (on a collision it gets the item in parentheses). */
export const fileName = (filePath: string) => lastSegment(filePath)

/**
 * Skill folders of an installed item, as the agent builds them: the standalone skill's folder or the plugin's skills.
 * A Cursor or Codex skill has none: "Na web" takes Claude Code's skills (manager-across-ais.md R11).
 */
export function skillNames(e: Entry): string[] {
  if (isOtherAi(e)) return []
  if (e.source === 'skill') return [e.path ? lastSegment(e.path) : e.id]
  if (e.source === 'plugin') return e.inventory?.skills || []
  return []
}

/** Every skill of the installed items and of the list, one row each. */
export function webRows(entries: Entry[], web: WebRecord[]): WebRow[] {
  const rows: WebRow[] = []
  const seen = new Set<string>()
  for (const e of entries) {
    const rec = web.find((w) => w.key === e.key)
    for (const name of skillNames(e)) {
      const file = rec?.files.find((f) => f.name === name) || null
      seen.add(e.key + '\n' + name)
      rows.push({ key: e.key, name, entry: e, file, state: file ? file.state || 'new' : 'todo' })
    }
  }
  // A .zip of a skill that is no longer installed (item removed, skill left the plugin) stays in the list until "Tirar da lista".
  for (const w of web)
    for (const f of w.files) {
      if (seen.has(w.key + '\n' + f.name)) continue
      rows.push({ key: w.key, name: f.name, entry: null, file: f, state: f.state || 'new' })
    }
  return rows
}

/** To send: installed skills not in Claude.ai yet, the ones that changed since the upload first. */
export const toSend = (rows: WebRow[], label: (r: WebRow) => string, locale: string) =>
  rows
    .filter((r) => r.entry && r.state !== 'sent')
    .sort((a, b) => Number(b.state === 'changed') - Number(a.state === 'changed') || label(a).localeCompare(label(b), locale))

/** The drawer's "Na web" block (R11): how many skills are still to send, whether one changed, and the last upload. */
export function webSummary(e: Entry, rec: WebRecord | undefined) {
  const rows = webRows([e], rec ? [rec] : []).filter((r) => r.entry)
  const lastSent = rows.reduce((last, r) => (r.file?.sentAt && r.file.sentAt > last ? r.file.sentAt : last), '')
  return { pending: rows.filter((r) => r.state !== 'sent').length, changed: rows.some((r) => r.state === 'changed'), lastSent: lastSent || null }
}

/** Already in Claude.ai, and the .zip files of what left this computer. */
export const inClaude = (rows: WebRow[]) => rows.filter((r) => r.state === 'sent' || !r.entry)
