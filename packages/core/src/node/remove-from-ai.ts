// Removing the skills and MCP servers of every AI but Claude Code from the terminal (manager/manage-cursor-and-codex.md R8, R9).
// A skill folder goes to ~/.specialist-agent/trash/<yyyymmdd-hhmmss>-<ai>-<name>; a server's configuration is copied to
// ~/.specialist-agent/removed/<ai>/mcp/ first and only then leaves the AI's file (the library's `removeConnector`).
// Claude Code items are the manager's: the terminal removes them with the window's own code, which also updates registry.json.
import { existsSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { AIS, AI_NAME, HOME_FOLDER, KIND_SEGMENT, REMOVED_FOLDER, move, type Ai, type ContextItem } from 'specialist-context'
import { textsIn, type CoreLang } from '../lang.ts'
import { configsOf, connectorFile, stamp } from './connector-configs.ts'
import { MANAGER_CLI, lookedFor, type ContextController } from './context-controller.ts'
import { folderMark } from './folder-mark.ts'

export { stamp }

/** The folder inside ~/.specialist-agent where a removed skill goes (the same one the window uses). */
export const TRASH_FOLDER = 'trash'

export type RemovableAi = Exclude<Ai, 'claude'>
export const REMOVABLE: readonly RemovableAi[] = AIS.filter((x): x is RemovableAi => x !== 'claude')

export interface Removal {
  target: string
  item: ContextItem
  ai: RemovableAi
  /**
   * Where it goes: the skill's folder in the trash, or the folder of the server's copy (the library names the file when
   * it writes it, with its own clock and a free name).
   */
  to: string
  /** The other present AIs that read the same skill folder (several share ~/.agents/skills): they lose it too. */
  alsoIn: RemovableAi[]
  /** What was there when the person was asked (`whatIsThere`): another item in its place by then is not removed. */
  seen: string
}

export interface RemovalPlan {
  removals: Removal[]
  /** One line per target that cannot be removed: when there is any, nothing is removed. */
  problems: { target: string; text: string; /** Not in these AIs: the caller looks in Claude Code. */ code?: 'claude' | 'not-found' }[]
}

export interface RemovalResult {
  removal: Removal
  ok: boolean
  /** Where it went (the server's copy or the skill's folder in the trash). */
  to?: string
  error?: string
}

const safeName = (s: string) => s.replace(/[^\w.-]+/g, '-').replace(/^[.-]+/, '') || 'item'
const baseId = (id: string) => id.replace(/#\d+$/, '')
const folderOf = (i: ContextItem) => baseId(i.id).split(':').pop() || i.name

/** A free path: the same name, or with `-2`, `-3`... when it is taken. */
function freePath(path: string): string {
  if (!existsSync(path)) return path
  for (let n = 2; ; n++) if (!existsSync(`${path}-${n}`)) return `${path}-${n}`
}

/** Where a skill goes and the folder where the copy of a server goes, for the message before the question. */
function destination(ctl: ContextController, i: ContextItem, ai: RemovableAi, now: Date): string {
  const root = join(ctl.environment.home, HOME_FOLDER)
  if (i.kind === 'mcp') return join(root, REMOVED_FOLDER, ai, KIND_SEGMENT.mcp)
  return freePath(join(root, TRASH_FOLDER, `${stamp(now)}-${ai}-${safeName(folderOf(i))}`))
}

/** Which item is in that place now: a skill's folder or a server's configuration. Empty when it cannot be read. */
export function whatIsThere(ctl: ContextController, i: ContextItem): string {
  if (i.kind !== 'mcp') return folderMark(i.path)
  const config = configsOf(ctl.adapters[i.ai])(i)
  return config ? JSON.stringify(config) : ''
}
const pathKey = (p: string) => (process.platform === 'win32' ? resolve(p).toLowerCase() : resolve(p))

/**
 * Finds each target (an id `<ai>:<kind>:<name>` or a name) among the skills and servers of every AI but Claude Code, or of the
 * AI asked for. A target that is missing, ambiguous, in the library, not manageable or from Claude Code is a problem.
 */
export function planRemoval(ctl: ContextController, targets: readonly string[], { ai, now = new Date(), lang = 'pt' }: { ai?: Ai | 'all'; now?: Date; lang?: CoreLang } = {}): RemovalPlan {
  const T = textsIn(lang)
  const present = new Set(ctl.present())
  const problems: RemovalPlan['problems'] = []
  const removals: Removal[] = []
  const claudeText = (t: string) => T(`${t} é do Claude Code: use --ai claude.`, `${t} belongs to Claude Code: use --ai claude.`)
  if (ai === 'claude') return { removals, problems: targets.map((target) => ({ target, text: claudeText(target), code: 'claude' as const })) }
  const ais = ai && ai !== 'all' ? [ai as RemovableAi] : REMOVABLE.filter((x) => present.has(x))
  const all = REMOVABLE.map((x) => AI_NAME[x]).join(', ')
  if (!ais.length) return { removals, problems: [{ target: targets.join(' '), text: T(`Nenhuma destas IAs está neste computador: ${all}.`, `None of these AIs is on this computer: ${all}.`) }] }
  /** The ids; two connectors of the same name in one AI say their files, or the ids would not tell which is which. */
  const idsOf = (list: readonly ContextItem[]) => list.map((i) => (i.kind === 'mcp' && list.some((o) => o !== i && o.ai === i.ai && o.name === i.name) ? `${i.id} (${connectorFile(i, ctl.environment.home)})` : i.id)).join(', ')
  for (const x of ais) {
    if (present.has(x)) continue
    const why = lookedFor(x, ctl.folder(x))
    problems.push({ target: x, text: T(`O ${AI_NAME[x]} não está neste computador: ${why.pt}.`, `${AI_NAME[x]} is not on this computer: ${why.en}.`) })
  }
  // Every present AI is read, also when --ai asks for one: a shared skill folder belongs to one of them and is read by both.
  const everywhere = new Map(REMOVABLE.filter((x) => present.has(x)).map((x) => [x, ctl.items(x).filter((i) => i.kind === 'skill' || i.kind === 'mcp')]))
  const items = new Map(ais.filter((x) => present.has(x)).map((x) => [x, everywhere.get(x)!]))
  const claudeItems = () => (present.has('claude') ? ctl.items('claude') : [])
  const readers = (i: ContextItem) => [...everywhere].filter(([, list]) => list.some((o) => o.kind === 'skill' && pathKey(o.path) === pathKey(i.path))).map(([x]) => x)
  const seen = new Set<string>()
  for (const target of targets) {
    const t = target.trim()
    const isId = AIS.some((x) => t.toLowerCase().startsWith(`${x}:`))
    if (/^claude:/i.test(t)) {
      problems.push({ target, text: claudeText(target), code: 'claude' })
      continue
    }
    const matches = (i: ContextItem) => (isId ? baseId(i.id) === t || i.id === t : i.name.toLowerCase() === t.toLowerCase() || folderOf(i).toLowerCase() === t.toLowerCase())
    const all = [...items.values()].flat()
    // An exact id wins: the library names the second item with the same id `<id>#2`, and the first one must stay reachable.
    const exact = isId ? all.filter((i) => i.id === t) : []
    let found = exact.length ? exact : all.filter(matches)
    // The name a person installed it by: the catalog's id.
    if (!found.length && !isId) found = all.filter((i) => i.catalogId?.toLowerCase() === t.toLowerCase())
    // The same skill read from another AI's folder (Cursor also reads ~/.agents/skills) is not the one to remove.
    if (found.length > 1 && found.some((i) => i.manageable)) found = found.filter((i) => i.manageable)
    if (!found.length) {
      const inClaude = !isId && claudeItems().some(matches)
      problems.push({ target, code: inClaude ? 'claude' : 'not-found', text: inClaude ? claudeText(target) : T(`Não achei ${target} nas skills e conectores do ${ais.map((x) => AI_NAME[x]).join(' e do ')}.`, `Could not find ${target} among the skills and connectors of ${ais.map((x) => AI_NAME[x]).join(' and ')}.`) })
      continue
    }
    if (found.length > 1) {
      problems.push({ target, text: T(`${target} é mais de um item: ${idsOf(found)}. Use o id ou --ai.`, `${target} is more than one item: ${idsOf(found)}. Use the id or --ai.`) })
      continue
    }
    let item = found[0]!
    // A skill in ~/.agents/skills has one owner among the AIs present (`install --ai cursor` puts it there, and it is
    // Codex's when Codex is present): the folder is removed as the owner's, and the plan names every AI that loses it.
    if (item.kind === 'skill' && !item.manageable && !item.inLibrary) {
      const owner = [...everywhere.values()].flat().find((o) => o.ai !== item.ai && o.kind === 'skill' && o.manageable && !o.inLibrary && pathKey(o.path) === pathKey(item.path))
      if (owner) item = owner
    }
    if (seen.has(item.id)) continue
    seen.add(item.id)
    const owner = item.ai as RemovableAi
    if (item.inLibrary) problems.push({ target, text: T(`${item.id} está guardado na biblioteca: devolva antes (${MANAGER_CLI} library return ${baseId(item.id)}).`, `${item.id} is stored in the library: return it first (${MANAGER_CLI} library return ${baseId(item.id)}).`) })
    else if (!item.manageable) problems.push({ target, text: T(`${item.id} não pode ser removido${item.reason ? ` (${item.reason})` : ''}.`, `${item.id} cannot be removed${item.reason ? ` (${item.reason})` : ''}.`) })
    else {
      const alsoIn = item.kind === 'skill' ? readers(item).filter((x) => x !== owner) : []
      removals.push({ target, item, ai: owner, to: destination(ctl, item, owner, now), alsoIn, seen: whatIsThere(ctl, item) })
    }
  }
  return { removals, problems }
}

/** Removes each item of the plan, never one that took its place since. A server goes through the library's `removeConnector`; a skill moves to the trash. */
export function runRemoval(ctl: ContextController, plan: RemovalPlan, { lang = 'pt' }: { lang?: CoreLang } = {}): RemovalResult[] {
  const T = textsIn(lang)
  return plan.removals.map((removal) => {
    const { item, ai } = removal
    try {
      const now = whatIsThere(ctl, item)
      if (now && now !== removal.seen) return { removal, ok: false, error: T('mudou desde a pergunta e continua onde está. Confira e rode o comando de novo.', 'it changed since the question and stays where it is. Check it and run the command again.') }
      if (item.kind === 'mcp') return { removal, ok: true, to: ctl.removeConnector(ai, item.name, item).backup }
      // The trash name was chosen when planning; another removal in the same second may have taken it since.
      const to = freePath(removal.to)
      mkdirSync(join(ctl.environment.home, HOME_FOLDER, TRASH_FOLDER), { recursive: true })
      move(item.path, to)
      return { removal, ok: true, to }
    } catch (err) {
      return { removal, ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  })
}
