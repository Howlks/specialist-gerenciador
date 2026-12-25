// Team policy (core/team-policy.md): which catalog items and owners a project or a machine allows, forbids and requires.
// Pure: format, evaluation and the audit result. It only tightens: nothing in a policy skips a warning or a confirmation.
import { ID_RE } from './catalog.ts'
import { readSpec, runnerCalls, shellWords } from './command-runs.ts'
import { itemsRunBy } from './connector-items.ts'
import { GITHUB_REPO, githubRepoOf } from './github-repo.ts'
import { isPrivate, quoteUntrusted, type Bilingual } from './private-catalog.ts'
import { resolveDeps } from './resolve.ts'
import type { Catalog, CatalogItem } from './types.ts'

/** The project's file, at the root of its repository. */
export const PROJECT_POLICY_FILE = 'specialist-policy.json'
/** The machine's file, inside `~/.specialist-agent`. */
export const MACHINE_POLICY_FILE = 'policy.json'
export const MAX_POLICY_BYTES = 256 * 1024
const MAX_ENTRIES = 2000

const OWNER_RE = /^[a-z0-9][a-z0-9-]{0,38}$/i
/** The kinds a policy can require: the ones Claude Code's inventory can show. */
export const REQUIRED_KINDS: readonly string[] = ['skill', 'plugin', 'mod', 'mcp']

export interface PolicyList {
  items: string[]
  /** GitHub owners, in lowercase. */
  owners: string[]
}

export interface Policy {
  version: 1
  /** When present, only these come in. */
  allowed?: PolicyList
  forbidden: PolicyList
  required: string[]
}

export type PolicyScope = 'project' | 'machine'

/** One valid policy file. */
export interface PolicySource {
  scope: PolicyScope
  file: string
  policy: Policy
}

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)

/** Reads a policy file's text. Every problem comes at once; with any of them there is no policy. */
export function parsePolicy(text: string): { policy: Policy | null; problems: Bilingual[] } {
  const problems: Bilingual[] = []
  const add = (pt: string, en: string) => void problems.push({ pt, en })
  let data: unknown
  try {
    data = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text)
  } catch {
    add('não é um JSON válido', 'is not valid JSON')
    return { policy: null, problems }
  }
  if (!isObj(data)) {
    add('o arquivo não é um objeto JSON', 'the file is not a JSON object')
    return { policy: null, problems }
  }
  const keys = (o: Obj, known: readonly string[], where: string) => {
    for (const k of Object.keys(o)) if (!known.includes(k)) add(`campo desconhecido: "${where}${quoteUntrusted(k)}"`, `unknown field: "${where}${quoteUntrusted(k)}"`)
  }
  keys(data, ['version', 'allowed', 'forbidden', 'required'], '')
  if (data.version !== 1) add('"version" precisa ser 1 (uma versão maior pede um specialist-agent mais novo)', '"version" must be 1 (a higher one needs a newer specialist-agent)')

  const list = (v: unknown, where: string, re: RegExp): string[] => {
    if (v === undefined) return []
    if (!Array.isArray(v) || !v.every((x) => typeof x === 'string') || v.length > MAX_ENTRIES) {
      add(`"${where}" precisa ser uma lista de textos, com até ${MAX_ENTRIES}`, `"${where}" must be a list of texts, up to ${MAX_ENTRIES}`)
      return []
    }
    const out: string[] = []
    for (const x of v as string[]) {
      const value = re === OWNER_RE ? x.toLowerCase() : x
      if (!re.test(x)) add(`"${where}": valor inválido "${quoteUntrusted(x)}"`, `"${where}": invalid value "${quoteUntrusted(x)}"`)
      else if (out.includes(value)) add(`"${where}": "${value}" repetido`, `"${where}": "${value}" is repeated`)
      else out.push(value)
    }
    return out
  }
  const group = (name: 'allowed' | 'forbidden'): PolicyList | undefined => {
    const v = (data as Obj)[name]
    if (v === undefined) return undefined
    if (!isObj(v)) {
      add(`"${name}" precisa ser um objeto com "items" e "owners"`, `"${name}" must be an object with "items" and "owners"`)
      return undefined
    }
    keys(v, ['items', 'owners'], `${name}.`)
    return { items: list(v.items, `${name}.items`, ID_RE), owners: list(v.owners, `${name}.owners`, OWNER_RE) }
  }
  const allowed = group('allowed')
  const forbidden = group('forbidden') ?? { items: [], owners: [] }
  const required = list(data.required, 'required', ID_RE)
  for (const id of required) {
    if (forbidden.items.includes(id)) add(`"${id}" é obrigatório e proibido ao mesmo tempo`, `"${id}" is both required and forbidden`)
  }
  if (problems.length) return { policy: null, problems }
  return { policy: { version: 1, ...(allowed ? { allowed } : {}), forbidden, required }, problems }
}

