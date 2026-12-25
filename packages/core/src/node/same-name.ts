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
  return entries.map(({ id, ai }) => {
    let shown = id
    for (let n = 2; taken.has(key(ai, shown)) || (shown !== id && own.has(key(ai, shown))); n++) shown = `${id}#${n}`
    taken.add(key(ai, shown))
    return shown
  })
}

/** An item's place in the library, `<ai>/<kind>/<name>`: the first three parts of any path inside it. */
const itemOf = (path: string) => path.split('/').slice(0, 3).join('/')

/** The names one item's copy may have had before the library looked for a free one: `docs-2.json` is itself or `docs.json`. */
const namesOfCopy = (path: string) => [path, path.replace(/-\d+(\.[^./]+)?$/, '$1')]

/** The description in the header of a skill, an agent or a command. */
function descriptionOf(place: string, files: readonly { path: string; data: string }[]): string {
  const f = files.find((x) => x.path === `${place}/SKILL.md`) ?? files.find((x) => x.path === place && /\.mdc?$/.test(x.path))
  if (!f) return ''
  try {
    const { description } = parseFrontmatter(Buffer.from(f.data, 'base64').toString('utf8')).fields as Obj
    return typeof description === 'string' ? description : ''
  } catch {
    return ''
  }
}

/**
 * The copies up to 3.66.1 wrote one record for all the items of a name, with the file of each. A file with no record gets
 * one again from the record of its name: the same place to go back to, with its own file, and nothing the other item said
 * of itself. `found` has these records; `lost`, the places whose name is not certain. Every rule of a copy still judges
 * the new record: a copy can write any record, so this gives it nothing more.
 */
export function lostRecords(stored: readonly unknown[], files: readonly { path: string; data: string }[]): { found: Obj[]; lost: string[] } {
  const records = stored.filter(isObj).filter((r): r is Obj & { storedPath: string } => typeof r.storedPath === 'string')
  const mine = (path: string) => records.some((r) => path === r.storedPath || path.startsWith(`${r.storedPath}/`))
  const found: Obj[] = []
  const lost: string[] = []
  for (const place of new Set(files.filter((f) => !mine(f.path)).map((f) => itemOf(f.path)))) {
    const names = namesOfCopy(place)
    const like = records.filter((r) => namesOfCopy(r.storedPath).some((n) => names.includes(n)))
    const [one] = like
    if (!one || new Set(like.map((r) => `${String(r.ai)}\n${String(r.id)}`)).size > 1) {
      lost.push(place)
      continue
    }
    const { catalogId: _, instructionsFile, ...rest } = one
    const inside = `/library/${one.storedPath}`
    const instructions = typeof instructionsFile === 'string' ? { instructionsFile: `${instructionsFile}/`.includes(`${inside}/`) ? instructionsFile.replace(inside, () => `/library/${place}`) : instructionsFile } : {}
    found.push({ ...rest, description: descriptionOf(place, files), tags: [], storedPath: place, ...instructions })
  }
  return { found, lost }
}
