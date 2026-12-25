// The plugin marketplaces our own installs added to Claude Code (core/install-plan.md, manager/install-update-toggle-remove.md).
// `~/.specialist-agent/marketplaces.json` keeps the name and the source of each one that was not there before an install step
// of ours ran, so a removal can take it out when no plugin uses it any more. One without a record is the person's: it stays.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

/** A step that adds a marketplace, as the plan writes it. */
export const MARKETPLACE_ADD = /^claude plugin marketplace add /

export interface MarketplacePlace {
  /** Claude Code's `plugins` folder. */
  pluginsDir: string
  /** Claude Code's `settings.json`. */
  settingsJson: string
  /** `~/.specialist-agent`. */
  data: string
}

type Json = Record<string, unknown>
const isObject = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v)

/** The object in a file; null when it is missing or cannot be read. */
function readObject(file: string): Json | null {
  try {
    const v: unknown = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
    return isObject(v) ? v : null
  } catch {
    return null
  }
}

const recordFile = (p: MarketplacePlace) => join(p.data, 'marketplaces.json')

/** The marketplaces Claude Code knows, each with where it comes from (repository, address or folder). */
export function knownMarketplaces(p: MarketplacePlace): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [name, m] of Object.entries(readObject(join(p.pluginsDir, 'known_marketplaces.json')) ?? {})) {
    const source = isObject(m) && isObject(m.source) ? m.source : {}
    const from = [source.repo, source.url, source.path].find((x): x is string => typeof x === 'string' && !!x)
    if (from) out[name] = from
  }
  return out
}

function readRecord(p: MarketplacePlace): Record<string, string> {
  const list = readObject(recordFile(p))?.marketplaces
  return isObject(list) ? (Object.fromEntries(Object.entries(list).filter(([, v]) => typeof v === 'string')) as Record<string, string>) : {}
}

/** A record that cannot be written only means the marketplace stays when its last plugin leaves. */
function writeRecord(p: MarketplacePlace, marketplaces: Record<string, string>): void {
  try {
    const file = recordFile(p)
    mkdirSync(dirname(file), { recursive: true })
    const temp = `${file}.${process.pid}.tmp`
    writeFileSync(temp, JSON.stringify({ version: 1, marketplaces }, null, 2) + '\n')
    renameSync(temp, file)
  } catch {
    // no record: nothing is taken out later
  }
}

/** Call before an install step that adds a marketplace; what it returns, after the step, records the ones that are new. */
export function watchMarketplaces(p: MarketplacePlace): () => void {
  const before = knownMarketplaces(p)
  return () => {
    const added = Object.entries(knownMarketplaces(p)).filter(([name]) => !Object.hasOwn(before, name))
    if (added.length) writeRecord(p, { ...readRecord(p), ...Object.fromEntries(added) })
  }
}

/**
 * The marketplace of a plugin (`name@marketplace`) that has no reason to stay without it: ours, still from the same
 * source, and with no other plugin installed from it, at any scope, nor named in the person's settings.
 */
export function lonelyMarketplace(p: MarketplacePlace, pluginId: string): string | null {
  const name = pluginId.split('@')[1]
  if (!name) return null
  const record = readRecord(p)
  if (!Object.hasOwn(record, name) || knownMarketplaces(p)[name] !== record[name]) return null
  const installed = readObject(join(p.pluginsDir, 'installed_plugins.json'))?.plugins
  const enabled = readObject(p.settingsJson)?.enabledPlugins
  const others = [installed, enabled].flatMap((x) => (isObject(x) ? Object.keys(x) : [])).filter((id) => id !== pluginId && id.split('@')[1] === name)
  return others.length ? null : name
}

/** The plugin is still there at another scope (a project's), so its marketplace is still in use. */
export function pluginInstalled(p: MarketplacePlace, pluginId: string): boolean {
  const installed = readObject(join(p.pluginsDir, 'installed_plugins.json'))?.plugins
  const records = isObject(installed) ? installed[pluginId] : undefined
  return Array.isArray(records) ? records.length > 0 : isObject(records)
}

/** The marketplace left Claude Code: its record goes too. */
export function forgetMarketplace(p: MarketplacePlace, name: string): void {
  const { [name]: gone, ...rest } = readRecord(p)
  if (gone !== undefined) writeRecord(p, rest)
}

/** A plugin as the marketplace in `folder` lists it, and its version: the entry's or, for a plugin inside the marketplace, its own `plugin.json`'s. */
export function pluginInMarketplace(folder: string, name: string): { entry: Json; version: string | null } | null {
  const plugins = readObject(join(folder, '.claude-plugin', 'marketplace.json'))?.plugins
  const entry = Array.isArray(plugins) ? plugins.filter(isObject).find((p) => p.name === name) : undefined
  if (!entry) return null
  const own = () => (typeof entry.source === 'string' ? readObject(join(folder, entry.source, '.claude-plugin', 'plugin.json'))?.version : null)
  const version = entry.version || own()
  return { entry, version: typeof version === 'string' ? version : null }
}