type OwnedItem = Pick<CatalogItem, 'id' | 'repo' | 'i'> & { private?: unknown }

/**
 * Every GitHub owner an item comes from, in lowercase: the one of `repo`, of the address it clones (the analyzed commit is
 * fetched from it), of the plugin marketplaces and the skills its commands add and of the repositories they clone or run a
 * package from. An item listed under one owner and installed from another answers for both.
 */
export function itemOwners(m: Pick<CatalogItem, 'repo' | 'i'>): string[] {
  const out = new Set<string>()
  const add = (repo: string | null | undefined) => {
    const owner = repo?.split('/')[0]?.toLowerCase()
    if (owner) out.add(owner)
  }
  add(m.repo)
  add(githubRepoOf(m.i?.url))
  for (const c of [...(m.i?.c ?? []), ...(m.i?.all ?? [])]) {
    const source = /\b(?:plugin\s+marketplace|skills(?:@[\w.-]+)?)\s+add\s+["']?([^\s"']+)/i.exec(c)?.[1]
    if (source) add(githubRepoOf(source) ?? (/^[\w-]+\/[\w.-]+/.test(source) ? source : null))
    const w = shellWords(c)
    for (const call of runnerCalls(w)) for (const p of call.packages) add(readSpec(p).repo)
    if (w.includes('clone')) for (const x of w) add(readSpec({ eco: 'PyPI', spec: x }).repo)
  }
  return [...out]
}

export type PolicyReason = 'forbidden-item' | 'forbidden-owner' | 'not-allowed'

export interface PolicyRefusal {
  id: string
  reason: PolicyReason
  /** The owner that made it, with `forbidden-owner`. */
  owner?: string
  /** The forbidden item that this one runs, when it is not itself the one the policy names (R21). */
  runs?: string
  scope: PolicyScope
  file: string
}

/**
 * Why the policies refuse an item, or null. Each file decides on its own and one refusal is enough; forbidden beats
 * allowed. A private item is allowed only by its id: the owner it declares is the private file's own word.
 */
export function policyRefusal(m: OwnedItem, sources: readonly PolicySource[]): PolicyRefusal | null {
  const owners = itemOwners(m)
  for (const { scope, file, policy } of sources) {
    const at = { id: m.id, scope, file }
    if (policy.forbidden.items.includes(m.id)) return { ...at, reason: 'forbidden-item' }
    const owner = owners.find((o) => policy.forbidden.owners.includes(o))
    if (owner) return { ...at, reason: 'forbidden-owner', owner }
    const allowed = policy.allowed
    if (!allowed || allowed.items.includes(m.id)) continue
    if (isPrivate(m) || !owners.length || !owners.every((o) => allowed.owners.includes(o))) return { ...at, reason: 'not-allowed' }
  }
  return null
}

/** The items that come from a GitHub repository (`owner/repo`, any case), by `repo` or by the address they clone. */
export function itemsOfRepo<T extends Pick<CatalogItem, 'repo' | 'i'>>(repo: string, items: readonly T[]): T[] {
  const same = (r: string | null | undefined) => r?.toLowerCase() === repo.toLowerCase()
  return items.filter((m) => same(m.repo) || same(githubRepoOf(m.i?.url)))
}

/**
 * What the policies say of a repository, for `analyze`: the same answer `install` gives for each catalog item that comes
 * from it. With none, the repository answers by its owner, with `owner/repo` as the id.
 */
export function repoRefusals(repo: string, items: readonly CatalogItem[], sources: readonly PolicySource[]): PolicyRefusal[] {
  const from: OwnedItem[] = itemsOfRepo(repo, items)
  if (!from.length) from.push({ id: repo, repo, i: { t: 'info' } })
  return from.flatMap((m) => policyRefusal(m, sources) ?? [])
}

const itemLists = new WeakMap<object, CatalogItem[]>()

/** An item that registers what a forbidden one does, under another id: the policy is about what runs. */
function runsForbidden(m: CatalogItem, byId: Record<string, CatalogItem | undefined>, sources: readonly PolicySource[]): PolicyRefusal | null {
  if (!sources.some((s) => s.policy.forbidden.items.length)) return null
  const items = itemLists.get(byId) ?? Object.values(byId).filter((x) => x !== undefined)
  itemLists.set(byId, items)
  for (const id of itemsRunBy(m, items)) {
    const from = sources.find((s) => s.policy.forbidden.items.includes(id))
    if (from) return { id: m.id, reason: 'forbidden-item', runs: id, scope: from.scope, file: from.file }
  }
  return null
}

const forbiddenOwner = (repo: string, sources: readonly PolicySource[]) => {
  const r = policyRefusal({ id: repo, repo, i: { t: 'info' } }, sources)
  return r?.reason === 'forbidden-owner' ? r : null
}

/** A refused item of a plan; `via` is the item that pulled it in, when it is a dependency. */
export interface RefusedItem extends PolicyRefusal {
  via: string | null
}

/**
 * The refused ones of these ids. An `owner/repo` in no item is what a connector downloads from (`connectorItems`): it answers
 * only for a forbidden owner, since a list of what is allowed judges catalog items.
 */
export function refusedItems(ids: readonly string[], byId: Record<string, CatalogItem | undefined>, sources: readonly PolicySource[], why: Record<string, string> = {}): RefusedItem[] {
  if (!sources.length) return []
  return ids.flatMap((id) => {
    const m = byId[id]
    const r = m ? (policyRefusal(m, sources) ?? runsForbidden(m, byId, sources)) : GITHUB_REPO.test(id) ? forbiddenOwner(id, sources) : null
    return r ? [{ ...r, via: Object.hasOwn(why, id) ? why[id]! : null }] : []
  })
}

/**
 * The catalog the AI searches and recommends from: without the items and packs an install would refuse, also for what
 * they bring along. `byId` has every item the policies judge by, also those the catalog does not show.
 */
export function withoutRefused(cat: Catalog, byId: Record<string, CatalogItem | undefined>, sources: readonly PolicySource[]): Catalog {
  if (!sources.length) return cat
  const known = { ...Object.fromEntries(cat.items.map((m) => [m.id, m])), ...byId } as Record<string, CatalogItem>
  const installs = (ids: readonly string[]) => !refusedItems(resolveDeps(ids, known).ids, known, sources).length
  return { ...cat, items: cat.items.filter((m) => installs([m.id])), packs: cat.packs.filter((p) => installs(p.mods)) }
}

/** The reason in words, without the item and the file. */
export function refusalText(r: Pick<PolicyRefusal, 'reason' | 'owner' | 'runs'>): Bilingual {
  switch (r.reason) {
    case 'forbidden-item':
      return r.runs ? { pt: `roda o mesmo que ${r.runs}, que é proibido`, en: `it runs the same as ${r.runs}, which is forbidden` } : { pt: 'o item é proibido', en: 'the item is forbidden' }
    case 'forbidden-owner':
      return { pt: `o dono ${r.owner ?? ''} é proibido`, en: `the owner ${r.owner ?? ''} is forbidden` }
    case 'not-allowed':
      return { pt: 'não está na lista de permitidos', en: 'it is not on the allowed list' }
  }
}

/** Every required id of the policies, once each, with the file that asks for it. */
export function requiredItems(sources: readonly PolicySource[]): { id: string; scope: PolicyScope; file: string }[] {
  const out = new Map<string, { id: string; scope: PolicyScope; file: string }>()
  for (const { scope, file, policy } of sources) for (const id of policy.required) if (!out.has(id)) out.set(id, { id, scope, file })
  return [...out.values()]
}

/** The ids a policy requires, so nobody stashes or removes them. A required item another rule refuses may leave: refusal wins. */
export function heldItems(ids: readonly string[], byId: Record<string, CatalogItem | undefined>, sources: readonly PolicySource[]): { id: string; scope: PolicyScope; file: string }[] {
  return requiredItems(sources).filter(({ id }) => ids.includes(id) && !(byId[id] && policyRefusal(byId[id], sources)))
}

export interface PolicyWarning {
  /** unknown: no such id in the loaded catalog; kind: a required item whose presence cannot be checked. */
  code: 'unknown' | 'kind'
  id: string
  file: string
}

/** What a valid policy names and the loaded catalog cannot answer for. It never stops an install. */
export function policyWarnings(sources: readonly PolicySource[], byId: Record<string, CatalogItem | undefined>): PolicyWarning[] {
  return sources.flatMap(({ file, policy }) => {
    const ids = new Set([...(policy.allowed?.items ?? []), ...policy.forbidden.items, ...policy.required])
    return [...ids].flatMap((id): PolicyWarning[] => {
      const m = byId[id]
      if (!m) return [{ code: 'unknown', id, file }]
      return policy.required.includes(id) && !REQUIRED_KINDS.includes(m.kind) ? [{ code: 'kind', id, file }] : []
    })
  })
}

/** One policy file as the audit shows it. */
export interface PolicyFileAudit {
  scope: PolicyScope
  file: string
  sha256: string | null
  valid: boolean
  problems: Bilingual[]
}

/** The audit output (`policy --json`, `project --check --json`). It has no date, so equal inputs give equal files. */
export interface PolicyAudit {
  version: 1
  /** machine: against what is installed; manifest: against the project's `specialist.json`. */
  subject: 'machine' | 'manifest'
  ok: boolean
  policies: PolicyFileAudit[]
  /** Required and refused by the other file, or by its owner. */
  conflicts: RefusedItem[]
  missing: string[]
  /** Required, installed and switched off or in the library (only `machine`). */
  disabled: string[]
  /** Installed (`machine`) or listed (`manifest`) and refused. */
  refused: RefusedItem[]
  warnings: PolicyWarning[]
  /** Installed items with no link to the catalog: the policy cannot judge them. */
  outsideCatalog: number
}

/** What the audit compares: catalog ids present, and the ones of them that are switched off. */
export interface PolicySubject {
  kind: PolicyAudit['subject']
  /** Ids to judge against the forbidden and allowed lists (a manifest passes its dependencies too, with `why`). */
  present: readonly string[]
  /** Ids that satisfy a required item; `present` when absent. */
  satisfied?: readonly string[]
  disabled?: readonly string[]
  outsideCatalog?: number
  why?: Record<string, string>
}

export function auditPolicy(files: readonly PolicyFileAudit[], sources: readonly PolicySource[], byId: Record<string, CatalogItem | undefined>, subject: PolicySubject): PolicyAudit {
  const required = requiredItems(sources).map((r) => r.id)
  const have = new Set(subject.satisfied ?? subject.present)
  const off = new Set(subject.disabled ?? [])
  const conflicts = refusedItems(required, byId, sources)
  const missing = required.filter((id) => !have.has(id))
  const disabled = required.filter((id) => have.has(id) && off.has(id))
  const refused = refusedItems([...new Set(subject.present)], byId, sources, subject.why)
  return {
    version: 1,
    subject: subject.kind,
    ok: files.every((f) => f.valid) && !conflicts.length && !missing.length && !disabled.length && !refused.length,
    policies: [...files],
    conflicts,
    missing,
    disabled,
    refused,
    warnings: policyWarnings(sources, byId),
    outsideCatalog: subject.outsideCatalog ?? 0,
  }
}
