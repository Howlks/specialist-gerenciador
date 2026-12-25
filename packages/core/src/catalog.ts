// Catalog: validation, default fields, index and search helpers. Runs in the browser and in Node.
import { NoAnswerError, askAgain, type Get } from './ask-again.ts'
import { connectorToolsProblems } from './connector-tools.ts'
import { createScorer } from './filters.ts'
import { textsIn, type CoreLang } from './lang.ts'
import { clearNewerMarks, hasNewerType, setNewerAside } from './newer-types.ts'
import { COMMIT_RE, unpinnedWords } from './pinning.ts'
import { norm } from './text.ts'
import type { AdvancedFields, Environment, Catalog, CatalogIndex, CatalogItem, InstallSpec, InstallType, McpServerConfig, Pack } from './types.ts'

export const SUPPORTED_VERSION = 1
export const INSTALL_TYPES: readonly InstallType[] = ['cmd', 'one', 'open', 'info', 'pip', 'repo', 'skilldir', 'agentfile', 'rulefile']
export const ENV_ORDER = ['chat', 'ccweb', 'ccpc', 'app'] as const
const CLAUDE_ENVS = ['chat', 'ccweb', 'ccpc']
const DAY_MS = 24 * 60 * 60 * 1000
export const MAX_CATALOG_BYTES = 5 * 1024 * 1024

export const ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/
/** The start of a setup code (`codes.ts`): an item or pack id with it would be read as a code, never as the id. */
export const CODE_PREFIX_RE = /^(sa|sap|pac|plug)-/i
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/
const DIR_RE = /^[A-Za-z0-9._-]+$/

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string')
const optStr = (v: unknown) => v == null || typeof v === 'string'
const safeDir = (d: unknown) => typeof d === 'string' && DIR_RE.test(d) && d !== '.' && d !== '..'
const isUrl = (v: unknown, protocols: string[]) => {
  try {
    return protocols.includes(new URL(String(v)).protocol)
  } catch {
    return false
  }
}

/** Origin (scheme + domain) of an https address; null if it is not https. */
const httpsOrigin = (site: unknown): string | null => {
  try {
    const u = new URL(String(site))
    return u.protocol === 'https:' ? u.origin : null
  } catch {
    return null
  }
}

const AGENT_PATH_RE = /^[A-Za-z0-9._/-]+\.md$/
export const MAX_AGENT_FILES = 20

/** The `agents` list of an `agentfile` item (core/agents-in-catalog.md R1). '' when it is fine. */
export function agentFilesProblem(list: unknown, lang: CoreLang = 'pt'): string {
  const T = textsIn(lang)
  if (!Array.isArray(list) || !list.length || list.length > MAX_AGENT_FILES) return T(`"i.agents" precisa ter de 1 a ${MAX_AGENT_FILES} agentes`, `"i.agents" must have 1 to ${MAX_AGENT_FILES} agents`)
  const seen = new Set<string>()
  for (const a of list) {
    if (!isObj(a) || Object.keys(a).some((k) => !['file', 'name', 'tools', 'model'].includes(k))) return T('cada agente é { file, name, tools?, model? }', 'each agent is { file, name, tools?, model? }')
    if (typeof a.file !== 'string' || !AGENT_PATH_RE.test(a.file) || a.file.split('/').some((s) => s === '' || s === '.' || s === '..')) return T(`caminho de agente inválido ("${String(a.file)}")`, `invalid agent path ("${String(a.file)}")`)
    if (typeof a.name !== 'string' || !a.name.trim()) return T(`falta o nome do agente ${a.file}`, `the name of the agent ${a.file} is missing`)
    if (a.tools !== undefined && !(isStrArr(a.tools) && a.tools.length)) return T(`"tools" inválido em ${a.file}`, `invalid "tools" in ${a.file}`)
    if (a.model !== undefined && (typeof a.model !== 'string' || !a.model.trim())) return T(`"model" inválido em ${a.file}`, `invalid "model" in ${a.file}`)
    const base = a.file.split('/').pop()!.toLowerCase()
    if (seen.has(base)) return T(`dois agentes com o mesmo nome de arquivo ("${base}")`, `two agents with the same file name ("${base}")`)
    seen.add(base)
  }
  return ''
}

const RULE_PATH_RE = /^[A-Za-z0-9._/-]{1,200}\.(?:md|mdc)$/

/** The `rulefile` install (core/rules-in-catalog.md R1): the file, its commit and its hash, and nothing else. '' when it is fine. */
export function ruleFileProblem(i: Obj, lang: CoreLang = 'pt'): string {
  const T = textsIn(lang)
  if (Object.keys(i).some((k) => !['t', 'file', 'commit', 'sha256'].includes(k))) return T('uma regra é { t, file, commit, sha256 }', 'a rule is { t, file, commit, sha256 }')
  if (typeof i.file !== 'string' || !RULE_PATH_RE.test(i.file) || i.file.split('/').some((s) => s === '' || s === '.' || s === '..')) return T(`caminho de regra inválido ("${String(i.file)}")`, `invalid rule path ("${String(i.file)}")`)
  if (typeof i.commit !== 'string' || !COMMIT_RE.test(i.commit)) return T('"i.commit" precisa ser um commit de 40 letras hexadecimais minúsculas', '"i.commit" must be a 40 lowercase hex commit')
  if (typeof i.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(i.sha256)) return T('"i.sha256" precisa ter 64 letras hexadecimais minúsculas', '"i.sha256" must be 64 lowercase hex')
  return ''
}

/** The kind `rule` installs only as a `rulefile`, and a `rulefile` is always a `rule`. '' when it is fine. */
export const ruleKindProblem = (m: Obj, lang: CoreLang = 'pt'): string =>
  (m.kind === 'rule') === (isObj(m.i) && m.i.t === 'rulefile') ? '' : textsIn(lang)('o tipo "rule" e a instalação "rulefile" andam juntos', 'the kind "rule" and the install "rulefile" go together')

