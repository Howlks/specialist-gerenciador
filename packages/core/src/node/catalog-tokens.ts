// The always-on token estimate of a catalog item (`tok`, advisor R18, catalog-security R28), read from the files the
// security scan's shallow clone read. It uses the same rule as the library for an installed item (specialist-context):
// a skill costs its listing line, "- name: description"; a plugin costs the listing lines of its parts (skills, agents
// and commands, named "<plugin>:<name>"). It is an estimate for comparing, not for billing.
// It lives under src/node only because `listingCost` and the front matter reader come from the main entry of
// specialist-context; nothing here reads a disk.
import { asText, firstLine, listingCost, parseFrontmatter } from 'specialist-context'
import { installLines } from '../pinning.ts'
import type { CatalogItem } from '../types.ts'

/** A file the scan read: its path in the repository (forward slashes) and its text. */
export interface ReadFile {
  caminho: string
  texto: string
}

/**
 * What a repository's clone weighs, kept in the scan record (`tokens`): each skill by name, as a standalone skill, and
 * each plugin by name, the sum of its parts. Parts outside any `.claude-plugin/plugin.json` go under the repository name.
 */
export interface CloneTokens {
  skills: Record<string, number>
  plugins: Record<string, number>
}

const PLUGIN_MANIFEST = '.claude-plugin/plugin.json'
const SKILL_FILE = /(?:^|\/)SKILL\.md$/
const PART_FILE = /(?:^|\/)(agents|commands)\/(.+)\.md$/

const folderName = (path: string): string => {
  const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
  return dir.slice(dir.lastIndexOf('/') + 1)
}

/** The plugin roots of the clone ("" or "plugins/x/"), deepest first, each with the name of its plugin.json. */
function pluginRoots(files: readonly ReadFile[], fallback: string): Array<{ root: string; name: string }> {
  const roots: Array<{ root: string; name: string }> = []
  for (const f of files) {
    if (f.caminho !== PLUGIN_MANIFEST && !f.caminho.endsWith('/' + PLUGIN_MANIFEST)) continue
    const root = f.caminho.slice(0, -PLUGIN_MANIFEST.length)
    let name = ''
    try {
      const parsed: unknown = JSON.parse(f.texto.replace(/^﻿/, ''))
      if (parsed && typeof parsed === 'object' && typeof (parsed as { name?: unknown }).name === 'string') name = (parsed as { name: string }).name.trim()
    } catch {
      // An unreadable manifest: the folder name stands for the plugin.
    }
    roots.push({ root, name: name || folderName(root + 'x') || fallback })
  }
  return roots.sort((a, b) => b.root.length - a.root.length)
}

/**
 * The listing cost of every skill and plugin part among the files read. `name` is the repository name, used for a
 * SKILL.md at the root without a `name` field and for parts outside any plugin. A file with
 * `disable-model-invocation: true` is not listed, so it costs nothing. The same skill name twice counts once (the larger).
 */
export function cloneTokens(files: readonly ReadFile[], { name }: { name: string }): CloneTokens {
  const roots = pluginRoots(files, name)
  const pluginOf = (path: string): string => roots.find((r) => path.startsWith(r.root))?.name || name
  const skills: Record<string, number> = {}
  const plugins: Record<string, number> = {}
  const addPart = (path: string, part: string, description: string): void => {
    const plugin = pluginOf(path)
    plugins[plugin] = (plugins[plugin] || 0) + listingCost(`${plugin}:${part}`, description)
  }
  for (const f of [...files].sort((a, b) => (a.caminho < b.caminho ? -1 : a.caminho > b.caminho ? 1 : 0))) {
    const skill = SKILL_FILE.test(f.caminho)
    const part = skill ? null : PART_FILE.exec(f.caminho)
    if (!skill && !part) continue
    const { fields, body } = parseFrontmatter(f.texto)
    if (fields['disable-model-invocation'] === true) continue
    if (skill) {
      const skillName = asText(fields.name) || folderName(f.caminho) || name
      const description = [asText(fields.description) || firstLine(body), asText(fields.when_to_use)].filter(Boolean).join(' ')
      skills[skillName] = Math.max(skills[skillName] || 0, listingCost(skillName, description))
      addPart(f.caminho, skillName, asText(fields.description) || firstLine(body))
    } else if (part) {
      const rel = part[2]
      const partName = part[1] === 'agents' ? asText(fields.name) || rel.slice(rel.lastIndexOf('/') + 1) : rel.replace(/\//g, ':')
      addPart(f.caminho, partName, asText(fields.description) || firstLine(body))
    }
  }
  return { skills, plugins }
}

const sumOf = (entries: Array<[string, number]>, named: readonly string[]): number => {
  const chosen = entries.filter(([n]) => named.includes(n))
  return (chosen.length ? chosen : entries).reduce((s, [, n]) => s + n, 0)
}

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0

/**
 * The `tok` of a catalog item from its repository's `tokens`, or undefined when there is none to give: no reading, a
 * `skill` with no SKILL.md read, or a kind with no listing line (`mcp`, `app`, `cli`, `lib`: what they load is not in
 * the files read). A `skill` counts the skills its install names with `--skill` (all of them with `'*'` or no flag); a
 * `plugin` or `mod`, the plugins its install names in `plugin install <name>@…` (all of them when none is in the clone).
 */
export function itemTok(item: Pick<CatalogItem, 'kind' | 'i'>, tokens: CloneTokens | null | undefined): number | undefined {
  if (!tokens || typeof tokens !== 'object') return undefined
  const lines = installLines(item.i)
  const valid = (map: unknown): Array<[string, number]> =>
    map && typeof map === 'object' ? Object.entries(map as Record<string, unknown>).filter((e): e is [string, number] => finite(e[1])) : []
  if (item.kind === 'skill') {
    const skills = valid(tokens.skills)
    if (!skills.length) return undefined
    const named = lines.flatMap((l) => [...l.matchAll(/--skill\s+['"]?([^\s'"]+)/g)].map((m) => m[1])).filter((n) => n !== '*')
    return sumOf(skills, named)
  }
  if (item.kind === 'plugin' || item.kind === 'mod') {
    const named = lines.flatMap((l) => [...l.matchAll(/\bplugin\s+install\s+([^\s@'"]+)@/g)].map((m) => m[1]))
    return sumOf(valid(tokens.plugins), named)
  }
  return undefined
}
