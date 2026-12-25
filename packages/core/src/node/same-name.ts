// Items of the library that share one name: the person stores `docs`, writes another `docs` and stores it too. Both have
// the same id, so what tells them apart in a copy is the place of their file (`storedPath`), and what a person reads is
// the id with a number, as the screens show it: `docs` and `docs#2` (manager/drive-backup-and-export.md R3a).
import { parseFrontmatter } from 'specialist-context'

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)

/** The ids to show for these entries, in the same order: the second one with an id of its AI gets `#2`, or the next number nobody has. */
export function shownIds(entries: readonly { id: string; ai: string }[]): string[] {
  const key = (ai: string, id: string) => `${ai}\n${id}`
  const own = new Set(entries.map((e) => key(e.ai, e.id)))
  const taken = new Set<string>()
  // The next number of each name, so that a copy with thousands of one name does not try them all again for each.
  const next = new Map<string, number>()
  return entries.map(({ id, ai }) => {
    let shown = id
    if (taken.has(key(ai, id))) {
      let n = next.get(key(ai, id)) ?? 2
      do shown = `${id}#${n++}`
      while (taken.has(key(ai, shown)) || own.has(key(ai, shown)))
      next.set(key(ai, id), n)
    }
    taken.add(key(ai, shown))
    return shown
  })
}

/** The files of a copy by the place they are in: `under('claude/skill/notes')` gives the ones in that folder, or the file itself. */
export function filesUnder<T extends { path: string }>(files: readonly T[]): (place: string) => T[] {
  const sorted = [...files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  const from = (path: string) => {
    let [low, high] = [0, sorted.length]
    while (low < high) {
      const mid = (low + high) >> 1
      if (sorted[mid]!.path < path) low = mid + 1
      else high = mid
    }
    return low
  }
  return (place) => {
    const out: T[] = []
    for (let n = from(place); sorted[n]?.path === place; n++) out.push(sorted[n]!)
    for (let n = from(`${place}/`); sorted[n]?.path.startsWith(`${place}/`); n++) out.push(sorted[n]!)
    return out
  }
}

/** A path and every folder it is in: `a/b/c` gives `a`, `a/b` and `a/b/c`. */
export const andFolders = (path: string): string[] => path.split('/').map((_, n, all) => all.slice(0, n + 1).join('/'))

/** An item's place in the library, `<ai>/<kind>/<name>`: the first three parts of any path inside it. */
const itemOf = (path: string) => path.split('/').slice(0, 3).join('/')

/** The names one item's copy may have had before the library looked for a free one: `docs-2.json` is itself or `docs.json`. */
const namesOfCopy = (path: string) => [path, path.replace(/-\d+(\.[^./]+)?$/, '$1')]

/** The description in the header of a skill, an agent or a command. */
function descriptionOf(place: string, read: (path: string) => Buffer | undefined): string {
  const data = read(`${place}/SKILL.md`) ?? (/\.mdc?$/.test(place) ? read(place) : undefined)
  if (!data) return ''
  try {
    const { description } = parseFrontmatter(data.toString('utf8')).fields as Obj
    return typeof description === 'string' ? description : ''
  } catch {
    return ''
  }
}

/**
 * The copies up to 3.66.1 wrote one record for all the items of a name, with the file of each. A file with no record gets
 * one again from the record of its name: the same place to go back to, with its own file, and nothing the other item said
 * of itself. `found` has these records; `lost`, the places whose name is not certain, each with its files. Every rule of a copy still judges
 * the new record: a copy can write any record, so this gives it nothing more.
 */
export function lostRecords(stored: readonly unknown[], paths: readonly string[], read: (path: string) => Buffer | undefined): { found: Obj[]; lost: Map<string, string[]> } {
  const records = stored.filter(isObj).filter((r): r is Obj & { storedPath: string } => typeof r.storedPath === 'string')
  const recorded = new Set(records.map((r) => r.storedPath))
  /** By each name a copy may have had: the first record and the ids of all of them. */
  const named = new Map<string, { n: number; ids: Set<string> }>()
  for (const [n, r] of records.entries())
    for (const name of namesOfCopy(r.storedPath)) {
      const at = named.get(name) ?? { n, ids: new Set<string>() }
      at.ids.add(`${String(r.ai)}\n${String(r.id)}`)
      named.set(name, at)
    }
  const places = new Map<string, string[]>()
  for (const path of paths) {
    if (andFolders(path).some((p) => recorded.has(p))) continue
    const mine = places.get(itemOf(path))
    if (mine) mine.push(path)
    else places.set(itemOf(path), [path])
  }
  const found: Obj[] = []
  const lost = new Map<string, string[]>()
  for (const [place, mine] of places) {
    const like = namesOfCopy(place).flatMap((name) => named.get(name) ?? [])
    const one = records[Math.min(...like.map((x) => x.n))]
    if (!one || new Set(like.flatMap((x) => [...x.ids])).size > 1) {
      lost.set(place, mine)
      continue
    }
    const { catalogId: _, instructionsFile, ...rest } = one
    const inside = `/library/${one.storedPath}`
    const instructions = typeof instructionsFile === 'string' ? { instructionsFile: `${instructionsFile}/`.includes(`${inside}/`) ? instructionsFile.replace(inside, () => `/library/${place}`) : instructionsFile } : {}
    found.push({ ...rest, description: descriptionOf(place, read), tags: [], storedPath: place, ...instructions })
  }
  return { found, lost }
}
