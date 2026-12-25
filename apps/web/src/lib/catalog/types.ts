// Types of the public catalog (catalog/catalog.json), the same file the CLI and the app use.
import type { ItemClaim } from '@specialist-agent/core/claim'
import type { ConnectorTool, ToolsSource } from '@specialist-agent/core/connector-tools'
import type { Evaluation } from '@specialist-agent/core/evaluation'
import type { Preview, CreatorVideo } from '@specialist-agent/core/media'
import type { AgentFile, PackSource } from '@specialist-agent/core/types'


export type Environment = 'chat' | 'ccweb' | 'ccpc' | 'app'
export type OperatingSystem = 'win' | 'mac' | 'linux'

export interface Installation {
  t: 'cmd' | 'one' | 'open' | 'info' | 'pip' | 'repo' | 'skilldir' | 'agentfile' | 'rulefile'
  /** rulefile: the file of the rule, its commit and its hash. */
  file?: string
  commit?: string
  sha256?: string
  agents?: AgentFile[]
  c?: string[]
  url?: string
  dir?: string
  all?: string[]
  msg?: string
  msgWin?: string
  msgMac?: string
  win?: string
  mac?: string
  pkgs?: string
  venv?: number | boolean
  pipLocal?: number | boolean
}

interface Requirement {
  from?: string
  v?: number
  r?: number
  ram?: number
  gpu?: 'any' | 'nvidia' | 'nv+apple'
  cpu?: number | boolean
  cpuFast?: number | boolean
}

/** English texts of an item or pack. Empty falls back to Portuguese. */
export interface TextsEn {
  name?: string
  sub?: string
  what?: string
  run?: string
  note?: string
  msg?: string
  msgWin?: string
  msgMac?: string
  powers?: string[]
  goal?: string
  pitch?: string
  /** Curation's summary of a reference setup (core/reference-setups.md R1). */
  summary?: string
  /** Advanced use: the risk warning and the network one. */
  risk?: string
  network?: string
}

interface Github {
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
}

export interface SecurityCheck {
  id: string
  ok: boolean | null
}

export interface SecurityFinding {
  id: string
  level: string
  file?: string
  /** Package findings: the package (`npm:x@1.0.0`) and up to 5 advisory ids. */
  package?: string
  advisories?: string[]
}

export interface SecurityReview {
  /** Missing in a review that only blocks: the effective level stays the scan's. */
  level?: string
  note?: string
  noteEn?: string
  /** Curation blocked the item (security-phase-2 R13): it does not go into the setup or the scripts. */
  blocked?: boolean
}

interface Security {
  level?: string
  checkedAt?: string | null
  commit?: string
  checks?: SecurityCheck[]
  findings?: SecurityFinding[]
  reviewed?: SecurityReview | null
  /** What the reading covered (operations/catalog-security.md R26), read with readingText from @specialist-agent/core/security-reading. */
  reading?: { coverage?: string; source?: string; reason?: string; read?: number; large?: number; overLimit?: number; binaries?: number; otherSource?: number; links?: number; submodules?: number; lfs?: number }
  /** Where the npm packages say they were built (operations/package-provenance.md), read with packagesText from @specialist-agent/core/package-provenance. */
  packages?: { package: string; provenance: string; builtFrom?: string }[]
}

export interface Item {
  id: string
  name: string
  repo: string
  kind: string
  official?: number | boolean
  house?: number | boolean
  cats: string[]
  env: Environment[]
  chat?: string
  sub: string
  what: string
  powers?: string[]
  lvl: string
  req: Requirement
  ctx?: number
  need: string[]
  i: Installation
  run?: string
  note?: string
  /** Creator videos (YouTube or Instagram), loaded only after the click. */
  videos?: CreatorVideo[]
  /** The same request without and with the item. */
  preview?: Preview
  en?: TextsEn
  /** The item's Claude Code plugin in the generated marketplace (site/install-with-ai.md R7). */
  plugin?: { name: string; folder: string }
  /** The MCP server of the Cursor and VS Code install links (site/install-with-ai.md R12). */
  mcp?: { command: string; args: string[] } | { url: string }
  /** Advanced use: shows the "risk" warning (and "network", when the item opens a network port) before installing. */
  advanced?: number | boolean
  risk?: string
  network?: string
  deps: string[]
  models?: number
  os: Record<OperatingSystem, number>
  gh: Github
  security?: Security
  /** The author claim (operations/author-claim.md): the mark shows only with `reviewedAt`. */
  claim?: ItemClaim
  /** Stars gained in the last weekly stats run (catalog-format R22); absent when unknown, can be 0 or negative. */
  trending?: number
  /** The measured score (core/eval-score.md R5); read it with evaluationView from @specialist-agent/core/evaluation. */
  evaluation?: Evaluation
  /** The day the item entered the catalog (operations/catalog-added-date.md R6). */
  added?: string
  /** Filter fields the catalog provides beyond what can be inferred. */
  uses?: string[]
  targets?: string[]
  access?: string
  offline?: number | boolean
  /** Free disk space it needs, in GB (with the models). */
  disk?: number
  /** A connector's tools as its author lists them, checked on `toolsCheckedAt` (core/connector-tools.md R1). */
  tools?: ConnectorTool[]
  toolsCheckedAt?: string
  toolsSource?: ToolsSource
  /** Token estimate of the listed names and descriptions, written by the build (core/connector-tools.md R4). */
  toolsTok?: number
}

export interface Pack {
  id: string
  name: string
  goal: string
  theme: string
  pitch?: string
  house?: number | boolean
  mods: string[]
  videos?: CreatorVideo[]
  /** The same request without and with the pack. */
  preview?: Preview
  /** The cover the build chose, as a site address: the pack's own file or its theme's (site/pack-cover.md R3). */
  cover?: string
  /** The day the pack entered the catalog (operations/catalog-added-date.md R6). */
  added?: string
  /** Advanced-use pack: shows the "risk" warning before installing. */
  advanced?: number | boolean
  risk?: string
  /** Reference setup (core/reference-setups.md R1): the public source, curation's summary and what the catalog lacks. */
  source?: PackSource
  summary?: string
  missing?: string[]
  en?: TextsEn
}

interface EnvironmentInfo {
  name: string
  short: string
  desc: string
}

interface BlockEn {
  categories?: Record<string, string>
  kinds?: Record<string, string>
  environments?: Record<string, Partial<EnvironmentInfo>>
  prerequisites?: Record<string, string>
  prerequisiteInfo?: Record<string, string>
  themes?: Record<string, string>
  levels?: Record<string, string>
}

export interface PublicCatalog {
  name: string
  site: string | null
  version: number
  updatedAt: string
  starThreshold: number
  categories: Record<string, string>
  kinds: Record<string, string>
  environments: Record<Environment, EnvironmentInfo>
  prerequisites: Record<string, string>
  prerequisiteInfo: Record<string, string>
  themes: Record<string, string>
  /** The Portuguese name of each `lvl` id; `en.levels` has the English one. */
  levels?: Record<string, string>
  en: BlockEn
  items: Item[]
  packs: Pack[]
}
