// The analysis of something from outside the catalog, asked in the window (manager/analyze-in-the-window.md): an installed
// thing by its key, or the address of a repository, never a free path. One at a time. The reading runs in the thread of
// tools.ts; the result goes back to the window and is written nowhere, not even in the log.
import { statSync } from 'node:fs'
import { indexCatalog } from '@specialist-agent/core/catalog'
import { withNewer } from '@specialist-agent/core/newer-types'
import { blockedNote, isBlockedItem } from '@specialist-agent/core/filters'
import { githubAddress } from '@specialist-agent/core/github-address'
import { type OutsideAnalysis, type OutsideReading, finishAnalysis, readAddress, readAgent, readCommand, readFolder } from '@specialist-agent/core/node/analyze-outside'
import { homeTilde } from '@specialist-agent/core/node/security-report'
import { itemsOfRepo, refusalText, repoRefusals } from '@specialist-agent/core/policy'
import type { Catalog } from '../shared/catalog.ts'
import type { PolicyFiles } from '../shared/policy.ts'
import { type AnalysisInstall, type AnalysisResult, type AnalysisView, type Entry, canAnalyze } from '../shared/types.ts'
import { realPath } from './files.ts'
import type { RunTool } from './tools.ts'

/** What to read: a folder or an agent file, the command line of a connector, or a repository. */
export type AnalysisSource = { path: string; skill: boolean } | { command: string } | { repo: string }

export interface AnalysisTask {
  tool: 'analyze'
  source: AnalysisSource
  /** The packages are looked up in npm, PyPI and OSV, and the facts of a repository on GitHub. */
  network: boolean
  starThreshold?: number
}

/** What the tests replace: the requests, and https://github.com by a local repository. */
export interface AnalysisNet {
  fetch?: typeof fetch
  base?: string
  /** "Parar": the reading and the queries end, and the task throws. */
  signal?: AbortSignal
}

async function read(source: AnalysisSource, { base, signal }: AnalysisNet): Promise<OutsideReading | null> {
  if ('repo' in source) return readAddress(source.repo, { ...(base ? { base } : {}), ...(signal ? { signal } : {}) })
  if ('command' in source) return readCommand(source.command)
  const path = realPath(source.path)
  const at = statSync(path, { throwIfNoEntry: false })
  if (at?.isDirectory()) return readFolder(path, { skill: source.skill })
  return at?.isFile() ? readAgent(path) : null
}

/** Reads and concludes; null when there was nothing it could read. In the thread. */
export async function analysisTask({ source, network, starThreshold }: AnalysisTask, net: AnalysisNet = {}): Promise<OutsideAnalysis | null> {
  const { fetch, signal } = net
  const r = await read(source, net)
  return r && finishAnalysis(r, { network, ...(starThreshold === undefined ? {} : { starThreshold }), ...(fetch ? { fetch } : {}), ...(signal ? { signal } : {}) })
}

const viewOf = ({ reading: r, ...a }: OutsideAnalysis, install?: AnalysisInstall): AnalysisView => ({
  ...a,
  reading: { files: r.lidos, more: r.maisLidos, agents: r.agentes, large: r.grandes, overLimit: r.limite, binaries: r.binarios, otherSource: r.fonte, skipped: r.ignorados, links: r.links, partial: r.parcial },
  ...(install ? { install } : {}),
})

export interface AnalysisDeps {
  entry: (key: string) => Entry | null | undefined
  catalog: () => Catalog | null
  policy: () => PolicyFiles
  home: string
  tool: RunTool
  /** `SA_NO_NET`: nothing leaves this computer, whatever was confirmed. */
  offline: () => boolean
}

export function createAnalysis(d: AnalysisDeps) {
  let running: AbortController | null = null

  /** What `install` would answer here for this repository, as the terminal says after the result (core/team-policy.md R17). */
  function installAnswer(repo: string): AnalysisInstall {
    const catalog = d.catalog()
    const all = catalog && withNewer(catalog)
    const items = all?.items ?? []
    const byId = all ? indexCatalog(all).byId : {}
    const policy = d.policy()
    return {
      policyInvalid: policy.files.some((f) => !f.valid),
      refused: repoRefusals(repo, items, policy.sources).map((r) => ({ name: byId[r.id]?.name ?? r.id, why: refusalText(r), file: homeTilde(r.file, d.home) })),
      blocked: itemsOfRepo(repo, items)
        .filter(isBlockedItem)
        .map((m) => ({ name: m.name, note: { pt: blockedNote(m, 'pt'), en: blockedNote(m, 'en') } })),
    }
  }

  /** What to read for the target; null: there is nothing in it to read. */
  function sourceOf(e: Entry): AnalysisSource | null {
    if (!canAnalyze(e)) return null
    // The description of a connector is its command and arguments, or its address: `env` and `headers` never get here.
    if (e.source === 'mcp') return e.transport === 'stdio' && e.description && !/^https?:\/\//i.test(e.description) ? { command: e.description } : null
    return e.path ? { path: e.path, skill: e.source === 'skill' } : null
  }

  return {
    /** Null: the key is not in the last scan. */
    async run(target: { key: string } | { url: string }, network: boolean): Promise<AnalysisResult | null> {
      let source: AnalysisSource | null
      if ('url' in target) {
        const repo = githubAddress(target.url)?.repo
        if (!repo) return { ok: false, error: 'address' }
        if (!network) return { ok: false, error: 'needs-network' }
        if (d.offline()) return { ok: false, error: 'offline' }
        source = { repo }
      } else {
        const e = d.entry(target.key)
        if (!e) return null
        source = sourceOf(e)
      }
      if (!source) return { ok: false, error: 'no-files' }
      if (running) return { ok: false, error: 'busy' }
      const stop = (running = new AbortController())
      try {
        const starThreshold = d.catalog()?.starThreshold
        const r = await d.tool({ tool: 'analyze', source, network: network && !d.offline(), ...(typeof starThreshold === 'number' ? { starThreshold } : {}) }, stop.signal)
        if (stop.signal.aborted) return { ok: false, error: 'stopped' }
        if (!r) return { ok: false, error: 'repo' in source ? 'unreadable' : 'no-files' }
        return { ok: true, analysis: viewOf(r, r.repo ? installAnswer(r.repo) : undefined) }
      } catch (e) {
        if (stop.signal.aborted) return { ok: false, error: 'stopped' }
        throw e
      } finally {
        running = null
      }
    },
    /** Stops the one that is running, which answers `stopped`; false: there is none. */
    stop(): boolean {
      running?.abort()
      return !!running
    },
  }
}
