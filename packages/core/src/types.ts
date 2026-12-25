// Types of the public catalog (catalog/catalog.json), the same one the site, the app and the terminal read.
import type { OtherAi } from './ai-recipe.ts'
import type { ConnectorTool, ToolsSource } from './connector-tools.ts'
import type { Evaluation } from './evaluation.ts'

export type { ConnectorTool, ToolsSource }

export type OS = 'win' | 'mac' | 'linux'

export type InstallType = 'cmd' | 'one' | 'open' | 'info' | 'pip' | 'repo' | 'skilldir' | 'agentfile' | 'rulefile'

/** An agent file of an `agentfile` item: its path in the repository and what its header asks for, shown before installing. */
export interface AgentFile {
  file: string
  name: string
  /** The header's `tools`; absent when the header has none, which gives the agent every tool of the conversation. */
  tools?: string[]
  model?: string
}

/** How to install an item. The fields used depend on `t` (the validation checks). */
export interface InstallSpec {
  t: InstallType
  /** cmd: commands in order */
  c?: string[]
  /** one/open: command or page for Windows and for Mac/Linux */
  win?: string
  mac?: string
  /** open/info/repo: message for the user */
  msg?: string
  msgWin?: string
  msgMac?: string
  /** pip/repo/skilldir/agentfile: destination folder */
  dir?: string
  /** pip: packages */
  pkgs?: string
  /** repo/skilldir/agentfile: https repository */
  url?: string
  /** repo: commands after cloning */
  all?: string[]
  /** agentfile: the agent files to copy (core/agents-in-catalog.md R1) */
  agents?: AgentFile[]
  /** rulefile: the Markdown file in `repo`, the commit it is taken from and the SHA-256 of its bytes (core/rules-in-catalog.md R1) */
  file?: string
  commit?: string
  sha256?: string
  venv?: boolean
  pipLocal?: boolean
}

/** What the program needs to run well. */
export interface Requirements {
  /** minimum video memory (GB) */
  v?: number
  /** recommended video memory (GB) */
  r?: number
  /** recommended RAM (GB) */
  ram?: number
  gpu?: 'any' | 'nvidia' | 'nv+apple'
  /** runs on the processor when there is no GPU */
  cpu?: boolean
  /** and runs well on the processor */
  cpuFast?: boolean
  /** the requirement is the one of another item */
  from?: string
}

export interface GitHubInfo {
  stars: number
  contributors: number
  funding: boolean
  license: string | null
  push: string | null
  created: string | null
  archived: boolean
  /** Main language of the repository. */
  language?: string | null
  /** Repository size on GitHub, in KB. */
  size?: number | null
  [field: string]: unknown
}

export interface CatalogItem {
  id: string
  name: string
  repo: string
  kind: string
  env: string[]
  sub?: string
  what?: string
  note?: string
  run?: string
  models?: unknown
  /** The program, or another command of its package, replaces itself with newer versions: `note` says so, with the version the install takes and the author's switch (core/install-plan.md R15). */
  selfUpdate?: number | boolean
  /** Something comes without a fixed version, in the install or later: `note` says what and when (core/install-plan.md R15). */
  unpinnedNote?: number | boolean
  /** The install itself needs a warning first, such as a very long wait: the plan shows `note` (core/install-plan.md R15). */
  installNote?: number | boolean
  os: Record<OS, number | boolean>
  deps: string[]
  need: string[]
  cats: string[]
  req: Requirements
  gh: GitHubInfo
  i: InstallSpec
  /** Always-on token estimate, written by the build from the security scan (catalog-format R21); absent without a reading. */
  tok?: number
  /**
   * Stars the repository gained in the last weekly stats run, written by the build from `data/stats.json`
   * (catalog-format R22). Can be 0 or negative; absent when unknown (a repository seen for the first time or not found).
   */
  trending?: number
  /** The measured score, written by the build from `data/evaluations.json` (core/eval-score.md R5); read it with `evaluationOf`. */
  evaluation?: Evaluation
  /** The day the item entered the catalog, `AAAA-MM-DD`, written by the build from `data/added.json` (catalog-added-date R6). */
  added?: string
  /** The author claim, `{ login, since, reviewedAt? }` (operations/author-claim.md R6); the site shows the mark with `reviewedAt`. */
  claim?: { login: string; since: string; reviewedAt?: string }
  /** The connector's tools as its author lists them, checked on `toolsCheckedAt` (connector-tools.md R1). */
  tools?: ConnectorTool[]
  toolsCheckedAt?: string
  toolsSource?: ToolsSource
  /** Token estimate of the listed names and descriptions, written by the build (connector-tools.md R4). */
  toolsTok?: number
  /** The item's Claude Code plugin, for the generated marketplace (site/install-with-ai.md R7). */
  plugin?: PluginRef
  /** The MCP server the Cursor and VS Code links install (site/install-with-ai.md R12). */
  mcp?: McpServerConfig
  /** What else its connector runs, to recognise it whatever its name (core/catalog-format.md R23). It installs nothing. */
  connector?: ConnectorIdentity
  /** The repository folders that hold a `SKILL.md`, relative to the root: the skill `.zip` files (site/install-with-ai.md R14). */
  skills?: string[]
  /** The ids of other items that do the same thing: with two of them on, a system tip offers to turn one off (manager/system-tips.md R18). */
  equivalents?: string[]
  /** Its install type is of a newer app: only in `Catalog.newer`, never installed (core/catalog-validate-download.md R24). Only the reading of a catalog writes it. */
  newer?: boolean
  /** The names of the items of a newer app it depends on: the plan skips it (core/catalog-validate-download.md R25). Only the reading of a catalog writes it. */
  needsNewer?: string[]
  /** Came from the user's private catalog; only `mergePrivateCatalog` writes it (core/private-catalog.md). */
  private?: boolean
  /** Advanced use: shows the risk warning before installing (see AdvancedFields). */
  advanced?: number | boolean
  risk?: string
  network?: string
  [field: string]: unknown
}

