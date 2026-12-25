// Install from the site, without the manager (site/install-with-ai.md): the AIs the site offers, the path each one
// accepts for an item, the offer rule, the generated Claude Code marketplace and the skill `.zip` index. Pure code, the same in the browser and
// in Node: no `node:*` and no `core/node/*` imports.
import { AI_KINDS, catalogServer, readMcpAdd, recipeAis } from './ai-recipe.ts'
import { INSTALL_AIS, shortAiName, aiLabel, type InstallAi } from './ais.ts'
import { HOUSE_PLUGIN, ID_RE, isAdvancedItem, readMcpField } from './catalog.ts'
import { itemAttributes } from './filters.ts'
import { PRODUCT_REPO } from './github-repo.ts'
import { COMMIT_RE } from './pinning.ts'
import { ruleCommand } from './plan.ts'
import type { CatalogItem, McpServerConfig, Pack, PluginRef } from './types.ts'

/** The AIs the site asks for, in the order of the list. `claude` is Claude Code, the same id as the controller's. */
export type WebAI = 'gerenciador' | InstallAi | 'claude-web' | 'vscode' | 'chatgpt'
export const WEB_AIS: readonly WebAI[] = [...new Set<WebAI>(['gerenciador', 'claude', 'claude-web', 'chatgpt', ...INSTALL_AIS, 'vscode'])]

/** The name of a choice of the list; the manager's own name is the site's text. */
export const webAiName = (ai: Exclude<WebAI, 'gerenciador'>): string => (ai === 'claude-web' ? 'Claude (chat)' : ai === 'vscode' ? shortAiName(ai) : aiLabel(ai))

/** An `ia` value as read from the site state: one of `WEB_AIS`, or `''` for anything else (R1). */
export function readAI(x: unknown): WebAI | '' {
  return WEB_AIS.find((a) => a === x) ?? ''
}

/** The AIs to offer: `gerenciador` only with a published agent, and then first (R3). */
export function aiChoices(hasAgent: boolean): WebAI[] {
  return WEB_AIS.filter((a) => a !== 'gerenciador' || hasAgent)
}

/** The AI that applies: `gerenciador` without a published agent counts as not chosen (R3). */
export function effectiveAI(ia: WebAI | '', hasAgent: boolean): WebAI | '' {
  return ia === 'gerenciador' && !hasAgent ? '' : ia
}

/** The fields of an item the table and the offer read. The site's item and the catalog item both fit. */
export interface WebInstallItem {
  id: string
  kind: string
  env: readonly string[]
  chat?: string
  i: { t: string; c?: readonly string[] }
  plugin?: PluginRef
  mcp?: McpServerConfig
  advanced?: number | boolean
  security?: { commit?: string; level?: string; reviewed?: { level?: string; blocked?: boolean } | null }
}

/** The fields of a pack the offer reads (an item only in advanced use packs is advanced use). */
export interface WebInstallPack {
  id: string
  mods: readonly string[]
  advanced?: number | boolean
}

/** The level that counts: the curation review's over the scan's (`effectiveLevel` of `scripts/public-catalog.mjs`). */
export const effectiveLevel = (item: Pick<WebInstallItem, 'security'>): string => item.security?.reviewed?.level || item.security?.level || 'ok'

/**
 * Offerable through the web (R8): a released full commit, a level other than `risk`, not blocked by curation and not of
 * advanced use (that one asks for the acceptance of operations/catalog-security.md R14 and stays in the manager).
 */
export function isOfferable(item: WebInstallItem, packs: readonly WebInstallPack[]): boolean {
  return (
    typeof item.security?.commit === 'string' &&
    COMMIT_RE.test(item.security.commit) &&
    effectiveLevel(item) !== 'risk' &&
    item.security?.reviewed?.blocked !== true &&
    !isAdvancedItem(item, packs)
  )
}

/** The generated marketplace: its name, the command that adds it and the install line of one of its plugins (R10). */
export const MARKETPLACE_NAME = HOUSE_PLUGIN
export const MARKETPLACE_ADD = `claude plugin marketplace add ${PRODUCT_REPO}`
export const marketplaceInstall = (plugin: PluginRef) => `claude plugin install ${plugin.name}@${MARKETPLACE_NAME}`

