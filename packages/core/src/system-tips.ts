// Where the AI can be made lighter or less confused, with the reason (manager/system-tips.md). Pure: no disk, no network
// and no clock. The caller brings the entries with their usage and the day, and decides how each tip is written.

export type TipType = 'cannot-run' | 'duplicate' | 'unused' | 'heavy' | 'scope'
export type TipAction = 'disable' | 'remove' | 'copy-command'

/** What the tips look at in an installed entry of Claude Code. */
export interface TipEntry {
  key: string
  /** The catalog item, when the entry matches one. */
  itemId?: string | null
  source: string
  enabled: boolean | null
  canToggle: boolean
  canRemove: boolean
  /** The plugin's scope (`user`, `project`, `local`). */
  scope?: string
  /** What it puts in every conversation; absent when it has no number. */
  tokens?: number
  installedAt?: string | null
  /** It goes into the "unused" list: enabled, and it weighs on the context (usage.md R11). */
  idle: boolean
  /** Uses in 30 and 90 days; null when the entry gives no usage. */
  uses30: number | null
  uses90: number | null
  /** The last day of use, YYYY-MM-DD. */
  last?: string | null
  /** Uses in 90 days by project folder. */
  folders?: Readonly<Record<string, number>>
  /** The catalog verdict says it does not run on this PC. */
  cannotRun?: boolean
}

export interface TipsInput {
  entries: readonly TipEntry[]
  /** Today, in any form `Date.parse` reads. */
  today: string
  /** Some history was read: with none, "0 uses" says nothing. */
  historyRead: boolean
  /** How many project folders had some use in the last 90 days. */
  activeFolders: number
  /** The ids of the items that do the same thing as an item (the catalog's `equivalents`). */
  equivalents?: (itemId: string) => readonly string[]
}

export type TipReason =
  | { type: 'cannot-run' }
  | { type: 'duplicate'; other: string; because: 'equivalent' | 'same-item' }
  | { type: 'unused'; last: string | null }
  | { type: 'heavy'; uses: number | null }
  | { type: 'scope'; folder: string; uses: number }

export interface SystemTip {
  /** The type and the keys in alphabetical order: another set of keys is another tip. */
  id: string
  type: TipType
  keys: string[]
  /** The entry the action changes. */
  target: string
  reason: TipReason
  /** Tokens per conversation that the action frees. */
  saves: number
  action: TipAction
}

/** The limits of each tip (system-tips.md R4, R5, R7). */
export const TIP_LIMITS = { unusedTokens: 100, heavyTokens: 1000, heavyUses: 4, newDays: 14, scopeUses: 5, scopeFolders: 3 } as const

const PRIORITY: readonly TipType[] = ['cannot-run', 'duplicate', 'unused', 'heavy', 'scope']
const SWITCHED = ['plugin', 'skill', 'agent', 'mcp']
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