function checkInstall(i: unknown, lang: CoreLang): string {
  const T = textsIn(lang)
  if (!isObj(i)) return T('falta o jeito de instalar ("i")', 'the way to install ("i") is missing')
  if (!INSTALL_TYPES.includes(i.t as InstallType)) return T(`jeito de instalar desconhecido ("${String(i.t)}")`, `unknown way to install ("${String(i.t)}")`)
  switch (i.t) {
    case 'cmd':
      return Array.isArray(i.c) && i.c.length && i.c.every((x) => typeof x === 'string' && x.trim()) ? '' : T('comandos inválidos', 'invalid commands')
    case 'one':
      return optStr(i.win) && optStr(i.mac) ? '' : T('comandos inválidos', 'invalid commands')
    case 'open':
      return [i.win, i.mac].every((u) => !u || isUrl(u, ['https:', 'http:'])) && optStr(i.msg) ? '' : T('endereço inválido', 'invalid address')
    case 'info':
      return typeof i.msg === 'string' && i.msg.trim() ? '' : T('falta a mensagem', 'the message is missing')
    case 'pip':
      return safeDir(i.dir) && typeof i.pkgs === 'string' && i.pkgs.trim() ? '' : T('pasta ou pacotes inválidos', 'invalid folder or packages')
    case 'repo':
      return isUrl(i.url, ['https:']) && safeDir(i.dir) && (i.all == null || isStrArr(i.all)) ? '' : T('repositório ou pasta inválidos', 'invalid repository or folder')
    case 'skilldir':
      return isUrl(i.url, ['https:']) && safeDir(i.dir) ? '' : T('repositório ou pasta inválidos', 'invalid repository or folder')
    case 'agentfile':
      return isUrl(i.url, ['https:']) && safeDir(i.dir) ? agentFilesProblem(i.agents, lang) : T('repositório ou pasta inválidos', 'invalid repository or folder')
    case 'rulefile':
      return ruleFileProblem(i, lang)
    default:
      return ''
  }
}

