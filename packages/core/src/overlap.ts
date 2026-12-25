// What is repeated between an AI's global folder and the person's projects (docs/specs/core/cross-project-overlap.md):
// copies, versions and similar items, the tokens left over per conversation and what to do. Pure: `node/overlap.ts`
// reads the computer and gives the items.
import { terms, type Ai, type ItemKind } from 'specialist-context/browser'

export type OverlapKind = Extract<ItemKind, 'skill' | 'agent' | 'command' | 'mcp'>

/** An item in one place, with what the comparison needs. */
export interface OverlapItem {
  id: string
  kind: OverlapKind
  name: string
  description: string
  /** The project folder, or null for the AI's global folder. */
  project: string | null
  path: string
  enabled: boolean
  /** What it costs in every conversation when on. */
  cost: number
  /** Goes to the library with `library store`. */
  manageable: boolean
  /** The same content gives the same hash; null when it could not be compared (too big, unreadable). */
  hash: string | null
  /** The hash of each file by relative path, to say which ones differ. A connector has none. */
  files: Readonly<Record<string, string>>
  /** When its newest file changed (ms); null for a connector. */
  mtime: number | null
  /** The team policy requires it (core/team-policy.md): no suggestion takes it out. */
  required?: boolean
}

/**
 * `copy`: same kind, name and content in several places; `versions`: same kind and name, other content; `similar`: other
 * names, almost the same description (a connector: the same command or address).
 */
export type OverlapType = 'copy' | 'versions' | 'similar'

/**
 * `use-global`: remove the copies in the projects; `move-to-global`: keep one in the global folder; `keep-one`: the copies
 * are all global; `pick-version`; `check-same`: see whether they do the same thing; `keep-required`: the policy requires
 * the names in `required`, so only another name may leave.
 */
export type OverlapSuggestion = 'use-global' | 'move-to-global' | 'keep-one' | 'pick-version' | 'check-same' | 'keep-required'

export interface OverlapPlace {
  id: string
  name: string
  project: string | null
  path: string
  description: string
  enabled: boolean
  tokens: number
  mtime: number | null
  /** `versions`: the files missing on one side or different from the newest one's. */
  differs: string[]
}

export interface OverlapGroup {
  type: OverlapType
  kind: OverlapKind
  /** The name, or the names of a `similar` group, in order. */
  names: string[]
  places: OverlapPlace[]
  /** The most tokens a single conversation loads beyond one of them. */
  leftover: number
  /** Uses in the last 30 days by name; null when this AI has no usage record. */
  uses30: Record<string, number> | null
  /** `versions`: the path of the newest one. */
  newest: string | null
  /** `similar`: how alike the two least alike names are, from 0 to 1. */
  similarity: number | null
  suggestion: OverlapSuggestion
  /** `check-same`: the only name with the most uses. */
  mostUsed: string | null
  /** `keep-one`: the id `library store` takes out, when another global one stays on. */
  store: string | null
  /** The names of the group the team policy requires. */
  required: string[]
}

export const MIN_TERMS = 8
export const MIN_SIMILARITY = 0.6

const TYPE_ORDER: Record<OverlapType, number> = { copy: 0, versions: 1, similar: 2 }

/** Shared words over all words (0 to 1). */
export function jaccard(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  let both = 0
  for (const x of a) if (b.has(x)) both++
  const all = a.size + b.size - both
  return all ? both / all : 0
}

/**
 * What stays over: a conversation in the global folder loads the enabled global items; one in a project, those and the
 * project's. The worst of these conversations, minus its most expensive item.
 */
export function leftover(items: readonly OverlapItem[]): number {
  let worst = 0
  for (const project of new Set<string | null>([null, ...items.map((i) => i.project)])) {
    const loaded = items.filter((i) => i.enabled && (i.project === null || i.project === project)).map((i) => i.cost)
    if (loaded.length > 1) worst = Math.max(worst, loaded.reduce((n, x) => n + x, 0) - Math.max(...loaded))
  }
  return worst
}

const byPlace = (a: OverlapItem, b: OverlapItem) => Number(a.project !== null) - Number(b.project !== null) || a.path.localeCompare(b.path) || a.name.localeCompare(b.name)

function newestOf(items: readonly OverlapItem[]): OverlapItem | null {
  const dated = items.filter((i) => i.mtime !== null).sort((a, b) => b.mtime! - a.mtime! || a.path.localeCompare(b.path))
  return dated[0] ?? null
}

const differs = (item: OverlapItem, than: OverlapItem): string[] =>
  item === than ? [] : [...new Set([...Object.keys(item.files), ...Object.keys(than.files)])].filter((f) => item.files[f] !== than.files[f]).sort()

