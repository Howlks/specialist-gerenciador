// The tools of an MCP connector, listed in the catalog before install (connector-tools.md): the field format, the rules
// both validations apply (the core's validateCatalog and scripts/validate.mjs) and the comparison with the list the
// person's computer measured. Runs in the browser and in Node; the token estimate is in node/connector-tools.ts.

/** One tool as the catalog lists it: the name the server gives it and a short description in Portuguese and English. */
export interface ConnectorTool {
  name: string
  desc: string
  descEn?: string
}

/** Where the list came from. Today only the author's documentation (the repository's README). */
export const TOOLS_SOURCES = ['author'] as const
export type ToolsSource = (typeof TOOLS_SOURCES)[number]

/** A tool name as MCP servers give it: letters, digits, `_`, `.` and `-`, up to 64. */
export const TOOL_NAME_RE = /^[A-Za-z0-9_.-]{1,64}$/
export const MAX_TOOLS = 100
export const MAX_TOOL_DESC = 160
const TOOL_KEYS = new Set(['name', 'desc', 'descEn'])
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const DAY_MS = 24 * 60 * 60 * 1000

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const isText = (v: unknown, max: number) => typeof v === 'string' && v.trim() !== '' && v.length <= max

/** A real calendar date (YYYY-MM-DD) that is not after today; one day of slack covers the time zones. */
function checkedAtProblem(v: unknown, now: number | null): string {
  if (typeof v !== 'string' || !DATE_RE.test(v)) return 'precisa ser uma data AAAA-MM-DD / must be a YYYY-MM-DD date'
  const t = Date.parse(v + 'T00:00:00Z')
  if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== v) return 'não é uma data válida / is not a valid date'
  if (now !== null && t > now + DAY_MS) return 'está no futuro / is in the future'
  return ''
}

/**
 * The problems of an item's `tools`, `toolsCheckedAt` and `toolsSource` (connector-tools.md R2, R3), each with the
 * `where` prefix. An item without any of the three fields has none. `now` null skips the future-date check: the core
 * only applies it to a downloaded or cached catalog, as it does for `atualizadoEm`, so a computer whose clock is behind
 * still reads the bundled catalog.
 */
export function connectorToolsProblems(m: Obj, where: string, now: number | null = Date.now()): string[] {
  const e: string[] = []
  const has = m.tools !== undefined
  if (!has) {
    if (m.toolsCheckedAt !== undefined || m.toolsSource !== undefined || m.toolsTok !== undefined) e.push(`${where}: "toolsCheckedAt", "toolsSource" e "toolsTok" só com "tools" / only with "tools"`)
    return e
  }
  if (m.kind !== 'mcp') return [`${where}: "tools", "toolsCheckedAt", "toolsSource" e "toolsTok" só num conector MCP (kind "mcp") / only on an MCP connector`]
  if (!Array.isArray(m.tools) || !m.tools.length) return [`${where}: "tools" precisa ser uma lista com ferramentas / must be a non-empty list`]
  if (m.tools.length > MAX_TOOLS) e.push(`${where}: "tools" tem ${m.tools.length} ferramentas, o máximo é ${MAX_TOOLS} / at most ${MAX_TOOLS} tools`)
  const names = new Set<string>()
  m.tools.forEach((t, n) => {
    const at = `${where}: "tools" ${n + 1}`
    if (!isObj(t)) return void e.push(`${at}: não é um objeto / not an object`)
    const extra = Object.keys(t).filter((k) => !TOOL_KEYS.has(k))
    if (extra.length) e.push(`${at}: campo desconhecido / unknown key ${extra.map((k) => `"${k}"`).join(', ')}`)
    if (typeof t.name !== 'string' || !TOOL_NAME_RE.test(t.name)) e.push(`${at}: nome inválido / invalid name (${TOOL_NAME_RE.source})`)
    else if (names.has(t.name)) e.push(`${at}: nome repetido / repeated name "${t.name}"`)
    else names.add(t.name)
    if (!isText(t.desc, MAX_TOOL_DESC)) e.push(`${at}: "desc" precisa de 1 a ${MAX_TOOL_DESC} caracteres / must have 1 to ${MAX_TOOL_DESC} characters`)
    if (t.descEn !== undefined && !isText(t.descEn, MAX_TOOL_DESC)) e.push(`${at}: "descEn" precisa de 1 a ${MAX_TOOL_DESC} caracteres / must have 1 to ${MAX_TOOL_DESC} characters`)
  })
  const date = checkedAtProblem(m.toolsCheckedAt, now)
  if (date) e.push(`${where}: "toolsCheckedAt" ${date}`)
  if (!TOOLS_SOURCES.includes(m.toolsSource as ToolsSource)) e.push(`${where}: "toolsSource" precisa ser / must be ${TOOLS_SOURCES.map((s) => `"${s}"`).join(' or ')}`)
  if (m.toolsTok !== undefined && !(Number.isInteger(m.toolsTok) && (m.toolsTok as number) >= 0)) e.push(`${where}: "toolsTok" precisa ser um inteiro, 0 ou mais / must be an integer, 0 or more`)
  return e
}

/** A tool as the person's computer measured it: the name and the description the server sent, cut to `MAX_TOOL_DESC`. */
export interface MeasuredTool {
  name: string
  description: string
}

/** What `context --measure` found for one connector: when, the tools and the library's full cost (schemas and instructions included). */
export interface MeasuredConnector {
  at: string
  tokens: number
  tools: MeasuredTool[]
}

/** The description in the screen's language: the English one falls back to the Portuguese one. */
export const toolDesc = (t: ConnectorTool, en: boolean): string => (en && t.descEn) || t.desc

/** Whether the measured tools are not the listed ones: another name on either side (connector-tools.md R7). Order does not count. */
export function toolNamesDiffer(listed: readonly { name: string }[] | undefined, measured: readonly { name: string }[]): boolean {
  const a = new Set((listed || []).map((t) => t.name))
  const b = new Set(measured.map((t) => t.name))
  return a.size !== b.size || [...a].some((n) => !b.has(n))
}