/**
 * The path of one item in one AI (R4):
 * - `manager`: the manager's "Instalar" button (`specialist-agent://`);
 * - `marketplace`: the install line from the generated marketplace (the `marketplace add` comes once, from `webPlan`);
 * - `commands`: the item's own commands, in order;
 * - `builtin`: it already comes in the Claude chat;
 * - `link`: the Cursor or VS Code install link of the item's `mcp` field, with the field itself to show (R13);
 * - `zip`: the skill `.zip` files of `/skills/index.json`, to upload in the Claude chat (R15, R16);
 * - `address`: the address of a remote connector, to add in the settings of the Claude chat or of ChatGPT (R17);
 * - `none`: no path in this AI; the site shows today's path (manager or scripts).
 */
export type WebPath =
  | { kind: 'manager' }
  | { kind: 'marketplace'; command: string }
  | { kind: 'commands'; commands: string[] }
  | { kind: 'builtin' }
  | { kind: 'link'; link: string; config: McpServerConfig }
  | { kind: 'zip'; zips: SkillZip[] }
  | { kind: 'address'; url: string }
  | { kind: 'none' }

/** The licenses a skill `.zip` may carry (R15): the site hands out the authors' own files, with their license inside. */
export const ZIP_LICENSES: readonly string[] = ['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'CC-BY-4.0']

/** The `.zip` of one skill folder, as `/skills/index.json` lists it (R16). `file` is relative to the site root. */
export interface SkillZip {
  id: string
  skill: string
  file: string
  bytes: number
  license: string
}

/** The `.zip` files of the site, by item id, in the order of the index. */
export type SkillIndex = ReadonlyMap<string, readonly SkillZip[]>

const ZIP_SKILL_RE = /^[A-Za-z0-9._-]+$/
const ZIP_TAIL_RE = /^[0-9a-f]{12}\.zip$/

/** Where the `.zip` of one skill folder goes in the site: the last segment of the folder and the commit's first 12 hex (R15). */
export const skillZipFile = (id: string, skill: string, commit: string) => `skills/${id}/${skill}-${commit.slice(0, 12)}.zip`

/**
 * `/skills/index.json` as the site reads it (R16): `{ version: 1, skills: [{ id, skill, file, bytes, license }] }`.
 * An entry that is not exactly what the step writes (its `file` under `skills/<id>/`, named by R15, a license of the
 * list) is left out, so the index never points the download button anywhere else. Anything that is not an index is
 * an empty one.
 */
export function readSkillIndex(x: unknown): SkillIndex {
  const out = new Map<string, SkillZip[]>()
  const list = x && typeof x === 'object' && (x as { version?: unknown }).version === 1 ? (x as { skills?: unknown }).skills : null
  if (!Array.isArray(list)) return out
  for (const e of list as Record<string, unknown>[]) {
    if (!e || typeof e !== 'object') continue
    const { id, skill, file, bytes, license } = e
    if (typeof id !== 'string' || !ID_RE.test(id) || typeof skill !== 'string' || !ZIP_SKILL_RE.test(skill) || skill === '.' || skill === '..') continue
    const start = `skills/${id}/${skill}-`
    if (typeof file !== 'string' || !file.startsWith(start) || !ZIP_TAIL_RE.test(file.slice(start.length))) continue
    if (typeof bytes !== 'number' || !Number.isSafeInteger(bytes) || bytes <= 0 || typeof license !== 'string' || !ZIP_LICENSES.includes(license)) continue
    out.set(id, [...(out.get(id) ?? []), { id, skill, file, bytes, license }])
  }
  return out
}

/** UTF-8 text in base64, the same in the browser and in Node. */
const base64 = (text: string) => btoa(Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join(''))

/** Cursor's MCP install link: the server name and its configuration as base64 JSON (R13, cursor.com/docs/mcp/install-links). */
export const cursorLink = (name: string, config: McpServerConfig) =>
  `cursor://anysphere.cursor-deeplink/mcp/install?name=${encodeURIComponent(name)}&config=${encodeURIComponent(base64(JSON.stringify(config)))}`

/** VS Code's MCP install link: one URL-encoded JSON with the server name and its configuration (R13). */
export const vscodeLink = (name: string, config: McpServerConfig) => `vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name, ...config }))}`

/** What the table reads besides the item: the R11 switch and the catalog packs (for the offer, R8). */
export interface WebContext {
  marketplaceOpen?: boolean
  packs?: readonly WebInstallPack[]
  /** `/skills/index.json` as the site read it (R16); without it, no item has a `.zip`. */
  zips?: SkillIndex
}

const CLAUDE_CODE_KINDS: readonly string[] = ['plugin', 'mod', 'skill', 'mcp']

/** The https address of a remote connector: the `mcp` field, or the one of the item's own `claude mcp add`. */
function remoteAddress(item: WebInstallItem): string {
  const configs = [readMcpField(item.mcp), ...(item.i.c ?? []).map((c) => readMcpAdd(c)?.config)]
  const url = configs.map((c) => (c && 'url' in c ? c.url : '')).find((u) => u.startsWith('https://'))
  return url ?? ''
}

/** The first row of the table that matches the AI and the item (R4). */
export function webPath(ai: WebAI, item: WebInstallItem, ctx: WebContext = {}): WebPath {
  if (ai === 'gerenciador') return { kind: 'manager' }
  if (ai === 'claude' && ctx.marketplaceOpen === true && item.plugin && isOfferable(item, ctx.packs ?? [])) {
    return { kind: 'marketplace', command: marketplaceInstall(item.plugin) }
  }
  if (ai === 'claude' && CLAUDE_CODE_KINDS.includes(item.kind) && item.env.includes('ccpc') && item.i.t === 'cmd') {
    const commands = (item.i.c ?? []).filter((c) => typeof c === 'string' && c.trim() !== '')
    if (commands.length) return { kind: 'commands', commands }
  }
  if (item.i.t === 'rulefile') return ai === 'claude-web' || ai === 'chatgpt' ? { kind: 'none' } : { kind: 'commands', commands: [ruleCommand(item.id, ai)] }
  if (ai === 'claude-web' && item.chat === 'builtin') return { kind: 'builtin' }
  if ((ai === 'cursor' || ai === 'vscode') && isOfferable(item, ctx.packs ?? [])) {
    const config = catalogServer(item)
    if (config) return { kind: 'link', link: (ai === 'cursor' ? cursorLink : vscodeLink)(item.id, config), config }
  }
  if (ai === 'claude-web' && item.env.includes('chat') && isOfferable(item, ctx.packs ?? [])) {
    const zips = ctx.zips?.get(item.id)
    if (zips?.length) return { kind: 'zip', zips: [...zips] }
  }
  if ((ai === 'claude-web' || ai === 'chatgpt') && item.kind === 'mcp' && isOfferable(item, ctx.packs ?? [])) {
    const url = remoteAddress(item)
    if (url) return { kind: 'address', url }
  }
  // The other AIs: the terminal has the recipe (skills and connectors), shows the plan and asks before it runs.
  if (ai !== 'claude' && (recipeAis(item) as string[]).includes(ai)) return { kind: 'commands', commands: [`npx specialist-agent install ${item.id} --ai ${ai}`] }
  return { kind: 'none' }
}

type Shown = Exclude<WebPath, { kind: 'none' }>

/**
 * A pack or My setup, item by item, in the given order; the items with no path come apart, for the end (R5). `add` is
 * the `marketplace add`, once for the whole list, when some item takes the marketplace row (R4).
 */
export function webPlan<T extends WebInstallItem>(ai: WebAI, items: readonly T[], ctx: WebContext = {}): { add: string | null; paths: { item: T; path: Shown }[]; none: T[] } {
  const paths: { item: T; path: Shown }[] = []
  const none: T[] = []
  for (const item of items) {
    const path = webPath(ai, item, ctx)
    if (path.kind === 'none') none.push(item)
    else paths.push({ item, path })
  }
  return { add: paths.some((p) => p.path.kind === 'marketplace') ? MARKETPLACE_ADD : null, paths, none }
}

/** The catalog's name (`TARGETS`) of an AI of the list, when it is another one. */
const TARGET_OF: Partial<Record<WebAI, string>> = { claude: 'claude-code', 'claude-web': 'claude-app' }

/**
 * What to say about the items with no path (R4). `works`: the catalog says they work with this AI, so the author's guide
 * is the way. For the others, `claudeOnly` when every one has a path in Claude Code, else `today`. A program, a risk, an
 * advanced-use or a blocked item always stays with the manager.
 */
export function noPathReasons<T extends WebInstallItem>(ai: WebAI, none: readonly T[], packs: readonly WebInstallPack[] = []): { works: T[]; claudeOnly: boolean; today: boolean } {
  const open = (m: T) => AI_KINDS.includes(m.kind) && effectiveLevel(m) !== 'risk' && m.security?.reviewed?.blocked !== true && !isAdvancedItem(m, packs)
  const worksWith = (m: T) => itemAttributes(m as unknown as CatalogItem, { packs: packs as Pack[] }).target.includes(TARGET_OF[ai] ?? ai)
  const works = none.filter((m) => open(m) && worksWith(m))
  const rest = none.filter((m) => !works.includes(m))
  const claudeOnly = rest.length > 0 && ai !== 'claude' && rest.every((m) => AI_KINDS.includes(m.kind) && m.security?.reviewed?.blocked !== true && !worksWith(m) && webPath('claude', m, { packs }).kind !== 'none')
  return { works, claudeOnly, today: rest.length > 0 && !claudeOnly }
}

/** The top of `.claude-plugin/marketplace.json` and the house plugin (core/plugin-and-marketplace.md R1, R11). */
export const HOUSE_MARKETPLACE = {
  name: MARKETPLACE_NAME,
  owner: { name: 'Howlks', email: 'hello@howlks.com' },
  metadata: {
    description: 'Specialist Agent no Claude Code: o conector que busca no catálogo, confere o PC e pede instalações ao gerenciador, sempre com confirmação. Também oferece os plugins do catálogo, cada um preso ao commit analisado.',
  },
  house: {
    name: HOUSE_PLUGIN,
    source: `./plugins/${HOUSE_PLUGIN}`,
    description: 'Conector MCP do Specialist Agent: o Claude busca projetos e packs no catálogo, confere o seu PC e abre o plano no gerenciador. Nada é instalado sem a sua confirmação na janela.',
    license: 'MIT',
    homepage: 'https://specialistagent.com.br',
    repository: `https://github.com/${PRODUCT_REPO}`,
    keywords: ['catalog', 'mcp', 'package-manager', 'skills', 'plugins'],
    category: 'productivity',
  },
} as const

/** The catalog fields the marketplace reads. */
export interface MarketplaceItem extends WebInstallItem {
  repo: string
  sub?: string
}

/** The source of a catalog plugin, pinned to the analyzed commit: `github` at the root, `git-subdir` in a folder (R9). */
function pluginSource(item: MarketplaceItem & { plugin: PluginRef; security: { commit: string } }) {
  const sha = item.security.commit
  if (!item.plugin.folder) return { source: 'github', repo: item.repo, sha }
  return { source: 'git-subdir', url: `https://github.com/${item.repo}.git`, path: item.plugin.folder, sha }
}

/**
 * `.claude-plugin/marketplace.json` from the public catalog (R9), with no network: the house plugin first, then, in `id`
 * order, each offerable item (R8) with `plugin`. The description is `sub`, with ` [Selo: atenção]` at the `warning` level.
 */
export function buildMarketplace(catalog: { items: readonly MarketplaceItem[]; packs: readonly WebInstallPack[] }) {
  const offered = catalog.items
    .filter((m): m is MarketplaceItem & { plugin: PluginRef; security: { commit: string } } => !!m.plugin && isOfferable(m, catalog.packs))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const { house, ...top } = HOUSE_MARKETPLACE
  return {
    ...top,
    plugins: [
      house,
      ...offered.map((m) => ({
        name: m.plugin.name,
        description: `${String(m.sub ?? '').trim()}${effectiveLevel(m) === 'warning' ? ' [Selo: atenção]' : ''}`,
        source: pluginSource(m),
      })),
    ],
  }
}

/** The file text: two-space JSON with a final line end, the same for the same catalog. */
export const marketplaceText = (catalog: Parameters<typeof buildMarketplace>[0]) => JSON.stringify(buildMarketplace(catalog), null, 2) + '\n'