/** The name the house plugin and the generated marketplace use (site/install-with-ai.md R7): no catalog plugin takes it. */
export const HOUSE_PLUGIN = 'specialist-agent'
const PLUGIN_NAME_RE = /^[a-z0-9][a-z0-9-]*$/
const PLUGIN_FOLDER_RE = /^[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*$/

/**
 * The optional item field `plugin`, `{ name, folder }` (site/install-with-ai.md R7): the `name` of the plugin's
 * `.claude-plugin/plugin.json` and the plugin root relative to the repository root (`''` is the root). '' when it is
 * fine; the repeated name is checked across the catalog by `pluginProblems`.
 */
export function pluginProblem(p: unknown): string {
  if (!isObj(p) || Object.keys(p).some((k) => k !== 'name' && k !== 'folder')) return '"plugin" must be { name, folder }'
  if (typeof p.name !== 'string' || !PLUGIN_NAME_RE.test(p.name) || p.name === HOUSE_PLUGIN) return `"plugin.name" must match ${PLUGIN_NAME_RE.source} and not be "${HOUSE_PLUGIN}"`
  const folder = p.folder
  if (typeof folder !== 'string' || (folder !== '' && (!PLUGIN_FOLDER_RE.test(folder) || folder.split('/').some((s) => s === '.' || s === '..')))) {
    return '"plugin.folder" must be "" or a relative folder, with "/", without "..", "\\" or a leading "/"'
  }
  return ''
}

/** Every `plugin` problem of a list of items, the repeated `plugin.name` included; `where` names the item. */
export function pluginProblems(items: readonly unknown[], where: (m: Obj, n: number) => string): string[] {
  const e: string[] = []
  const names = new Set<string>()
  items.forEach((m, n) => {
    if (!isObj(m) || m.plugin === undefined) return
    const problem = pluginProblem(m.plugin)
    if (problem) return void e.push(`${where(m, n)}: ${problem}`)
    const name = String((m.plugin as Obj).name)
    if (names.has(name)) e.push(`${where(m, n)}: "plugin.name" "${name}" is repeated in the catalog`)
    names.add(name)
  })
  return e
}

/** A program name, never a path or a shell line: the link carries it to another computer. */
const MCP_COMMAND_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/
const MCP_SHAPE = '"mcp" must be { command, args } or { url }, with no other key'

/**
 * The optional `mcp` item field (site/install-with-ai.md R12): `{ command, args }` or `{ url }` (https, no user or
 * password), with no other key, so no environment value goes into a link. A package that npx, bunx, pnpm dlx or uvx
 * downloads needs an exact version (`unpinnedWords`). '' when it is fine.
 */
export function mcpProblem(f: unknown): string {
  if (!isObj(f)) return MCP_SHAPE
  const keys = Object.keys(f).sort().join(',')
  if (keys === 'url') {
    try {
      const u = new URL(String(f.url))
      if (typeof f.url === 'string' && u.protocol === 'https:' && !u.username && !u.password) return ''
    } catch {
      // falls to the message below
    }
    return '"mcp.url" must be an https address, with no user or password'
  }
  if (keys !== 'args,command') return MCP_SHAPE
  if (typeof f.command !== 'string' || !MCP_COMMAND_RE.test(f.command)) return '"mcp.command" must be a program name, not a path'
  if (!Array.isArray(f.args) || !f.args.every((a) => typeof a === 'string' && a !== '')) return '"mcp.args" must be a list of texts'
  const loose = unpinnedWords([f.command, ...f.args])
  return loose.length ? `"mcp" runs ${loose.map((u) => `${u.runner} ${u.pkg || '(no package)'}`).join(', ')} without an exact version` : ''
}

/** The `mcp` field as a link carries it, only its own keys; null when it is missing or `mcpProblem` refuses it. */
export function readMcpField(f: unknown): McpServerConfig | null {
  if (f === undefined || mcpProblem(f)) return null
  const v = f as Obj
  return 'url' in v ? { url: String(v.url) } : { command: String(v.command), args: [...(v.args as string[])] }
}

/** Every `mcp` problem of a list of items: only an `mcp` item has the field. `where` names the item. */
export function mcpProblems(items: readonly unknown[], where: (m: Obj, n: number) => string): string[] {
  const e: string[] = []
  items.forEach((m, n) => {
    if (!isObj(m) || m.mcp === undefined) return
    const problem = m.kind === 'mcp' ? mcpProblem(m.mcp) : '"mcp" is only for kind "mcp"'
    if (problem) e.push(`${where(m, n)}: ${problem}`)
  })
  return e
}

/** The kinds whose repository holds skill folders. */
const SKILL_FOLDER_KINDS: readonly string[] = ['skill', 'plugin']
const SKILLS_PATH = '"skills" must be a list of relative folders, with "/", without "." or "..", "\\" or a leading "/"'

/** The last segment of a folder path: the name of the skill and of its `.zip` (site/install-with-ai.md R15). */
export const lastSegment = (folder: string) => folder.slice(folder.lastIndexOf('/') + 1)

/**
 * The optional `skills` item field (site/install-with-ai.md R14): the repository folders that hold a `SKILL.md`,
 * relative to the root. Only on `skill` and `plugin` items; a non-empty list with no path repeated and no two paths
 * with the same last segment, since that segment names the `.zip`. '' when it is fine.
 */
export function skillsProblem(kind: unknown, f: unknown): string {
  if (!SKILL_FOLDER_KINDS.includes(String(kind))) return '"skills" is only for kind "skill" or "plugin"'
  if (!Array.isArray(f) || !f.length) return SKILLS_PATH
  const names = new Set<string>()
  for (const p of f) {
    if (typeof p !== 'string' || !PLUGIN_FOLDER_RE.test(p) || p.split('/').some((s) => s === '.' || s === '..')) return SKILLS_PATH
    if (names.has(lastSegment(p))) return `"skills" repeats the folder name "${lastSegment(p)}"`
    names.add(lastSegment(p))
  }
  return ''
}

/** Every `skills` problem of a list of items. `where` names the item. */
export function skillsProblems(items: readonly unknown[], where: (m: Obj, n: number) => string): string[] {
  const e: string[] = []
  items.forEach((m, n) => {
    if (!isObj(m) || m.skills === undefined) return
    const problem = skillsProblem(m.kind, m.skills)
    if (problem) e.push(`${where(m, n)}: ${problem}`)
  })
  return e
}

/** Every `equivalents` problem of a list of items: other items of the catalog, each once (manager/system-tips.md R18). */
export function equivalentsProblems(items: readonly unknown[], where: (m: Obj, n: number) => string): string[] {
  const ids = new Set(items.map((m) => (isObj(m) ? m.id : undefined)))
  const e: string[] = []
  items.forEach((m, n) => {
    if (!isObj(m) || m.equivalents === undefined) return
    const f = m.equivalents
    if (!Array.isArray(f) || !f.length || !f.every((x) => typeof x === 'string')) e.push(`${where(m, n)}: "equivalents" must be a non-empty list of item ids`)
    else if (new Set(f).size !== f.length) e.push(`${where(m, n)}: "equivalents" repeats an id`)
    else for (const x of f) if (x === m.id || !ids.has(x)) e.push(`${where(m, n)}: "equivalents" has "${x}", which is not another item of the catalog`)
  })
  return e
}

/** Checks the catalog format. Returns the list of problems (empty = all good). */
/**
 * `checkFuture`: rejects an update date in the future (use only on a downloaded or cached catalog, never on the bundled one).
 * `newerTypes`: an install type this version does not know is not a problem (R24); every other check still applies to the item.
 */
export function validateCatalog(cat: unknown, { checkFuture = false, newerTypes = false, lang = 'pt' }: { checkFuture?: boolean; newerTypes?: boolean; lang?: CoreLang } = {}): string[] {
  const T = textsIn(lang)
  const e: string[] = []
  if (!isObj(cat)) return [T('o arquivo não é um objeto JSON', 'the file is not a JSON object')]
  if (typeof cat.version !== 'number') e.push(T('falta o campo "version"', 'the "version" field is missing'))
  else if (cat.version > SUPPORTED_VERSION) e.push(T(`o catálogo é da versão ${cat.version} e este programa entende até a ${SUPPORTED_VERSION}. Atualize o specialist-agent.`, `the catalog is version ${cat.version} and this program reads up to ${SUPPORTED_VERSION}. Update specialist-agent.`))
  for (const k of ['categories', 'kinds', 'environments', 'prerequisites']) if (!isObj(cat[k])) e.push(T(`falta o campo "${k}"`, `the "${k}" field is missing`))
  if (cat.starThreshold != null && typeof cat.starThreshold !== 'number') e.push(T('"starThreshold" precisa ser um número', '"starThreshold" must be a number'))
  if (cat.site != null && !isUrl(cat.site, ['https:'])) e.push(T('"site" precisa ser um endereço https', '"site" must be an https address'))
  if (cat.updatedAt != null) {
    const t = typeof cat.updatedAt === 'string' ? Date.parse(cat.updatedAt) : NaN
    if (Number.isNaN(t)) e.push(T('"updatedAt" não é uma data válida', '"updatedAt" is not a valid date'))
    else if (checkFuture && t > Date.now() + DAY_MS) e.push(T('"updatedAt" está no futuro', '"updatedAt" is in the future'))
  }
  if (!Array.isArray(cat.items) || !cat.items.length) e.push(T('falta a lista "items"', 'the "items" list is missing'))
  if (!Array.isArray(cat.packs)) e.push(T('falta a lista "packs"', 'the "packs" list is missing'))
  if (e.length) return e
  const kinds = cat.kinds as Obj
  const environments = cat.environments as Obj
  const items = cat.items as unknown[]

  const ids = new Set<string>()
  items.forEach((m, n) => {
    const where = `item ${n + 1}${isObj(m) && typeof m.id === 'string' ? ` (${m.id})` : ''}`
    if (!isObj(m)) return void e.push(T(`${where}: não é um objeto`, `${where}: not an object`))
    if (typeof m.id !== 'string' || !ID_RE.test(m.id)) e.push(T(`${where}: id inválido`, `${where}: invalid id`))
    else if (CODE_PREFIX_RE.test(m.id)) e.push(T(`${where}: id começa como um código de setup ou de perfil (sa-, sap-, pac-, plug-) / id starts like a setup or profile code`, `${where}: id starts like a setup or profile code (sa-, sap-, pac-, plug-)`))
    else if (ids.has(m.id)) e.push(T(`${where}: id repetido`, `${where}: repeated id`))
    else ids.add(m.id)
    if (typeof m.name !== 'string' || !m.name.trim()) e.push(T(`${where}: falta o nome`, `${where}: the name is missing`))
    if (typeof m.repo !== 'string' || !REPO_RE.test(m.repo)) e.push(T(`${where}: repositório inválido`, `${where}: invalid repository`))
    if (typeof m.kind !== 'string' || !(m.kind in kinds)) e.push(T(`${where}: tipo desconhecido`, `${where}: unknown kind`))
    if (!isStrArr(m.env) || !m.env.length || m.env.some((x) => !(x in environments))) e.push(T(`${where}: "env" inválido`, `${where}: invalid "env"`))
    for (const k of ['deps', 'need', 'cats']) if (m[k] !== undefined && !isStrArr(m[k])) e.push(T(`${where}: "${k}" precisa ser uma lista`, `${where}: "${k}" must be a list`))
    for (const k of ['os', 'req', 'gh']) if (m[k] !== undefined && !isObj(m[k])) e.push(T(`${where}: "${k}" inválido`, `${where}: invalid "${k}"`))
    // `newer`: already set aside by an earlier reading (the private catalog is checked next to it).
    const err = m.newer === true || (newerTypes && hasNewerType(m)) ? '' : checkInstall(m.i, lang) || ruleKindProblem(m, lang)
    if (err) e.push(`${where}: ${err}`)
    // The released commit becomes a git argument (security-phase-2 R16): only a full commit, never a flag.
    if (isObj(m.security) && m.security.commit !== undefined && !(typeof m.security.commit === 'string' && COMMIT_RE.test(m.security.commit))) e.push(T(`${where}: "security.commit" precisa ser um commit de 40 letras hexadecimais minúsculas / must be a 40 lowercase hex commit`, `${where}: "security.commit" must be a 40 lowercase hex commit`))
    // These come as "pt / en".
    e.push(...connectorToolsProblems(m, where, checkFuture ? Date.now() : null).map((p) => (lang === 'en' && p.includes(' / ') ? `${where}: ${p.slice(p.lastIndexOf(' / ') + 3)}` : p)))
  })
  e.push(...pluginProblems(items, (m, n) => `item ${n + 1}${typeof m.id === 'string' ? ` (${m.id})` : ''}`))
  e.push(...mcpProblems(items, (m, n) => `item ${n + 1}${typeof m.id === 'string' ? ` (${m.id})` : ''}`))
  e.push(...equivalentsProblems(items, (m, n) => `item ${n + 1}${typeof m.id === 'string' ? ` (${m.id})` : ''}`))
  e.push(...skillsProblems(items, (m, n) => `item ${n + 1}${typeof m.id === 'string' ? ` (${m.id})` : ''}`))
  for (const m of items) {
    if (!isObj(m)) continue
    for (const d of isStrArr(m.deps) ? m.deps : []) if (!ids.has(d)) e.push(T(`${String(m.id)}: depende de "${d}", que não está no catálogo`, `${String(m.id)}: depends on "${d}", which is not in the catalog`))
    if (isObj(m.req) && m.req.from && !ids.has(String(m.req.from))) e.push(T(`${String(m.id)}: "req.from" aponta para um item que não existe`, `${String(m.id)}: "req.from" points to an item that does not exist`))
  }
  const packIds = new Set<string>()
  ;(cat.packs as unknown[]).forEach((p, n) => {
    const where = `combo ${n + 1}${isObj(p) && typeof p.id === 'string' ? ` (${p.id})` : ''}`
    if (!isObj(p)) return void e.push(T(`${where}: não é um objeto`, `${where}: not an object`))
    if (typeof p.id !== 'string' || !ID_RE.test(p.id) || packIds.has(p.id)) e.push(T(`${where}: id inválido ou repetido`, `${where}: invalid or repeated id`))
    else if (CODE_PREFIX_RE.test(p.id)) e.push(T(`${where}: id começa como um código de setup ou de perfil (sa-, sap-, pac-, plug-) / id starts like a setup or profile code`, `${where}: id starts like a setup or profile code (sa-, sap-, pac-, plug-)`))
    else packIds.add(p.id)
    if (typeof p.name !== 'string' || !p.name.trim()) e.push(T(`${where}: falta o nome`, `${where}: the name is missing`))
    if (!isStrArr(p.mods) || !p.mods.length || p.mods.some((id) => !ids.has(id))) e.push(T(`${where}: lista de itens inválida`, `${where}: invalid list of items`))
    if (p.theme !== undefined && isObj(cat.themes) && !(String(p.theme) in cat.themes)) e.push(T(`${where}: tema desconhecido`, `${where}: unknown theme`))
    // A reference setup's link reaches the screen (reference-setups R5): a downloaded catalog never brings another scheme.
    if (p.source !== undefined && !(isObj(p.source) && isUrl(p.source.url, ['https:']))) e.push(T(`${where}: "source" precisa ser um objeto com "url" https / "source" must be an object with an https "url"`, `${where}: "source" must be an object with an https "url"`))
  })
  return e
}

/** Fills in optional fields so the rest of the program does not need to check. Mutates the given object. */
export function normalizeCatalog(cat: Catalog): Catalog {
  if (typeof cat.starThreshold !== 'number') cat.starThreshold = 500
  for (const m of cat.items) {
    // Before filling in, the optional fields may be missing from the JSON.
    const raw = m as Partial<CatalogItem>
    m.os = { win: 1, mac: 1, linux: 1, ...((raw.os || {}) as Partial<CatalogItem['os']>) }
    m.deps = raw.deps || []
    m.need = raw.need || []
    m.cats = raw.cats || []
    m.req = raw.req || {}
    m.gh = { stars: 0, contributors: 0, funding: false, license: null, push: null, created: null, archived: false, ...((raw.gh || {}) as Partial<CatalogItem['gh']>) }
  }
  return cat
}

export class CatalogError extends Error {
  readonly details: string[]
  /** `hash`: the catalog downloaded fine but could not be checked against the site feed (R23); `noAnswer`: the server did not answer in any of the tries. */
  readonly code?: 'hash' | 'noAnswer'
  constructor(message: string, details: string[] = [], code?: 'hash' | 'noAnswer') {
    super(message)
    this.name = 'CatalogError'
    this.details = details
    if (code) this.code = code
  }
}

/**
 * `known` (null when there is none) is the catalog the app already has. With it, an item of an install type this version
 * does not know leaves the lists instead of refusing the whole catalog (R24). Without it the reading is strict: the
 * bundled catalog and the build.
 */
export function parseCatalogText(text: string, source: string, { known, ...opts }: { checkFuture?: boolean; known?: Catalog | null; lang?: CoreLang } = {}): Catalog {
  const T = textsIn(opts.lang ?? 'pt')
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new CatalogError(T(`${source} não é um JSON válido`, `${source} is not valid JSON`))
  }
  clearNewerMarks(data)
  const newerTypes = known !== undefined
  const errs = validateCatalog(data, { ...opts, newerTypes })
  if (!errs.length && newerTypes && (data as Catalog).items.every(hasNewerType)) errs.push(T('nenhum item do catálogo funciona nesta versão. Atualize o specialist-agent.', 'no catalog item works in this version. Update specialist-agent.'))
  if (errs.length) throw new CatalogError(T(`${source} tem problemas`, `${source} has problems`), errs)
  const cat = normalizeCatalog(data as Catalog)
  return newerTypes ? setNewerAside(cat, known) : cat
}

