// What is on the computer, linked to the catalog item it came from: the names an item's install commands leave behind
// (core/team-policy.md R19, manager/scan-installed.md R9). Used by the manager's list and, through
// `node/installed-links.ts`, by the context controller, so the terminal and the window judge the same things. Pure.
import type { Catalog } from './types.ts'

// "https://github.com/Dono/Projeto.git" or "git@github.com:Dono/Projeto" become "dono/projeto".
export function repoFromUrl(url: string | null | undefined): string | null {
  const m = /github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(String(url || '').trim())
  return m ? `${m[1]}/${m[2]}`.toLowerCase() : null
}

/** Connector name in "claude mcp add [options] NAME ...". */
export function mcpNameFromCommand(cmd: string): string | null {
  const t = String(cmd).split(/\s+/)
  const i = t.findIndex((x, n) => x === 'add' && t[n - 1] === 'mcp')
  if (i < 0) return null
  const withValue = new Set(['--scope', '-s', '--transport', '-t', '-e', '--env', '--header', '-H'])
  for (let n = i + 1; n < t.length; n++) {
    const w = t[n]!
    if (w === '--') return null
    if (withValue.has(w)) {
      n++
      continue
    }
    if (w.startsWith('-')) continue
    return w
  }
  return null
}

export type MatchIndex = Record<'plugin' | 'pluginName' | 'mcp' | 'skill' | 'repo' | 'dir' | 'cmd' | 'npm' | 'mkt', Map<string, Set<string>>>

const add = (map: Map<string, Set<string>>, k: string | null | undefined, v: string) => {
  if (!k) return
  if (!map.has(k)) map.set(k, new Set())
  map.get(k)!.add(v)
}

function indexCommand(idx: MatchIndex, c: string, id: string) {
  let r: RegExpExecArray | null
  for (const re of [/claude plugin install\s+([\w.-]+)@([\w.-]+)/, /plugin enable\s+([\w.-]+)@([\w.-]+)/]) {
    if (!(r = re.exec(c))) continue
    add(idx.plugin, `${r[1]}@${r[2]}`, id)
    add(idx.pluginName, r[1], id)
  }
  if ((r = /claude plugin marketplace add\s+([\w.-]+\/[\w.-]+)/.exec(c))) add(idx.mkt, r[1]!.toLowerCase(), id)
  const mcp = /claude mcp add\b/.test(c) ? mcpNameFromCommand(c) : null
  if (mcp) add(idx.mcp, mcp, id)
  if ((r = /skills(?:@[\w.]+)? add\s+([\w.-]+\/[\w.-]+)/.exec(c))) {
    add(idx.repo, r[1]!.toLowerCase(), id)
    const s = /--skill\s+['"]?([\w.-]+)['"]?/.exec(c)
    if (s && s[1] !== '*') add(idx.skill, s[1], id)
  }
  if ((r = /npm (?:install|i) (?:-g|--global)\s+(@?[\w.-]+(?:\/[\w.-]+)?)/.exec(c))) add(idx.npm, r[1], id)
}

/** Indexes to recognize what is on the computer. */
export function buildMatchIndex(cat: Pick<Catalog, 'items'>): MatchIndex {
  const idx: MatchIndex = { plugin: new Map(), pluginName: new Map(), mcp: new Map(), skill: new Map(), repo: new Map(), dir: new Map(), cmd: new Map(), npm: new Map(), mkt: new Map() }
  for (const m of cat.items) {
    const i = m.i || {}
    // An item of a newer app that this one never knew has only what recognizes it (core/catalog-validate-download.md R26).
    const lines = [...(i.t === 'cmd' || m.newer ? i.c || [] : []), ...(i.t === 'repo' || m.newer ? i.all || [] : []), i.msg || '', i.win || '', i.mac || '']
    for (const c of lines) indexCommand(idx, c, m.id)
    add(idx.repo, String(m.repo).toLowerCase(), m.id)
    if (i.url) add(idx.repo, repoFromUrl(i.url), m.id)
    if (i.t === 'repo' || i.t === 'pip' || i.t === 'agentfile' || (m.newer && i.t === 'info' && i.dir)) add(idx.dir, String(i.dir).toLowerCase(), m.id)
    if (i.t === 'skilldir') add(idx.skill, i.dir, m.id)
    const detect = (m.detect ?? {}) as { skills?: string[]; cmd?: string[] }
    for (const s of detect.skills || []) add(idx.skill, s, m.id)
    for (const x of detect.cmd || []) add(idx.cmd, x, m.id)
  }
  return idx
}

/** Only returns when the answer is unique: better to not recognize than to recognize wrong. */
export const one = (set: Set<string> | undefined): string | null => (set && set.size === 1 ? [...set][0]! : null)

/** The item of a plugin "name@marketplace". From another marketplace, it counts by the name when there is no doubt. */
export const pluginItem = (idx: MatchIndex, id: string): string | null => one(idx.plugin.get(id)) || one(idx.pluginName.get(id.split('@')[0] || ''))

/** The item of a skill: by its folder and, without it, by the repository it was cloned from. */
export function skillItem(idx: MatchIndex, folder: string, remote: string | null | undefined): string | null {
  const repo = repoFromUrl(remote)
  return one(idx.skill.get(folder)) || (repo ? one(idx.repo.get(repo)) : null)
}

/** The item of a connector, by the name its install command registers. */
export const connectorItem = (idx: MatchIndex, name: string): string | null => one(idx.mcp.get(name))
