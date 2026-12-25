// The agent files of an `agentfile` item in Claude Code (docs/specs/core/agents-in-catalog.md): copies them from the
// cloned repository to Claude Code's agents folder, moves them out and back to disable and enable, and deletes only its own.
// `~/.specialist-agent/agents.json` keeps which file came from which item and the hash that was written, so a file of the
// user, or one the user edited, is never replaced or deleted. Nothing in a file is ever run.
import { createHash } from 'node:crypto'
import { copyFileSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, isAbsolute } from 'node:path'
import type { AgentFile } from '../types.ts'

interface Mark {
  item: string
  sha256: string
}
type Marks = Record<string, Mark>

/** The home folder and Claude Code's own folder: `claudePaths(env).dir` of specialist-context, so `CLAUDE_CONFIG_DIR` counts. */
export interface AgentPlace {
  home: string
  claudeDir: string
}

/** Where Claude Code reads the user's agents (`on`) and where the switch keeps the disabled ones (`off`). */
export const agentFolders = ({ home, claudeDir }: AgentPlace): { on: string; off: string } => ({ on: join(claudeDir, 'agents'), off: join(home, '.specialist-agent', 'disabled', 'agents') })

const marksFile = (home: string) => join(home, '.specialist-agent', 'agents.json')

/** A refusal, in Portuguese (`message`) and in English (`en`). */
export class AgentFileError extends Error {
  en: string
  constructor(pt: string, en: string) {
    super(pt)
    this.name = 'AgentFileError'
    this.en = en
  }
}

const isFile = (path: string) => {
  try {
    return lstatSync(path).isFile()
  } catch {
    return false
  }
}
const exists = (path: string) => {
  try {
    lstatSync(path)
    return true
  } catch {
    return false
  }
}
const hashOf = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex')

/** The marks. A file that exists but cannot be read stops the action: guessing could delete a file of the user. */
function readMarks(home: string): Marks {
  let raw: string
  try {
    raw = readFileSync(marksFile(home), 'utf8')
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return {}
    throw err
  }
  const unreadable = () => new AgentFileError(`Não consegui ler ${marksFile(home)}. Não mexi em nenhum agente.`, `Could not read ${marksFile(home)}. No agent was changed.`)
  let files: unknown
  try {
    files = (JSON.parse(raw) as { files?: unknown } | null)?.files
  } catch {
    throw unreadable()
  }
  if (!files || typeof files !== 'object' || Array.isArray(files)) throw unreadable()
  const out: Marks = {}
  for (const [name, m] of Object.entries(files as Record<string, Partial<Mark> | null>)) {
    if (name !== basename(name) || typeof m?.item !== 'string' || typeof m.sha256 !== 'string') throw unreadable()
    out[name] = { item: m.item, sha256: m.sha256 }
  }
  return out
}