/** Address of the updated catalog: the one in the SPECIALIST_CATALOG_URL variable or the one on the catalog site. */
export function catalogUrl(cat: Pick<Catalog, 'site'> | null | undefined, env: Record<string, string | undefined> = {}): string | null {
  const fromEnv = (env.SPECIALIST_CATALOG_URL || '').trim()
  if (fromEnv) return fromEnv
  if (cat && typeof cat.site === 'string' && cat.site.trim()) return cat.site.trim().replace(/\/+$/, '') + '/catalog.json'
  return null
}

/** The site feed next to the catalog: `<site>/app.json`, whose `catalog.sha256` checks a downloaded catalog (R23). */
export function feedUrl(cat: Pick<Catalog, 'site'> | null | undefined): string | null {
  if (cat && typeof cat.site === 'string' && cat.site.trim()) return cat.site.trim().replace(/\/+$/, '') + '/app.json'
  return null
}

/** sha256 of the UTF-8 bytes of a text, in lowercase hex. Web Crypto, so it also runs in the browser. */
export async function sha256Hex(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** How many redirects `downloadCatalog` follows, each one checked before the request. */
export const MAX_CATALOG_REDIRECTS = 3

/** Size limit of the site feed downloaded to check the catalog (R23). */
export const MAX_FEED_BYTES = 1024 * 1024

const tooBig = (lang: CoreLang) => new CatalogError(textsIn(lang)('o arquivo baixado é grande demais / the downloaded file is too large', 'the downloaded file is too large'))

/**
 * Reads the body counting bytes, and stops as soon as it goes past `maxBytes` (the catalog's limit by default; the
 * manager's community download passes its own).
 */
export async function readLimited(res: Response, maxBytes: number = MAX_CATALOG_BYTES, lang: CoreLang = 'pt'): Promise<string> {
  const declared = Number(res.headers?.get?.('content-length'))
  if (declared > maxBytes) throw tooBig(lang)
  const body = res.body
  if (!body || typeof body.getReader !== 'function') {
    const text = await res.text()
    if (new TextEncoder().encode(text).length > maxBytes) throw tooBig(lang)
    return text
  }
  const reader = body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined)
      throw tooBig(lang)
    }
    chunks.push(value)
  }
  const all = new Uint8Array(total)
  let at = 0
  for (const c of chunks) {
    all.set(c, at)
    at += c.byteLength
  }
  return new TextDecoder().decode(all)
}