export function systemTips({ entries, today, historyRead, activeFolders, equivalents = () => [] }: TipsInput): SystemTip[] {
  const now = Date.parse(today)
  const isNew = (e: TipEntry) => {
    const at = Date.parse(e.installedAt || '')
    return Number.isFinite(at) && now - at < TIP_LIMITS.newDays * 864e5
  }
  const on = (e: TipEntry) => e.enabled === true
  const tokens = (e: TipEntry) => e.tokens ?? 0
  const uses = (e: TipEntry) => e.uses30 ?? 0
  const used = new Set<string>()
  const tips: SystemTip[] = []
  const add = (target: TipEntry, keys: string[], reason: TipReason, action: TipAction) => {
    const sorted = [...keys].sort(byText)
    for (const k of sorted) used.add(k)
    tips.push({ id: `${reason.type}:${sorted.join('|')}`, type: reason.type, keys: sorted, target: target.key, reason, saves: tokens(target), action })
  }

  // The highest priority first: an entry that is in a tip leaves the next ones (R2).
  for (const e of entries) {
    if (!e.cannotRun || e.enabled === false) continue
    if (SWITCHED.includes(e.source)) {
      if (on(e) && e.canToggle) add(e, [e.key], { type: 'cannot-run' }, 'disable')
    } else if (e.canRemove) add(e, [e.key], { type: 'cannot-run' }, 'remove')
  }

  const sameThing = (a: TipEntry, b: TipEntry): 'equivalent' | 'same-item' | null => {
    if (!a.itemId || !b.itemId) return null
    if (a.itemId === b.itemId) return a.source !== b.source && SWITCHED.includes(a.source) && SWITCHED.includes(b.source) ? 'same-item' : null
    return equivalents(a.itemId).includes(b.itemId) || equivalents(b.itemId).includes(a.itemId) ? 'equivalent' : null
  }
  const pairs: { off: TipEntry; stays: TipEntry; because: 'equivalent' | 'same-item' }[] = []
  const candidates = entries.filter((e) => on(e) && e.canToggle && !used.has(e.key))
  candidates.forEach((a, i) => {
    for (const b of candidates.slice(i + 1)) {
      const because = sameThing(a, b)
      if (!because) continue
      // Off goes the least used; then the heaviest; then the greater key (R6).
      const [off, stays] = (uses(a) - uses(b) || tokens(b) - tokens(a) || byText(b.key, a.key)) < 0 ? [a, b] : [b, a]
      pairs.push({ off: off!, stays: stays!, because })
    }
  })
  pairs.sort((x, y) => tokens(y.off) - tokens(x.off) || byText(x.off.key, y.off.key) || byText(x.stays.key, y.stays.key))
  for (const { off, stays, because } of pairs) if (!used.has(off.key) && !used.has(stays.key)) add(off, [off.key, stays.key], { type: 'duplicate', other: stays.key, because }, 'disable')

  for (const e of entries) {
    if (used.has(e.key) || !on(e) || !e.idle || !historyRead || e.uses30 !== 0 || tokens(e) < TIP_LIMITS.unusedTokens || isNew(e)) continue
    add(e, [e.key], { type: 'unused', last: e.last ?? null }, 'disable')
  }

  for (const e of entries) {
    if (used.has(e.key) || !on(e) || !e.canToggle || tokens(e) < TIP_LIMITS.heavyTokens || isNew(e)) continue
    // With the history read, an entry that gives no usage is not said to be little used.
    if (historyRead && (e.uses30 === null || e.uses30 > TIP_LIMITS.heavyUses)) continue
    add(e, [e.key], { type: 'heavy', uses: historyRead ? e.uses30 : null }, 'disable')
  }

  for (const e of entries) {
    const folders = Object.keys(e.folders ?? {})
    if (used.has(e.key) || e.source !== 'plugin' || !on(e) || e.scope !== 'user' || folders.length !== 1) continue
    if (activeFolders < TIP_LIMITS.scopeFolders || (e.uses90 ?? 0) < TIP_LIMITS.scopeUses) continue
    add(e, [e.key], { type: 'scope', folder: folders[0]!, uses: e.uses90! }, 'copy-command')
  }

  return tips.sort((x, y) => y.saves - x.saves || PRIORITY.indexOf(x.type) - PRIORITY.indexOf(y.type) || byText(x.id, y.id))
}

/** What all the tips free together: each entry counts once. */
export function tipsSavings(tips: readonly SystemTip[]): number {
  const by = new Map(tips.map((t) => [t.target, t.saves]))
  return [...by.values()].reduce((n, x) => n + x, 0)
}

/** The command that puts a plugin in the open project only; the screen copies it and never runs it (R15). */
export const projectScopeCommand = (pluginId: string) => `claude plugin install ${pluginId} --scope project`

/** What the settings keep of the dismissed tips (R16). */
export const DISMISSED_LIMIT = { items: 200, chars: 200 } as const
export const validDismissedTips = (v: unknown): v is string[] => Array.isArray(v) && v.length <= DISMISSED_LIMIT.items && v.every((x) => typeof x === 'string' && x.length > 0 && x.length <= DISMISSED_LIMIT.chars)