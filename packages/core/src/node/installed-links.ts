// The catalog item of a thing the context controller reads (core/team-policy.md R19): the manager's link, over the
// controller's items. The library links by the name alone; here the folder, the repository, the plugin id and the name the
// install command registers count too. Reads only.
import { basename } from 'node:path'
import type { ContextItem } from 'specialist-context'
import { type MatchIndex, buildMatchIndex, connectorItem, pluginItem, skillItem } from '../catalog-links.ts'
import type { Catalog } from '../types.ts'
import { agentOwners } from './agent-files.ts'
import { readGitInfo } from './git-info.ts'

export type LinkedItem = Pick<ContextItem, 'kind' | 'name' | 'scope' | 'path' | 'catalogId' | 'inLibrary' | 'lever'>

/** The file or folder the item is, or was before it went to the library. */
const placeOf = (i: LinkedItem): string => (i.inLibrary && i.lever?.mode === 'file' ? i.lever.path : i.path)

/** The id of the item's catalog entry, or null; the library's own link comes first. Each folder and list is read once. */
export function createItemLinker({ catalog, home }: { catalog: Pick<Catalog, 'items'> | null | undefined; home: string }): (item: LinkedItem) => string | null {
  let idx: MatchIndex | null = null
  let owners: Map<string, string> | null = null
  const remotes = new Map<string, string | null>()
  const remoteOf = (folder: string) => {
    if (!remotes.has(folder)) remotes.set(folder, readGitInfo(folder)?.url ?? null)
    return remotes.get(folder)
  }
  return (i) => {
    if (i.catalogId) return i.catalogId
    if (!catalog?.items?.length) return null
    idx ??= buildMatchIndex(catalog)
    if (i.kind === 'plugin') return pluginItem(idx, i.name)
    if (i.kind === 'mcp') return connectorItem(idx, i.name)
    if (i.kind === 'skill') return skillItem(idx, basename(placeOf(i)), remoteOf(i.path))
    if (i.kind === 'agent' && i.scope === 'user') return (owners ??= agentOwners(home)).get(basename(placeOf(i))) ?? null
    return null
  }
}