/**
 * GET over https only, asked again from the first address when the server had a hiccup (core/download-retry.md).
 * Follows each redirect by hand, checking the new address before any request goes to it, and returns the body read up to
 * `maxBytes`. `what` names the file in the messages ("o catálogo", "o app.json").
 */
async function getHttps(url: string, what: string, fetchImpl: typeof fetch, timeoutMs: number, maxBytes: number, lang: CoreLang): Promise<string> {
  const T = textsIn(lang)
  let first: URL
  try {
    first = new URL(url)
  } catch {
    throw new CatalogError(T(`endereço inválido: ${url}`, `invalid address: ${url}`))
  }
  if (first.protocol !== 'https:') throw new CatalogError(T(`${what} só pode ser baixado por https`, `${what} can only be downloaded over https`))
  if (typeof fetchImpl !== 'function') throw new CatalogError(T('este Node não consegue baixar arquivos; use o Node 18 ou mais novo', 'this Node cannot download files; use Node 18 or newer'))
  try {
    return await askAgain((get) => getOnce(first, get, maxBytes, lang), { fetch: fetchImpl as Get, tryMs: timeoutMs, totalMs: 2 * timeoutMs })
  } catch (err) {
    if (err instanceof NoAnswerError) throw new CatalogError(T(`o servidor não respondeu (${err.message}); basta tentar de novo mais tarde`, `the server did not answer (${err.message}); trying again later is enough`), [], 'noAnswer')
    if (err instanceof CatalogError) throw err
    const why = err instanceof Error && err.message ? err.message : ''
    throw new CatalogError(T(`não consegui conectar (${why || 'erro de rede'})`, `could not connect (${why || 'network error'})`))
  }
}

