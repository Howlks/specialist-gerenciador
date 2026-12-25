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
  /** Each rule file the catalog installs, by its path: the scan writes them (core/rules-in-catalog.md R7). */
  rules?: Record<string, number>
}

export interface CloneTokensOptions {
  /** The repository name: a root `SKILL.md` without a `name` and the parts outside any plugin take it. */
  name: string
  /**
   * Whether a folder ("a/b/", with the trailing slash) is one the scan ignores (catalog-security R9). It is asked only of
   * the part of the path above a skill's folder or a plugin's root, so `skills/test/SKILL.md` still counts.
   */
  ignore?: (dir: string) => boolean
}

const PLUGIN_MANIFEST = '.claude-plugin/plugin.json'
const SKILL_FILE = /(?:^|\/)SKILL\.md$/
// The library's plugin rule (specialist-context claude.js `pluginParts`): `<root>skills/<s>/SKILL.md` and the `.md` files
// under `<root>agents/` and `<root>commands/`, without dot-folders.
const PLUGIN_SKILL = /^skills\/([^/]+)\/SKILL\.md$/
const PLUGIN_PART = /^(agents|commands)\/(.+)\.md$/
const PLUGIN_INSTALL = /\bplugin\s+install\s+([^\s@'"]+)@/g
const SKILLS_ADD = /(?:^|\s)skills(?:@\S+)?\s+add\s/

const dirOf = (path: string): string => (path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '')
const folderName = (path: string): string => {
  const dir = dirOf(path).slice(0, -1)
  return dir.slice(dir.lastIndexOf('/') + 1)
}
const hasDotFolder = (rel: string): boolean => rel.split('/').slice(0, -1).some((s) => s.startsWith('.'))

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
 * The listing cost of every skill and plugin part among the files read. A skill or part with
 * `disable-model-invocation: true` is not listed: a skill like that is kept with 0, so a repository of manual skills
 * weighs 0, not nothing. The same skill name twice counts once (the larger). Every plugin.json gives its plugin, 0
 * without a listed part (one of hooks or connectors only).
 */
export function cloneTokens(files: readonly ReadFile[], { name, ignore }: CloneTokensOptions): CloneTokens {
  const ignored = (dir: string): boolean => dir !== '' && !!ignore && ignore(dir)
  // A plugin.json inside an ignored folder (`examples/demo-plugin/`) is not a plugin the item installs.
  const roots = pluginRoots(files, name).filter((r) => !ignored(dirOf(r.root.slice(0, -1))))
  const skills: Record<string, number> = {}
  const plugins: Record<string, number> = {}
  for (const r of roots) plugins[r.name] = plugins[r.name] || 0
  // Parts outside any plugin.json go under the repository name.
  if (!roots.some((r) => r.root === '')) roots.push({ root: '', name })
  for (const f of [...files].sort((a, b) => (a.caminho < b.caminho ? -1 : a.caminho > b.caminho ? 1 : 0))) {
    const isSkill = SKILL_FILE.test(f.caminho)
    const root = roots.find((r) => f.caminho.startsWith(r.root)) as { root: string; name: string }
    const rel = f.caminho.slice(root.root.length)
    const pluginSkill = PLUGIN_SKILL.exec(rel)
    const pluginPart = pluginSkill || hasDotFolder(rel) ? null : PLUGIN_PART.exec(rel)
    const standalone = isSkill && !ignored(dirOf(dirOf(f.caminho).slice(0, -1)))
    if (!standalone && !pluginSkill && !pluginPart) continue
    const { fields, body } = parseFrontmatter(f.texto)
    const manual = fields['disable-model-invocation'] === true
    const description = asText(fields.description) || firstLine(body)
    if (standalone) {
      const skillName = asText(fields.name) || folderName(f.caminho) || name
      const cost = manual ? 0 : listingCost(skillName, [description, asText(fields.when_to_use)].filter(Boolean).join(' '))
      skills[skillName] = Math.max(skills[skillName] || 0, cost)
    }
    if (manual) continue
    if (pluginSkill && !pluginSkill[1].startsWith('.')) {
      plugins[root.name] = (plugins[root.name] || 0) + listingCost(`${root.name}:${asText(fields.name) || pluginSkill[1]}`, description)
    } else if (pluginPart) {
      const partName = (asText(fields.name) || pluginPart[2]).replace(/\//g, ':')
      plugins[root.name] = (plugins[root.name] || 0) + listingCost(`${root.name}:${partName}`, description)
    }
  }
  return { skills, plugins }
}

const total = (entries: Array<[string, number]>): number => entries.reduce((s, [, n]) => s + n, 0)
/** The sum of the named entries, or undefined when the clone has none of them (the estimate would be invented). */
const sumNamed = (entries: Array<[string, number]>, named: readonly string[]): number | undefined => {
  const chosen = entries.filter(([n]) => named.includes(n))
  return chosen.length ? total(chosen) : undefined
}

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0

/**
 * The `tok` of a catalog item from its repository's `tokens`, or undefined when there is none to give. Whatever the
 * kind, a `skill`, `plugin` or `mod` whose install runs `plugin install <name>@…` sums those plugins; none of them in
 * the clone, or a `plugin` or `mod` that names none (a marketplace only), gives no `tok`. A `skill` installed by
 * `skills add` or as a `skilldir` sums the skills named with `--skill` (all of them with `'*'` or no flag; none of them
 * in the clone, or no `SKILL.md` read, gives no `tok`). A `skill` with another installer, and the `mcp`, `app`, `cli`
 * and `lib` kinds (what they load is not in the files read), have no `tok`. A `rule` weighs its own text.
 */
export function itemTok(item: Pick<CatalogItem, 'kind' | 'i'>, tokens: CloneTokens | null | undefined): number | undefined {
  if (!tokens || typeof tokens !== 'object') return undefined
  if (item.kind === 'rule') {
    const cost = item.i?.file && tokens.rules && Object.hasOwn(tokens.rules, item.i.file) ? tokens.rules[item.i.file] : undefined
    return finite(cost) ? cost : undefined
  }
  if (item.kind !== 'skill' && item.kind !== 'plugin' && item.kind !== 'mod') return undefined
  const lines = installLines(item.i)
  const valid = (map: unknown): Array<[string, number]> =>
    map && typeof map === 'object' ? Object.entries(map as Record<string, unknown>).filter((e): e is [string, number] => finite(e[1])) : []
  const namedPlugins = lines.flatMap((l) => [...l.matchAll(PLUGIN_INSTALL)].map((m) => m[1]))
  if (namedPlugins.length) return sumNamed(valid(tokens.plugins), namedPlugins)
  if (item.kind !== 'skill') return undefined
  if (item.i?.t !== 'skilldir' && !lines.some((l) => SKILLS_ADD.test(l))) return undefined
  const skills = valid(tokens.skills)
  if (!skills.length) return undefined
  const named = lines.flatMap((l) => [...l.matchAll(/--skill\s+['"]?([^\s'"]+)/g)].map((m) => m[1])).filter((n) => n !== '*')
  return named.length ? sumNamed(skills, named) : total(skills)
}