type Uses = (kind: OverlapKind, name: string) => number

function group(type: OverlapType, items: OverlapItem[], uses: Uses | null, similarity: number | null = null): OverlapGroup {
  items.sort(byPlace)
  const { kind } = items[0]!
  // The same name written `X` and `x` is one name: the first one written stays.
  const names = [...new Map(items.map((i) => [i.name.toLowerCase(), i.name] as const).reverse()).values()].sort((a, b) => a.localeCompare(b))
  const uses30 = uses ? Object.fromEntries(names.map((n) => [n, uses(kind, n)])) : null
  const newest = type === 'versions' ? newestOf(items) : null
  const global = items.filter((i) => i.project === null)
  let suggestion: OverlapSuggestion = type === 'versions' ? 'pick-version' : 'check-same'
  let store: string | null = null
  let mostUsed: string | null = null
  const required = names.filter((n) => items.some((i) => i.required && i.name.toLowerCase() === n.toLowerCase()))
  if (required.length) suggestion = 'keep-required'
  else if (type === 'copy') {
    if (!global.length) suggestion = 'move-to-global'
    else if (global.length < items.length) suggestion = 'use-global'
    else {
      suggestion = 'keep-one'
      const on = global.filter((i) => i.enabled)
      if (on.length > 1) store = on.find((i) => i.manageable)?.id ?? null
    }
  }
  if (type === 'similar' && uses30) {
    const top = Math.max(...Object.values(uses30))
    const first = names.filter((n) => uses30[n] === top)
    if (top > 0 && first.length === 1) mostUsed = first[0]!
  }
  return {
    type,
    kind,
    names,
    places: items.map((i) => ({ id: i.id, name: i.name, project: i.project, path: i.path, description: i.description, enabled: i.enabled, tokens: i.enabled ? i.cost : 0, mtime: i.mtime, differs: newest ? differs(i, newest) : [] })),
    leftover: leftover(items),
    uses30,
    newest: newest?.path ?? null,
    similarity,
    suggestion,
    mostUsed,
    store,
    required,
  }
}

/** The sets of names of one kind linked by pairs that look alike, each with the lowest likeness inside it. */
function similarNames(byName: ReadonlyMap<string, OverlapItem[]>, kind: OverlapKind): { names: string[]; similarity: number }[] {
  const names = [...byName.keys()].sort()
  // A connector is what it runs: only the same command or address counts, never its description.
  const bags = names.map((n) => byName.get(n)!.map((i) => new Set(kind === 'mcp' ? (i.hash ? [i.hash] : []) : terms(i.description))).filter((s) => s.size >= (kind === 'mcp' ? 1 : MIN_TERMS)))
  const alike = (a: number, b: number) => Math.max(0, ...bags[a]!.flatMap((x) => bags[b]!.map((y) => (Math.min(x.size, y.size) < MIN_SIMILARITY * Math.max(x.size, y.size) ? 0 : jaccard(x, y)))))
  const root = names.map((_, i) => i)
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i]!)))
  for (let a = 0; a < names.length; a++) for (let b = a + 1; b < names.length; b++) if (alike(a, b) >= MIN_SIMILARITY) root[find(b)] = find(a)
  const sets = new Map<number, number[]>()
  names.forEach((_, i) => sets.set(find(i), [...(sets.get(find(i)) ?? []), i]))
  return [...sets.values()]
    .filter((s) => s.length > 1)
    .map((s) => ({ names: s.map((i) => names[i]!), similarity: Math.min(...s.flatMap((a, x) => s.slice(x + 1).map((b) => alike(a, b)))) }))
}

/** The groups of one AI's items, the most left over first. `uses` gives the uses of a name in the last 30 days. */
export function findOverlap(items: readonly OverlapItem[], uses: Uses | null = null): OverlapGroup[] {
  const out: OverlapGroup[] = []
  for (const kind of ['skill', 'agent', 'command', 'mcp'] as const) {
    const byName = new Map<string, OverlapItem[]>()
    for (const i of items) {
      if (i.kind !== kind) continue
      const key = i.name.toLowerCase()
      byName.set(key, [...(byName.get(key) ?? []), i])
    }
    for (const same of byName.values()) {
      if (same.length > 1) out.push(group(same[0]!.hash !== null && same.every((i) => i.hash === same[0]!.hash) ? 'copy' : 'versions', [...same], uses))
    }
    for (const s of similarNames(byName, kind)) out.push(group('similar', s.names.flatMap((n) => byName.get(n)!), uses, s.similarity))
  }
  return out.sort((a, b) => b.leftover - a.leftover || TYPE_ORDER[a.type] - TYPE_ORDER[b.type] || a.names[0]!.localeCompare(b.names[0]!))
}