function writeMarks(home: string, files: Marks): void {
  const file = marksFile(home)
  mkdirSync(dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.tmp`
  writeFileSync(temp, JSON.stringify({ version: 1, files }, null, 2) + '\n')
  renameSync(temp, file)
}

const unquote = (s: string) => s.trim().replace(/^(['"])(.*)\1$/, '$2').trim()

/** `name`, `tools` and `model` of an agent file's header; null when there is no header to read. */
export function readAgentHeader(text: string): { name?: string; tools?: string[]; model?: string } | null {
  const block = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)
  if (!block) return null
  const out: { name?: string; tools?: string[]; model?: string } = {}
  const lines = block[1]!.split(/\r?\n/)
  lines.forEach((line, n) => {
    const m = /^(name|tools|model)\s*:\s*(.*)$/.exec(line)
    if (!m) return
    const value = unquote(m[2]!)
    if (m[1] !== 'tools') {
      if (value) out[m[1] as 'name' | 'model'] = value
      return
    }
    let list = value.replace(/^\[|\]$/g, '').split(',')
    if (!value) {
      list = []
      for (let k = n + 1; k < lines.length && /^\s*-\s+/.test(lines[k]!); k++) list.push(lines[k]!.replace(/^\s*-\s+/, ''))
    }
    const tools = list.map(unquote).filter(Boolean)
    if (tools.length) out.tools = tools
  })
  return out
}

const sameTools = (a?: readonly string[], b?: readonly string[]) => [...(a ?? ['*'])].sort().join('\n') === [...(b ?? ['*'])].sort().join('\n')

/** The source file inside the clone: a regular file that does not leave the folder through a link. */
function sourceOf(from: string, file: string): string {
  const path = join(from, ...file.split('/'))
  if (isFile(path)) {
    const inside = relative(realpathSync(from), realpathSync(path))
    if (inside && !inside.startsWith('..') && !isAbsolute(inside)) return path
  }
  throw new AgentFileError(`O agente ${file} não está mais no repositório. Nada foi copiado.`, `The agent ${file} is no longer in the repository. Nothing was copied.`)
}

/**
 * Copies the agents of an item, after checking every one: a header asking for other tools or another model than the plan
 * showed, a file of the user with the same name or a copy the user edited stops the step before anything is written.
 * A disabled agent stays disabled with `keepDisabled` (the update); the install enables it. Returns the files written.
 */
export function installAgents({ home, claudeDir, item, from, agents, keepDisabled = false }: AgentPlace & { item: string; from: string; agents: readonly AgentFile[]; keepDisabled?: boolean }): string[] {
  const marks = readMarks(home)
  const dirs = agentFolders({ home, claudeDir })
  const work: { source: string; target: string; name: string; sha256: string; other: string }[] = []
  for (const a of agents) {
    const source = sourceOf(from, a.file)
    const name = basename(a.file)
    const header = readAgentHeader(readFileSync(source, 'utf8'))
    if (!header || !sameTools(header.tools, a.tools) || header.model !== a.model) {
      throw new AgentFileError(`O agente ${a.name} mudou o que pede (ferramentas ou modelo) desde que entrou no catálogo. Nada foi copiado.`, `The agent ${a.name} changed what it asks for (tools or model) since it entered the catalog. Nothing was copied.`)
    }
    const on = join(dirs.on, name)
    const off = join(dirs.off, name)
    const sha256 = hashOf(source)
    const mark = Object.hasOwn(marks, name) ? marks[name] : undefined
    let same = false
    for (const path of [on, off]) {
      if (!exists(path)) continue
      const current = isFile(path) ? hashOf(path) : null
      if (mark?.item === item && current === mark.sha256) continue
      // A file that is not ours but has the same text: nothing to write, and it stays the user's.
      if (path === on && !mark && current === sha256) {
        same = true
        continue
      }
      throw new AgentFileError(
        `Já existe um agente ${name} em ${dirname(path)}, que não veio daqui ou foi editado por você. Não mexi nele: mova ou renomeie o arquivo e instale de novo.`,
        `There is already an agent ${name} in ${dirname(path)}, which did not come from here or was edited by you. It was left alone: move or rename the file and install again.`,
      )
    }
    if (same) continue
    const stay = keepDisabled && !exists(on) && exists(off)
    work.push({ source, target: stay ? off : on, other: stay ? on : off, name, sha256 })
  }
  for (const w of work) {
    mkdirSync(dirname(w.target), { recursive: true })
    // The mark goes first: a failure between the two leaves a mark whose hash does not match, which never deletes a file.
    marks[w.name] = { item, sha256: w.sha256 }
    writeMarks(home, marks)
    copyFileSync(w.source, w.target)
    rmSync(w.other, { force: true })
  }
  return work.map((w) => w.target)
}

/** The catalog item each agent file came from, by file name; empty when the marks cannot be read. */
export function agentOwners(home: string): Map<string, string> {
  try {
    return new Map(Object.entries(readMarks(home)).map(([name, m]) => [name, m.item]))
  } catch {
    return new Map()
  }
}

const filesOf = (home: string, item: string) => Object.entries(readMarks(home)).filter(([, m]) => m.item === item)

/** Whether the item's agents are enabled: false when all that exist are disabled, null when none came from it. */
export function agentsEnabled(place: AgentPlace, item: string): boolean | null {
  const dirs = agentFolders(place)
  let names: string[]
  try {
    names = filesOf(place.home, item).map(([name]) => name)
  } catch {
    return null
  }
  if (names.some((n) => exists(join(dirs.on, n)))) return true
  return names.some((n) => exists(join(dirs.off, n))) ? false : null
}

/** Moves the item's agents out of Claude Code's folder, or back. Checks every destination before moving the first one. */
export function setAgents(place: AgentPlace, item: string, on: boolean): string[] {
  const dirs = agentFolders(place)
  const from = on ? dirs.off : dirs.on
  const to = on ? dirs.on : dirs.off
  const names = filesOf(place.home, item).map(([name]) => name).filter((n) => exists(join(from, n)))
  const taken = names.find((n) => exists(join(to, n)))
  if (taken) throw new AgentFileError(`Já existe um arquivo ${taken} em ${to}. Não mexi em nenhum agente.`, `There is already a file ${taken} in ${to}. No agent was changed.`)
  if (names.length) mkdirSync(to, { recursive: true })
  for (const n of names) renameSync(join(from, n), join(to, n))
  return names
}

/** Deletes the item's agents, enabled or disabled. One the user edited stays, and comes in `kept`. */
export function removeAgents(place: AgentPlace, item: string): { removed: string[]; kept: string[] } {
  const marks = readMarks(place.home)
  const dirs = agentFolders(place)
  const removed: string[] = []
  const kept: string[] = []
  for (const [name, mark] of Object.entries(marks)) {
    if (mark.item !== item) continue
    for (const path of [join(dirs.on, name), join(dirs.off, name)]) {
      if (!exists(path)) continue
      if (isFile(path) && hashOf(path) === mark.sha256) {
        rmSync(path)
        removed.push(path)
      } else kept.push(path)
    }
    delete marks[name]
  }
  if (removed.length || kept.length) writeMarks(place.home, marks)
  return { removed, kept }
}