/** One try of `getHttps`, with all of its checks. */
async function getOnce(first: URL, get: Get, maxBytes: number, lang: CoreLang): Promise<string> {
  const T = textsIn(lang)
  let u = first
  let res: Response
  // Follows the redirects by hand: each new address must be https before any request goes to it.
  for (let hop = 0; ; hop++) {
    res = await get(u.href, { redirect: 'manual', headers: { accept: 'application/json' } })
    // A browser hides the address of a manual redirect: it cannot be checked, so it is refused.
    if (res.type === 'opaqueredirect' || res.status === 0) throw new CatalogError(T('o endereço redirecionou para um lugar que não dá para conferir / the address redirected somewhere that cannot be checked', 'the address redirected somewhere that cannot be checked'))
    if (res.status < 300 || res.status > 399 || res.status === 304) break
    const location = res.headers?.get?.('location')
    if (!location) throw new CatalogError(T('o endereço redirecionou sem dizer para onde / the address redirected without a location', 'the address redirected without a location'))
    if (hop >= MAX_CATALOG_REDIRECTS) throw new CatalogError(T('redirecionamentos demais / too many redirects', 'too many redirects'))
    let next: URL
    try {
      next = new URL(location, u)
    } catch {
      throw new CatalogError(T('o endereço redirecionou para um endereço inválido / the address redirected to an invalid address', 'the address redirected to an invalid address'))
    }
    if (next.protocol !== 'https:') throw new CatalogError(T('o endereço redirecionou para fora do https', 'the address redirected away from https'))
    u = next
  }
  if (!res.ok) throw new CatalogError(T(`o servidor respondeu ${res.status}`, `the server answered ${res.status}`))
  // A fetch that follows redirects on its own (ignoring `redirect: 'manual'`) still cannot land on http.
  if (res.url && !res.url.startsWith('https:')) throw new CatalogError(T('o endereço redirecionou para fora do https', 'the address redirected away from https'))
  return readLimited(res, maxBytes, lang)
}

/**
 * Downloads a new catalog, only over https, and checks the format before using it. With `feedUrl` (the site's
 * `app.json`), also downloads that feed and keeps the catalog only when its text has the feed's `catalog.sha256` (R23).
 * `known` is the catalog in use (`parseCatalogText`).
 */
export async function downloadCatalog(
  url: string,
  { fetchImpl = globalThis.fetch, timeoutMs = 15000, expectedSite, feedUrl, known = null, lang = 'pt' }: { fetchImpl?: typeof fetch; timeoutMs?: number; expectedSite?: string; feedUrl?: string; known?: Catalog | null; lang?: CoreLang } = {},
): Promise<{ catalog: Catalog; text: string }> {
  const T = textsIn(lang)
  const text = await getHttps(url, T('o catálogo', 'the catalog'), fetchImpl, timeoutMs, MAX_CATALOG_BYTES, lang)
  const catalog = parseCatalogText(text, T('o catálogo baixado', 'the downloaded catalog'), { checkFuture: true, known, lang })
  // A catalog that points to another site cannot change where the next ones come from.
  if (expectedSite && httpsOrigin(catalog.site) !== httpsOrigin(expectedSite)) throw new CatalogError(T('o catálogo baixado aponta para outro site', 'the downloaded catalog points to another site'))
  if (feedUrl !== undefined) await checkCatalogFeed(text, feedUrl, { fetchImpl, timeoutMs, lang })
  return { catalog, text }
}

/**
 * R23: the sha256 of the catalog text must be the `catalog.sha256` of the site feed at `url`; anything else is a `hash`
 * error. `downloadCatalog` calls it with `feedUrl`; the agent calls it itself, only for a catalog newer than its own.
 */
export async function checkCatalogFeed(
  text: string,
  url: string,
  { fetchImpl = globalThis.fetch, timeoutMs = 15000, lang = 'pt' }: { fetchImpl?: typeof fetch; timeoutMs?: number; lang?: CoreLang } = {},
): Promise<void> {
  const T = textsIn(lang)
  let feedText: string
  try {
    feedText = await getHttps(url, T('o app.json', 'app.json'), fetchImpl, timeoutMs, MAX_FEED_BYTES, lang)
  } catch (err) {
    const why = err instanceof Error && err.message ? err.message : T('erro de rede', 'network error')
    throw new CatalogError(T(`não consegui conferir o catálogo com o app.json do site (${why}) / could not check the catalog against the site app.json`, `could not check the catalog against the site's app.json (${why})`), [], 'hash')
  }
  let expected: unknown
  try {
    expected = (JSON.parse(feedText) as { catalog?: { sha256?: unknown } } | null)?.catalog?.sha256
  } catch {
    expected = undefined
  }
  if (typeof expected !== 'string' || !/^[0-9a-f]{64}$/.test(expected)) {
    throw new CatalogError(T('o app.json do site não traz o sha256 do catálogo / the site app.json does not carry the catalog sha256', 'the site app.json does not carry the catalog sha256'), [], 'hash')
  }
  if ((await sha256Hex(text)) !== expected) {
    throw new CatalogError(T('o catálogo baixado não bate com o sha256 do app.json do site / the downloaded catalog does not match the sha256 in the site app.json', 'the downloaded catalog does not match the sha256 in the site app.json'), [], 'hash')
  }
}

