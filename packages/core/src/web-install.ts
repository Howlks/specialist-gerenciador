// Install from the site, without the manager (site/install-with-ai.md): the AIs the site offers, the path each one
// accepts for an item, the offer rule and the generated Claude Code marketplace. Pure code, the same in the browser and
// in Node: no `node:*` and no `core/node/*` imports.
import { HOUSE_PLUGIN, isAdvancedItem, readMcpField } from './catalog.ts'
import { PRODUCT_REPO } from './github-repo.ts'
import { COMMIT_RE } from './pinning.ts'
import type { McpServerConfig, PluginRef } from './types.ts'

/** The AIs the site asks for, in the order of the list. `claude` is Claude Code, the same id as the controller's. */
export const WEB_AIS = ['gerenciador', 'claude', 'claude-web', 'cursor', 'vscode'] as const
export type WebAI = (typeof WEB_AIS)[number]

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
  seg?: { commit?: string; nivel?: string; revisado?: { nivel?: string; bloqueado?: boolean } | null }
}

/** The fields of a pack the offer reads (an item only in advanced use packs is advanced use). */
export interface WebInstallPack {
  id: string
  mods: readonly string[]
  advanced?: number | boolean
}

/** The level that counts: the curation review's over the scan's (`effectiveLevel` of `scripts/public-catalog.mjs`). */
export const effectiveLevel = (item: Pick<WebInstallItem, 'seg'>): string => item.seg?.revisado?.nivel || item.seg?.nivel || 'ok'

/**
 * Offerable through the web (R8): a released full commit, a level other than `risco`, not blocked by curation and not of
 * advanced use (that one asks for the acceptance of operations/catalog-security.md R14 and stays in the manager).
 */
export function isOfferable(item: WebInstallItem, packs: readonly WebInstallPack[]): boolean {
  return (
    typeof item.seg?.commit === 'string' &&
    COMMIT_RE.test(item.seg.commit) &&
    effectiveLevel(item) !== 'risco' &&
    item.seg?.revisado?.bloqueado !== true &&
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
 * - `none`: no path in this AI; the site shows today's path (manager or scripts).
 */
export type WebPath =
  | { kind: 'manager' }
  | { kind: 'marketplace'; command: string }
  | { kind: 'commands'; commands: string[] }
  | { kind: 'builtin' }
  | { kind: 'link'; link: string; config: McpServerConfig }
  | { kind: 'none' }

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
}

const CLAUDE_CODE_KINDS: readonly string[] = ['plugin', 'mod', 'skill', 'mcp']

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
  if (ai === 'claude-web' && item.chat === 'builtin') return { kind: 'builtin' }
  if ((ai === 'cursor' || ai === 'vscode') && isOfferable(item, ctx.packs ?? [])) {
    const config = readMcpField(item.mcp)
    if (config) return { kind: 'link', link: (ai === 'cursor' ? cursorLink : vscodeLink)(item.id, config), config }
  }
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
function pluginSource(item: MarketplaceItem & { plugin: PluginRef; seg: { commit: string } }) {
  const sha = item.seg.commit
  if (!item.plugin.folder) return { source: 'github', repo: item.repo, sha }
  return { source: 'git-subdir', url: `https://github.com/${item.repo}.git`, path: item.plugin.folder, sha }
}

/**
 * `.claude-plugin/marketplace.json` from the public catalog (R9), with no network: the house plugin first, then, in `id`
 * order, each offerable item (R8) with `plugin`. The description is `sub`, with ` [Selo: atenção]` at the `atencao` level.
 */
export function buildMarketplace(catalog: { items: readonly MarketplaceItem[]; packs: readonly WebInstallPack[] }) {
  const offered = catalog.items
    .filter((m): m is MarketplaceItem & { plugin: PluginRef; seg: { commit: string } } => !!m.plugin && isOfferable(m, catalog.packs))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const { house, ...top } = HOUSE_MARKETPLACE
  return {
    ...top,
    plugins: [
      house,
      ...offered.map((m) => ({
        name: m.plugin.name,
        description: `${String(m.sub ?? '').trim()}${effectiveLevel(m) === 'atencao' ? ' [Selo: atenção]' : ''}`,
        source: pluginSource(m),
      })),
    ],
  }
}

/** The file text: two-space JSON with a final line end, the same for the same catalog. */
export const marketplaceText = (catalog: Parameters<typeof buildMarketplace>[0]) => JSON.stringify(buildMarketplace(catalog), null, 2) + '\n'
