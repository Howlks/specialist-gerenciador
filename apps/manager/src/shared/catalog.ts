// The catalog (catalog/catalog.json) with the fields that the app window shows.
// The base comes from @specialist-agent/core; here go English texts, security, powers and video.
import type {
  Environment as CoreEnvironment,
  Catalog as CoreCatalog,
  CatalogItem as CoreItem,
  InstallSpec,
  OS,
  Pack as CorePack,
  Requirements,
} from '@specialist-agent/core/types'
import type { Preview, CreatorVideo } from '@specialist-agent/core/media'

export type { InstallSpec, OS, Preview, Requirements, CreatorVideo }

export type SecurityLevel = 'ok' | 'warning' | 'risk'

export interface Security {
  level: SecurityLevel
  checkedAt?: string
  checks: { id: string; ok: boolean | null }[]
  /** A package finding (`pacote-*`) carries the package and, when vulnerable, up to 5 advisory ids. */
  findings: { id: string; level: 'info' | 'warning' | 'risk'; file?: string; package?: string; advisories?: string[] }[]
  reviewed?: { level?: SecurityLevel; note?: string; noteEn?: string; blocked?: boolean }
  commit?: string
  /** The last release move (catalog-security R27), read with readReleaseChanges from @specialist-agent/core/release-changes. */
  changes?: unknown
  /** What the analysis read and left out, read with readingText from @specialist-agent/core/security-reading. */
  reading?: unknown
  /** Where the npm packages say they were built, read with packagesText from @specialist-agent/core/package-provenance. */
  packages?: unknown
}

export interface ItemEnglish {
  name?: string
  sub?: string
  what?: string
  run?: string
  note?: string
  powers?: string[]
  msg?: string
  msgWin?: string
  msgMac?: string
  risk?: string
  network?: string
}

export interface CatalogItem extends CoreItem {
  sub: string
  what: string
  lvl: string
  official?: number | boolean
  /** 2 to 4 short sentences about what the item does. */
  powers?: string[]
  /** Creator videos (YouTube or Instagram), loaded only after the click. */
  videos?: CreatorVideo[]
  /** The same request without and with the item. */
  preview?: Preview
  en?: ItemEnglish
  security?: Security
  detect?: { skills?: string[]; cmd?: string[]; paths?: Partial<Record<OS, string[]>> }
  /** Filter fields that the catalog provides beyond what can be deduced. */
  uses?: string[]
  targets?: string[]
  access?: string
  offline?: number | boolean
  /** Free disk space it needs, in GB (with the models). */
  disk?: number
}

export interface Pack extends CorePack {
  goal: string
  theme: string
  /** The cover's address on the site, chosen by the data build (site/pack-cover.md R3). */
  cover?: string
  pitch?: string
  videos?: CreatorVideo[]
  preview?: Preview
  en?: { name?: string; goal?: string; pitch?: string; risk?: string; summary?: string }
}

export interface Environment extends CoreEnvironment {
  name: string
  short: string
}

export interface CatalogLabels {
  categories: Record<string, string>
  kinds: Record<string, string>
  environments: Record<string, Environment>
  prerequisites: Record<string, string>
  prerequisiteInfo: Record<string, string>
  themes: Record<string, string>
}

export interface Catalog extends CoreCatalog {
  categories: Record<string, string>
  kinds: Record<string, string>
  environments: Record<string, Environment>
  prerequisites: Record<string, string>
  prerequisiteInfo: Record<string, string>
  themes: Record<string, string>
  /** The Portuguese name of each `lvl` id (`easy`, `medium`, `advanced`); `en.levels` has the English one. */
  levels?: Record<string, string>
  name: string
  site: string
  updatedAt: string
  en: Partial<CatalogLabels> & { levels?: Record<string, string> }
  items: CatalogItem[]
  packs: Pack[]
}