/** What tells a connector by what it runs, beyond what its install lines say: each list has exact values. */
export interface ConnectorIdentity {
  npm?: string[]
  pypi?: string[]
  /** Images of a registry, without the tag. */
  images?: string[]
  /** Addresses; one on this computer counts only with one of `names`. */
  urls?: string[]
  /** Programs it installs, without the path. */
  programs?: string[]
  /** The names its own installer gives it in the AI. */
  names?: string[]
}

/** `name` of the plugin's `.claude-plugin/plugin.json`; `folder`, its root relative to the repository root (`''` is the root). */
export interface PluginRef {
  name: string
  folder: string
}

/** The configuration of an MCP server, before each AI's own shape: a command to start, or an address (`type: 'sse'`: on the old transport). */
export type McpServerConfig = { command: string; args: string[]; env?: Record<string, string> } | { url: string; type?: 'sse' }

/**
 * Advanced use, for items and packs: "advanced" turns on the warning, "risk" says the danger and how to protect yourself,
 * "network" (items only) warns that the program opens a port on the network and how to close it. The English texts go in "en".
 */
export interface AdvancedFields {
  advanced?: number | boolean
  risk?: string
  network?: string
  en?: { risk?: string; network?: string; [field: string]: unknown }
}

export interface Pack {
  id: string
  name: string
  mods: string[]
  theme?: string
  /** The day the pack entered the catalog, `AAAA-MM-DD`, written by the build from `data/added.json` (catalog-added-date R6). */
  added?: string
  advanced?: number | boolean
  risk?: string
  /** Came from the user's private catalog; only `mergePrivateCatalog` writes it (core/private-catalog.md). */
  private?: boolean
  /** Reference setup (core/reference-setups.md R1): the public source curation built the pack from. */
  source?: PackSource
  /** Curation's summary of the source, with the English one in `en.summary`. */
  summary?: string
  /** Names the source uses that the catalog does not have. */
  missing?: string[]
  [field: string]: unknown
}

export interface PackSource {
  author: string
  /** Always `https:`; only shown as a link, never fetched. */
  url: string
  title?: string
  /** The day curation checked the source, `AAAA-MM-DD`. */
  checked: string
}

export interface Environment {
  short?: string
  name?: string
  [field: string]: unknown
}

export interface Catalog {
  version: number
  updatedAt?: string
  site?: string
  starThreshold: number
  categories: Record<string, string>
  kinds: Record<string, string>
  environments: Record<string, Environment>
  prerequisites: Record<string, string>
  themes?: Record<string, unknown>
  items: CatalogItem[]
  packs: Pack[]
  /** The items of an install type only a newer app knows, set aside by the reading (core/catalog-validate-download.md R24). */
  newer?: CatalogItem[]
  [field: string]: unknown
}

export interface CatalogIndex {
  byId: Record<string, CatalogItem>
  packById: Record<string, Pack>
}

/** A step of the install plan. */
export type Step =
  | { type: 'shell'; cmd: string; cwd?: string; lenient?: boolean; label?: string }
  /**
   * `unlessExists`: skips the step if the folder exists; with `cloneOf`, only if it is a clone of that address (otherwise the step fails).
   * `afterClone`: runs only when the `unlessExists` step of that folder ran in the same run; otherwise it is skipped, so a
   * folder that already existed does not change.
   */
  | { type: 'exec'; file: string; args: string[]; cwd?: string; unlessExists?: string; cloneOf?: string; afterClone?: string; label?: string }
  | { type: 'open'; url: string; label?: string; auto?: boolean }
  | { type: 'msg'; text: string; label?: string; manual?: boolean }
  | { type: 'mkdir'; path: string; label?: string }
  /** Copies the agent files of a cloned repository to the `agents` folder of `claudeDir`, Claude Code's folder (core/agents-in-catalog.md R2). */
  | { type: 'agents'; home: string; claudeDir: string; item: string; from: string; agents: AgentFile[]; label: string }
  /** Registers an MCP server in the AI's user configuration (`~/.cursor/mcp.json` or the Codex `config.toml`); an existing key stays. */
  | { type: 'mcp'; ai: OtherAi; name: string; config: McpServerConfig; label?: string }

/** The computer, as the terminal and the app detect it (or the user provides it). */
export interface PC {
  os?: OS
  /** nvidia, amd, intel, apple, none or empty (unknown) */
  brand: string
  vram: number | null
  ram: number | null
  name?: string
  source?: string
  approx?: boolean
  note?: string
}

export type VerdictKind = 'ok' | 'slow' | 'no' | 'none' | 'addon'

export interface Verdict {
  k: VerdictKind
  t: string
  d: string
}
