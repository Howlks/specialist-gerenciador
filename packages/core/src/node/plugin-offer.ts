// What a marketplace would install for a plugin now, read before it is installed: `claude plugin install` and
// `claude plugin update` take what the marketplace has, never the version that was here (core/team-policy.md R23). The
// policy and our review judge this, in the window and in the terminal.
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { pluginServers, readJson } from 'specialist-context'
import { connectorItems } from '../connector-items.ts'
import type { CatalogItem } from '../types.ts'
import { pluginInMarketplace } from './marketplaces.ts'
import { pluginMark } from './plugin-mark.ts'

export interface PluginOffer {
  version: string | null
  /** The commit its marketplace pins, for a plugin in another repository. */
  sha: string | null
  /** What is offered, as one hash (`plugin-mark.ts`). */
  mark: string
  /** The connectors it brings. `null`: nothing reads them before they are installed. Absent: they are in the pinned commit, still to download. */
  configs?: unknown[] | null
}

type Json = Record<string, unknown>
const isObj = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v)

/** The path inside `root`, or null when it leaves it. */
function inside(root: string, path: string): string | null {
  const full = resolve(root, path)
  const r = relative(resolve(root), full)
  return r.startsWith('..') || isAbsolute(r) ? null : full
}

/** The connectors of the plugin in `folder`; null when one is declared where it cannot be read, such as a bundle or an address. */
function connectorsIn(folder: string | null, entry: Json): unknown[] | null {
  if (!folder || !existsSync(folder)) return null
  const files = [join(folder, '.claude-plugin', 'plugin.json'), join(folder, '.mcp.json')]
  if (files.some((f) => existsSync(f) && !isObj(readJson<unknown>(f, null)))) return null
  const declared = [readJson<Json>(files[0]!, {}).mcpServers, entry.mcpServers].flat()
  const readable = (d: unknown) => {
    const file = typeof d === 'string' ? inside(folder, d.replace(/\$\{CLAUDE_PLUGIN_ROOT\}[\\/]?/g, './')) : null
    return typeof d !== 'string' || (!!file && isObj(readJson<unknown>(file, null)))
  }
  return declared.every(readable) ? Object.values(pluginServers(folder, declared)) : null
}

const REPOSITORY = /^[\w.-]+\/[\w.-]+$/
const COMMIT = /^[0-9a-f]{40}$/i

/** Where the pinned commit of a plugin in another repository is; null without one, since its content may be another when it installs. */
function pinned(source: unknown): { url: string; sha: string; path: string } | null {
  if (!isObj(source) || typeof source.sha !== 'string' || !COMMIT.test(source.sha)) return null
  const from = [source.repo, source.url].find((x): x is string => typeof x === 'string') ?? ''
  const url = REPOSITORY.test(from) ? `https://github.com/${from}` : /^https:\/\//.test(from) ? from : null
  return url ? { url, sha: source.sha, path: typeof source.path === 'string' ? source.path : '.' } : null
}

/** What the marketplace in `folder` offers for the plugin, by the files here; null when it does not have it. */
export function pluginOffer(folder: string, name: string): PluginOffer | null {
  const found = pluginInMarketplace(folder, name)
  if (!found) return null
  const { entry, version } = found
  const { source } = entry
  const at = { version, sha: isObj(source) && typeof source.sha === 'string' ? source.sha : null, mark: pluginMark(folder, entry) }
  if (typeof source === 'string') return { ...at, configs: connectorsIn(inside(folder, source), entry) }
  return pinned(source) ? at : { ...at, configs: null }
}

/** Runs git; true when it worked. */
export type RunGit = (args: string[]) => Promise<boolean>

/** The same, with the pinned commit of a plugin in another repository downloaded to a temporary folder and read there. Nothing in it runs. */
export async function readPluginOffer(folder: string, name: string, git: RunGit): Promise<PluginOffer | null> {
  const offer = pluginOffer(folder, name)
  if (!offer || offer.configs !== undefined) return offer
  const entry = pluginInMarketplace(folder, name)!.entry
  const { url, sha, path } = pinned(entry.source)!
  const temp = mkdtempSync(join(tmpdir(), 'sa-plugin-'))
  try {
    const got = (await git(['init', '--quiet', temp])) && (await git(['-C', temp, 'fetch', '--quiet', '--depth', '1', url, sha])) && (await git(['-C', temp, 'checkout', '--quiet', '--detach', sha]))
    return { ...offer, configs: got ? connectorsIn(inside(temp, path), entry) : null }
  } finally {
    try {
      rmSync(temp, { recursive: true, force: true, maxRetries: 3 })
    } catch {
      // a file still open: the system clears its temporary folder
    }
  }
}

/** The catalog items the offered connectors are; null when they cannot be read, undefined when they are still to download. */
export const offerRuns = (offer: Pick<PluginOffer, 'configs'>, items: readonly CatalogItem[]): string[] | null | undefined =>
  offer.configs && [...new Set(offer.configs.flatMap((c) => connectorItems(c, items)))]