export function indexCatalog(cat: Pick<Catalog, 'items' | 'packs'>): CatalogIndex {
  const byId: CatalogIndex['byId'] = Object.create(null)
  const packById: CatalogIndex['packById'] = Object.create(null)
  for (const m of cat.items) byId[m.id] = m
  for (const p of cat.packs) packById[p.id] = p
  return { byId, packById }
}

/** Item in the chosen language: swaps the texts for those of the "en" block when they exist. */
export function localize(m: CatalogItem, lang: string): CatalogItem {
  if (lang !== 'en' || !m.en) return m
  const e = m.en as Record<string, string | undefined>
  const i = m.i
  return {
    ...m,
    name: e.name || m.name,
    sub: e.sub || m.sub,
    what: e.what || m.what,
    run: e.run || m.run,
    note: e.note || m.note,
    i: { ...i, ...(i.msg ? { msg: e.msg || i.msg } : {}), ...(i.msgWin ? { msgWin: e.msgWin || i.msgWin } : {}), ...(i.msgMac ? { msgMac: e.msgMac || i.msgMac } : {}) },
  }
}

const withTexts = <T extends object>(base: T, en: unknown): T => (isObj(en) ? { ...base, ...en } : base)

/**
 * The whole catalog in the chosen language, for the terminal: items, packs and the names of categories, kinds, places,
 * prerequisites, themes and levels. Ids, commands and everything else stay; a text with no English stays in Portuguese.
 */
export function localizeCatalog(cat: Catalog, lang: string): Catalog {
  if (lang !== 'en' || !isObj(cat.en)) return cat
  const en = cat.en
  const inEnglish = (m: CatalogItem): CatalogItem => {
    const x = m.en as Obj | undefined
    return x ? { ...localize(m, lang), ...(x.risk ? { risk: String(x.risk) } : {}), ...(x.network ? { network: String(x.network) } : {}) } : m
  }
  return {
    ...cat,
    ...Object.fromEntries(['categories', 'kinds', 'environments', 'prerequisites', 'prerequisiteInfo', 'themes', 'levels'].filter((k) => isObj(cat[k])).map((k) => [k, withTexts(cat[k] as Obj, en[k])])),
    items: cat.items.map(inEnglish),
    ...(cat.newer ? { newer: cat.newer.map(inEnglish) } : {}),
    packs: cat.packs.map((p) => withTexts(p, p.en)),
  }
}

/** Fewer stars than the threshold. A private item has no stars to count and carries its own mark instead. */
export const isNew = (m: CatalogItem, cat: Pick<Catalog, 'starThreshold'>) => m.private !== true && (m.gh.stars || 0) < cat.starThreshold

/** Level of the security analysis: the one reviewed by curation counts more than the automatic one. Without analysis, null. */
export function securityLevel(m: object | null | undefined): string | null {
  const analysis = (m as { security?: { level?: string; reviewed?: { level?: string } } } | null | undefined)?.security
  return analysis ? analysis.reviewed?.level || analysis.level || null : null
}
export const kindLabel = (m: CatalogItem, cat: Pick<Catalog, 'kinds'>) => cat.kinds[m.kind] || m.kind
export const byStars = (a: CatalogItem, b: CatalogItem) => (b.gh.stars || 0) - (a.gh.stars || 0) || a.name.localeCompare(b.name, 'pt-BR')

/** "Todos os Claude, Programa" when it works in the browser, on the web and on the PC. */
export function whereShort(env: readonly string[], cat: Pick<Catalog, 'environments'>, lang: CoreLang = 'pt'): string {
  const T = textsIn(lang)
  const all3 = CLAUDE_ENVS.every((e) => env.includes(e))
  const out = all3 ? [T('Todos os Claude', 'Every Claude')] : []
  for (const e of ENV_ORDER) {
    if (!env.includes(e) || (all3 && e !== 'app')) continue
    out.push(cat.environments[e]?.short || e)
  }
  return out.join(', ')
}

export const whereLong = (env: readonly string[], cat: Pick<Catalog, 'environments'>) =>
  ENV_ORDER.filter((e) => env.includes(e)).map((e) => cat.environments[e]?.name || e).join(', ')

