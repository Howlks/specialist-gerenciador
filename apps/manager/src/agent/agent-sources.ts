// Where each agent of "Agentes mais chamados" comes from (usage.md R19): an installed plugin, a file of the user or of a
// project, Claude Code itself, or nothing installed any more. Runs in the agent: the window gets the name, the kind and the
// paths to show, never the content of a file.
import { createHash } from 'node:crypto'
import { type Dirent, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import type { AgentSource, Entry } from '../shared/types.ts'
import { readFrontmatter } from './files.ts'

/** The agents that come with Claude Code: no file to show or remove. */
export const BUILTIN_AGENTS: readonly string[] = ['general-purpose', 'Explore', 'Plan', 'statusline-setup', 'output-style-setup', 'claude-code-guide']

/** Subfolders read below an agents folder. */
const DEPTH = 3
/** Parent folders of a session folder that may hold the project's `.claude/agents`. */
const UP = 8

/**
 * The agent files of a folder, by agent name: the `name` of the frontmatter, or the file name without `.md`. Subfolders
 * down to 3 levels, without those whose name starts with "." (the app's own `.sa-lixeira`). The first file of a name wins.
 * A link counts as what it points to: a `.md` that cannot be read (a broken link, a folder) is not an agent.
 */
export function agentFiles(dir: string, depth = 0, out = new Map<string, string>()): Map<string, string> {
  let items: Dirent[]
  try {
    items = readdirSync(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const d of items.sort((x, y) => x.name.localeCompare(y.name))) {
    const full = join(dir, d.name)
    const link = d.isSymbolicLink()
    if (d.name.toLowerCase().endsWith('.md') && (d.isFile() || link)) {
      const fm = readFrontmatter(full)
      const name = fm && (fm.name || d.name.slice(0, -3))
      if (name && !out.has(name)) out.set(name, full)
    } else if ((d.isDirectory() || link) && depth < DEPTH && !d.name.startsWith('.')) agentFiles(full, depth + 1, out)
  }
  return out
}

const same = (a: string, b: string) => a === b || a.toLowerCase() === b.toLowerCase()

/**
 * How two paths compare: on Windows without case, where `c:\dev\loja` (VS Code) and `C:\dev\loja` (a terminal) are the
 * same folder and the usage log may have both. Elsewhere the exact text.
 */
export const pathKey = (p: string, platform: string = process.platform) => (platform === 'win32' ? p.toLowerCase() : p)

/** The id of an agent file's line (usage.md R21): a short hash of its path, so the window never sends a path back. */
export const agentFileId = (path: string) => createHash('sha256').update(pathKey(path)).digest('hex').slice(0, 16)

/** The session folder and its parents, stopping below the home folder (whose `.claude` is the user's). */
export function projectFolders(cwd: string, home: string): string[] {
  const out: string[] = []
  const top = resolve(home)
  let dir = resolve(cwd)
  for (let i = 0; i < UP && !same(dir, top); i++) {
    out.push(dir)
    const up = dirname(dir)
    if (up === dir) break
    dir = up
  }
  return out
}

/** The `.claude/agents` folder of each folder, or parent below the home folder, where the usage log saw an agent called. */
export function projectAgentDirs(folders: Readonly<Record<string, readonly string[]>>, home: string): string[] {
  // One entry per folder, whatever the case of the drive letter on Windows.
  const out = new Map<string, string>()
  for (const list of Object.values(folders))
    for (const cwd of list)
      for (const project of projectFolders(cwd, home)) {
        const dir = join(project, '.claude', 'agents')
        if (!out.has(pathKey(dir))) out.set(pathKey(dir), dir)
      }
  return [...out.values()]
}

/**
 * The app's own `.sa-lixeira` folders inside these agents folders, down to 3 levels: where an agent file removed on another
 * disk was kept (settings.md R20). Links are never followed: emptying deletes what is inside.
 */
export function agentTrashFolders(dirs: readonly string[]): string[] {
  const out: string[] = []
  const walk = (dir: string, depth: number) => {
    let items: Dirent[]
    try {
      items = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const d of items) {
      if (!d.isDirectory()) continue
      if (d.name === '.sa-lixeira') out.push(join(dir, d.name))
      else if (depth < DEPTH && !d.name.startsWith('.')) walk(join(dir, d.name), depth + 1)
    }
  }
  for (const dir of dirs) walk(dir, 0)
  return out
}

export interface AgentPlaces {
  /** What is installed (the plugins and their inventory). */
  entries: readonly Entry[]
  /** The Claude folder: `<claudeDir>/agents` holds the user's agents. */
  claudeDir: string
  home: string
  /** The folders where the usage log saw each agent called, by name. */
  folders: Readonly<Record<string, readonly string[]>>
}

/** Resolves each name in the order of usage.md R19. */
export function resolveAgents(names: readonly string[], p: AgentPlaces): AgentSource[] {
  const plugins = p.entries.filter((e) => e.source === 'plugin')
  const pluginName = (e: Entry) => e.id.split('@')[0]
  const read = new Map<string, Map<string, string>>()
  const filesIn = (dir: string) => {
    let m = read.get(pathKey(dir))
    if (!m) read.set(pathKey(dir), (m = agentFiles(dir)))
    return m
  }
  return names.map((name): AgentSource => {
    const colon = name.indexOf(':')
    if (colon > 0) {
      const plugin = name.slice(0, colon)
      const agent = name.slice(colon + 1)
      const all = plugins.filter((e) => pluginName(e) === plugin)
      const e = all.find((x) => x.inventory?.agents.includes(agent)) || all[0]
      return e ? { name, kind: 'plugin', key: e.key } : { name, kind: 'missing' }
    }
    // One file per folder the agent was called in (its nearest project); two projects with the same name each keep their own (R19).
    // The same folder written with another case on Windows is the same file: one line, not two.
    const found: { path: string; project: string; id: string }[] = []
    for (const cwd of p.folders[name] || []) {
      for (const project of projectFolders(cwd, p.home)) {
        const path = filesIn(join(project, '.claude', 'agents')).get(name)
        if (!path) continue
        if (!found.some((f) => pathKey(f.path) === pathKey(path))) found.push({ path, project, id: agentFileId(path) })
        break
      }
    }
    if (found.length) {
      const [first, ...also] = found
      return { name, kind: 'project', path: first!.path, project: first!.project, id: first!.id, ...(also.length ? { also } : {}) }
    }
    const path = filesIn(join(p.claudeDir, 'agents')).get(name)
    if (path) return { name, kind: 'user', path, id: agentFileId(path) }
    const e = plugins.find((x) => x.inventory?.agents.includes(name))
    if (e) return { name, kind: 'plugin', key: e.key }
    if (BUILTIN_AGENTS.includes(name)) return { name, kind: 'builtin' }
    return { name, kind: 'missing' }
  })
}
