// Data of the hero's example conversation: the scenarios (each one a real example and its catalog pack), the AIs and the
// example PC. The script is built from the catalog, so the pack name, the item names and the counts follow it.
import { verdictCode } from '@specialist-agent/core/hardware'
import { itemById, packById, type Item, type Pack } from '@/lib/catalog'
import type { Key } from '@/lib/i18n/texts'
import type { Translator } from '@/lib/i18n/translate'
import { exampleBySlug, type Example, type ExampleSlug, type ExampleStep } from '../../examples/examples'

export type ScenarioId = ExampleSlug

export interface Scenario {
  id: ScenarioId
  /** The real example whose recording is the result (features/examples). */
  example: Example
  label: Key
  /** First message: what the person wants; the AI finds the pack. */
  request: Key
  /** Second message, once the pack is installed: what to make (the real prompt, shortened); the result is the example. */
  next: Key
}

const scenario = (id: ScenarioId): Scenario => {
  const example = exampleBySlug(id)
  if (!example) throw new Error(`demo: example ${id} is not listed`)
  return { id, example, label: `demo.s.${id}` as Key, request: `demo.r.${id}` as Key, next: `demo.n.${id}` as Key }
}

export const SCENARIOS: readonly Scenario[] = [scenario('3d-landing'), scenario('browser-game'), scenario('ai-images'), scenario('app-database')]

/**
 * The AIs whose window the demo draws: generic shapes with the product name as text only. All three take the
 * connector, which runs over stdio on the computer (`docs/specs/core/mcp-connector.md` R1, R12).
 */
export const AIS = [
  { id: 'claude-code', name: 'Claude Code', look: 'terminal' },
  { id: 'cursor', name: 'Cursor', look: 'editor' },
  { id: 'codex', name: 'Codex', look: 'chat' },
] as const

export type DemoAi = (typeof AIS)[number]

/** The PC of the check_pc line: an example, never the visitor's own. */
export const EXAMPLE_PC = { os: 'win', brand: 'nvidia', vram: 8, ram: 16 } as const

/** Connector tools, in the order the script calls them (`packages/cli/src/mcp/tools.ts`). */
export const TOOLS = ['search_catalog', 'check_pc', 'install_plan', 'open_in_app'] as const

export interface DemoCall {
  tool: (typeof TOOLS)[number]
  result: string
}

/** A step of the real work after the second message: a skill, an MCP server or a tool, and what it did. */
export interface DemoStep {
  by: ExampleStep['by']
  name: string
  did: string
}

export interface DemoScript {
  pack: Pack
  items: Item[]
  request: string
  calls: DemoCall[]
  /** The second message: what to make with the pack (the real prompt, shortened). */
  next: string
  /** What really made the result, in order (`EXAMPLES[].steps`). */
  steps: DemoStep[]
}

/** How the example PC runs each item of the list, with the core's verdict (a Claude add-on counts as running well). */
export function exampleVerdicts(items: readonly Item[]): { ok: number; slow: number; no: number } {
  const out = { ok: 0, slow: 0, no: 0 }
  for (const m of items) {
    const k = verdictCode(m, EXAMPLE_PC, itemById).k
    out[k === 'ok' || k === 'addon' ? 'ok' : k === 'slow' ? 'slow' : 'no']++
  }
  return out
}

const listOf = (names: string[], lang: string) =>
  typeof Intl.ListFormat === 'function' ? new Intl.ListFormat(lang === 'en' ? 'en' : 'pt-BR', { type: 'conjunction' }).format(names) : names.join(', ')

/** The lines of the conversation for a scenario, in the page language. The pack must exist in the catalog. */
export function buildScript(scenario: Scenario, T: Translator): DemoScript {
  const pack = packById(scenario.example.pack)
  if (!pack) throw new Error(`demo: pack ${scenario.example.pack} is not in the catalog`)
  const items = pack.mods.flatMap((id) => itemById(id) ?? [])
  const n = items.length
  const v = exampleVerdicts(items)
  const verdictText =
    v.ok === n
      ? T.tn('demo.allOk', n)
      : [v.ok && T.t('pcs.ok', { n: v.ok }), v.slow && T.t('pcs.slow', { n: v.slow }), v.no && T.t('pcs.no', { n: v.no })].filter(Boolean).join(', ')
  return {
    pack,
    items,
    request: T.t(scenario.request),
    calls: [
      { tool: 'search_catalog', result: T.tn('demo.found', n, { pack: T.tx(pack, 'name') || pack.name }) },
      { tool: 'check_pc', result: T.t('demo.pcLine', { pc: T.t('demo.pc', { vram: EXAMPLE_PC.vram, ram: EXAMPLE_PC.ram }), v: verdictText }) },
      { tool: 'install_plan', result: T.t('demo.plan', { list: listOf(items.map((m) => T.name(m)), T.lang) }) },
      { tool: 'open_in_app', result: T.tn('demo.sent', n) },
    ],
    next: T.t(scenario.next),
    steps: scenario.example.steps.map((x) => ({ by: x.by, name: x.name, did: T.en ? x.did[1] : x.did[0] })),
  }
}

const typing = (text: string) => Math.max(14, Math.min(34, 1500 / Math.max(1, text.length)))

/**
 * When each part of the script shows, in ms from the start: the request typed in, each call (running, then done), the
 * second message typed in, each step of the real work, the result built (`build`: it appears, still being made) and
 * shown (`media`: the clip plays).
 */
export function timeline(script: DemoScript) {
  const perChar = typing(script.request)
  const typed = Math.round(perChar * script.request.length)
  const calls = script.calls.map((_, i) => {
    const start = typed + 350 + i * 850
    return { start, done: start + 550 }
  })
  const nextStart = (calls.at(-1)?.done ?? typed) + 700
  const perChar2 = typing(script.next)
  const nextTyped = nextStart + Math.round(perChar2 * script.next.length)
  const steps = script.steps.map((_, i) => {
    const start = nextTyped + 400 + i * 620
    return { start, done: start + 420 }
  })
  const build = (steps.at(-1)?.done ?? nextTyped) + 380
  const media = build + 1900
  return { perChar, typed, calls, nextStart, perChar2, nextTyped, steps, build, media, end: media + 8600 }
}

export type Timeline = ReturnType<typeof timeline>
