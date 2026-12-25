// What is installed, as the window's list has it, for `update`, `rollback`, `remove` and `list`: the names a person can type, and
// the words for a version and for what the last check found (the window's own, core/cli-update-and-list.md R2).
import type { Entry, StatusInfo } from '@specialist-agent/manager/shared/types'
import { AI_NAME, type Ai } from 'specialist-context'
import { say as tx } from './lang.ts'

const same = (a: string | null | undefined, b: string) => !!a && a.toLowerCase() === b

/** Finds what was typed: the key (`cursor:skill:x`, `skill:x` or `claude:skill:x`), or the name, the folder or the catalog id, in every AI. */
export function findEntries(entries: readonly Entry[], target: string): Entry[] {
  const t = target.trim().toLowerCase()
  const byKey = entries.filter((e) => same(e.key, t.replace(/^claude:/, '')))
  if (byKey.length) return byKey
  return entries.filter((e) => same(e.id, t) || same(e.name, t) || same(e.itemId, t) || (e.source === 'plugin' && same(e.id.split('@')[0], t)))
}

/** `--ai`: programs and app folders belong to no AI, so they stay out of any of them. */
export const ofAi = (ai: Ai | 'all' | undefined) => (e: Entry) => !ai || ai === 'all' || e.ai === ai

export const aiOf = (e: Pick<Entry, 'ai'>) => (e.ai ? AI_NAME[e.ai] : tx('programa', 'program'))

const KINDS: Record<string, readonly [string, string]> = {
  plugin: ['plugin', 'plugin'],
  mod: ['mod', 'mod'],
  skill: ['skill', 'skill'],
  agent: ['agente', 'agent'],
  mcp: ['conector', 'connector'],
  folder: ['pasta', 'folder'],
  rule: ['regra', 'rule'],
}
export const kindOf = (e: Pick<Entry, 'kind'>) => (KINDS[e.kind] ? tx(...KINDS[e.kind]!) : tx('programa', 'program'))

/** The id a person types back: Claude Code's keys go with `claude:`, as in every other command. */
export const typedId = (e: Pick<Entry, 'key' | 'ai'>) => (e.ai === 'claude' ? `claude:${e.key}` : e.key)

export const versionOf = (e: Pick<Entry, 'version' | 'commit'>) => e.version || e.commit?.slice(0, 7) || null

const WHY: Record<string, () => string> = {
  'no-git': () => tx('o Git não está instalado neste computador', "Git isn't installed on this computer"),
  'git-failed': () => tx('o repositório não respondeu (sem internet ou demorou demais)', "the repository didn't answer (no internet or it took too long)"),
  'no-npm': () => tx('o npm não está instalado neste computador', "npm isn't installed on this computer"),
  'npm-failed': () => tx('o npm não respondeu', "npm didn't answer"),
  'no-claude': () => tx('sem o comando claude, a lista do marketplace não foi atualizada', "without the claude command, the marketplace list wasn't updated"),
  'marketplace-failed': () => tx('a lista do marketplace não se atualizou', "the marketplace list didn't update"),
}

/** Why the last check could not tell, or null when it could. */
export const whyUnknown = (s: StatusInfo | null | undefined) => (s?.status === 'unknown' && s.reason && WHY[s.reason] ? `${tx('não deu para verificar', "couldn't check")}: ${WHY[s.reason]!()}` : null)

/** The last check of an entry in a few words; `latest` goes in the sentence when there is an update. */
export function statusText(s: StatusInfo | null | undefined): string {
  if (!s) return tx('não verificado', 'not checked')
  if (s.ignored) return tx(`versão ${s.ignored} ignorada`, `version ${s.ignored} ignored`)
  if (s.status === 'update') return tx(`atualização: ${s.latest ?? 'nova versão'}`, `update: ${s.latest ?? 'new version'}`)
  if (s.status === 'current') return s.reason === 'latest' ? tx('abre sempre a versão mais nova', 'always opens the newest version') : tx('atualizado', 'up to date')
  if (s.status === 'discontinued') return tx('descontinuado', 'discontinued')
  if (s.status === 'stale') return tx('parado há 1 ano', 'idle for a year')
  return whyUnknown(s) ?? tx('sem dados', 'unknown')
}