type SearchedCatalog = Pick<Catalog, 'kinds' | 'categories' | 'items'>
const searchText = (m: CatalogItem, cat: SearchedCatalog) => norm([m.id, m.name, m.repo, m.sub, m.what, kindLabel(m, cat), ...m.cats.map((k) => cat.categories[k] || k)].join(' '))
const searchWords = (text: string) => text.split(/[^a-z0-9+#]+/).filter(Boolean)
/** The words of each catalog, worked out once: the search asks for them on every item. */
const vocabularies = new WeakMap<SearchedCatalog, Set<string>>()
function vocabulary(cat: SearchedCatalog): Set<string> {
  let words = vocabularies.get(cat)
  if (!words) vocabularies.set(cat, (words = new Set(cat.items.flatMap((m) => searchWords(searchText(m, cat))))))
  return words
}

export function matchesSearch(m: CatalogItem, words: readonly string[], cat: SearchedCatalog): boolean {
  if (!words.length) return true
  const hay = searchText(m, cat)
  if (words.every((w) => hay.includes(norm(w)))) return true
  // Typo ("olama", "blendr"): the same rule as the search on the site and in the manager.
  return createScorer(words.join(' '), (w) => vocabulary(cat).has(w))({ name: [], tags: [], text: searchWords(hay) }) > 0
}

const squash = (s: unknown) => norm(s).replace(/[\s_-]+/g, '')
const ALIASES: Record<string, Record<string, string>> = {
  type: { programa: 'app', programas: 'app', program: 'app', modelo: 'lib', model: 'lib', conector: 'mcp', connector: 'mcp', comando: 'cli', terminal: 'cli' },
  where: { navegador: 'chat', browser: 'chat', web: 'ccweb', codeweb: 'ccweb', pc: 'ccpc', code: 'ccpc', claudecode: 'ccpc', programa: 'app', program: 'app' },
  category: {},
}

/** Accepts the id ("app") or the name ("Programa"), ignoring accents and case. */
export function resolveChoice(value: unknown, dict: Record<string, string | Environment>, aliasKey: string): string | null {
  const v = squash(value)
  if (!v) return null
  const tries = v.length > 3 && v.endsWith('s') ? [v, v.slice(0, -1)] : [v]
  for (const t of tries) {
    for (const [id, label] of Object.entries(dict)) {
      const labels = typeof label === 'string' ? [label] : [label?.short, label?.name]
      if (squash(id) === t || labels.some((l) => l && squash(l) === t)) return id
    }
    const alias = (ALIASES[aliasKey] || {})[t]
    if (alias && alias in dict) return alias
  }
  return null
}

export function licenseInfo(l: string | null | undefined, lang: CoreLang = 'pt'): { t: string; d: string } {
  const T = textsIn(lang)
  if (l === 'MIT' || l === 'Apache-2.0' || l === 'ISC' || l === 'Unlicense') return { t: l, d: T('Pode usar até em trabalho comercial.', 'You can use it even in commercial work.') }
  if (/GPL/.test(l || '')) return { t: l!, d: T('Livre, mas quem distribuir mudanças precisa abrir o código também.', 'Free, but whoever distributes changes must open the code too.') }
  return { t: l && l !== 'NOASSERTION' ? l : T('Sem licença clara', 'No clear license'), d: T('Confira a licença no repositório antes de usar em algo comercial.', 'Check the license in the repository before using it in something commercial.') }
}

/** Advanced use: the item or the pack shows the risk warning on the site, in the manager and in the terminal before installing. */
export const isAdvanced = (x: AdvancedFields | null | undefined): boolean => !!x && (x.advanced === 1 || x.advanced === true)

/** Advanced use warning in the requested language ("risk" or "network"). Without the English text, uses the Portuguese one. */
export function advancedText(x: AdvancedFields | null | undefined, field: 'risk' | 'network', lang: 'pt' | 'en' = 'pt'): string {
  if (!isAdvanced(x)) return ''
  const en = lang === 'en' ? x!.en?.[field] : ''
  return String((typeof en === 'string' && en.trim()) || x![field] || '').trim()
}

/** Advanced use items from a list of ids, in its order. */
export const advancedItems = (ids: readonly string[], byId: Record<string, CatalogItem | undefined>): CatalogItem[] =>
  ids.map((id) => byId[id]).filter((m): m is CatalogItem => !!m && isAdvanced(m))

/** The pack asks for the warning: it is advanced use or has some advanced use item. */
export const packHasAdvanced = (p: Pack, byId: Record<string, CatalogItem | undefined>): boolean => isAdvanced(p) || p.mods.some((id) => isAdvanced(byId[id]))

/**
 * Advanced use packs that apply to an item: the marked packs that have the item, when it does not appear in any
 * regular pack. So Ghidra (only in the reverse engineering packs) carries the pack warning even when installed alone,
 * through an SA- code or through "completar pack", and Chrome DevTools (also in a games pack) does not. A regular pack of
 * the private catalog does not count: it could switch off a public item's warning.
 */
export function advancedPacksOf<P extends Pick<Pack, 'advanced'> & { mods: readonly string[]; private?: unknown }>(id: string, packs: readonly P[]): P[] {
  const containing = packs.filter((p) => p.mods.includes(id) && (p.private !== true || isAdvanced(p)))
  return containing.length && containing.every((p) => isAdvanced(p)) ? containing : []
}

/** The advanced use packs tied to a list of items, without repeats, in catalog order. */
export function advancedPacksFor(ids: readonly string[], packs: readonly Pack[]): Pack[] {
  const enabled = new Set(ids.flatMap((id) => advancedPacksOf(id, packs).map((p) => p.id)))
  return packs.filter((p) => enabled.has(p.id))
}

/**
 * Advanced use packs the plan needs to warn about: those that apply to some active item (an item that only exists in
 * advanced use packs) and the marked ones that come whole in the plan, even with no exclusive item of their own. It is the
 * computation behind the window's read-the-warnings check and the one the agent redoes before accepting the `install`.
 */
export function advancedPacksForPlan(planned: readonly string[], active: readonly string[], packs: readonly Pack[]): Pack[] {
  const plannedIds = new Set(planned)
  const enabled = new Set(active.flatMap((id) => advancedPacksOf(id, packs).map((p) => p.id)))
  return packs.filter((p) => enabled.has(p.id) || (isAdvanced(p) && p.mods.length > 0 && p.mods.every((id) => plannedIds.has(id))))
}

/** The plan needs the advanced use warning: some active item is advanced or some advanced pack applies to it. */
export const planHasAdvanced = (planned: readonly string[], active: readonly string[], byId: Record<string, CatalogItem | undefined>, packs: readonly Pack[]): boolean =>
  advancedItems(active, byId).length > 0 || advancedPacksForPlan(planned, active, packs).length > 0

/** Advanced use item, by its own mark or by only existing in advanced use packs. */
export const isAdvancedItem = (m: (Pick<CatalogItem, 'id' | 'advanced'>) | undefined, packs: readonly (Pick<Pack, 'advanced'> & { mods: readonly string[] })[]): boolean =>
  !!m && (isAdvanced(m) || advancedPacksOf(m.id, packs).length > 0)

/** The packs whose items are all in the list (My setup, or what one computer has installed), in catalog order. A pack with no item is never complete. */
export function completePacks<P extends { mods: readonly string[] }>(ids: Iterable<string>, packs: readonly P[]): P[] {
  const have = new Set(ids)
  return packs.filter((p) => p.mods.length > 0 && p.mods.every((id) => have.has(id)))
}

export type { Catalog, CatalogIndex, CatalogItem, InstallSpec }
