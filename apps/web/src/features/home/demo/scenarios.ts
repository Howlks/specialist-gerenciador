// Data of the hero's example conversation: the scenarios (each one a catalog pack, by id), the AIs and the example PC.
// The script is built from the catalog, so the pack name, the item names and the counts follow it.
import { verdictCode } from '@specialist-agent/core/hardware'
import { itemById, packById, type Item, type Pack } from '@/lib/catalog'
import type { Key } from '@/lib/i18n/texts'
import type { Translator } from '@/lib/i18n/translate'

export type ScenarioId = 'site-3d' | 'dub' | 'godot' | 'local'

export interface Scenario {
  id: ScenarioId
  /** Catalog pack the AI finds for the request. */
  pack: string
  label: Key
  request: Key
  /** Closing line: what to ask next. */
  next: Key
  /** What the clip shows (the caption). */
  caption: Key
}

export const SCENARIOS: readonly Scenario[] = [
  { id: 'site-3d', pack: 'agencia', label: 'demo.s.site3d', request: 'demo.r.site3d', next: 'demo.n.site3d', caption: 'demo.cap.site3d' },
  { id: 'dub', pack: 'dublagem', label: 'demo.s.dub', request: 'demo.r.dub', next: 'demo.n.dub', caption: 'demo.cap.dub' },
  { id: 'godot', pack: 'jogos-godot', label: 'demo.s.godot', request: 'demo.r.godot', next: 'demo.n.godot', caption: 'demo.cap.godot' },
  { id: 'local', pack: 'imagem', label: 'demo.s.local', request: 'demo.r.local', next: 'demo.n.local', caption: 'demo.cap.local' },
]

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

export interface DemoScript {
  pack: Pack
  items: Item[]
  request: string
  calls: DemoCall[]
  closing: string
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
  const pack = packById(scenario.pack)
  if (!pack) throw new Error(`demo: pack ${scenario.pack} is not in the catalog`)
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
    closing: T.t(scenario.next),
  }
}

/** When each part of the script shows, in ms from the start: typing, each call (running, then done), the clip and the closing line. */
export function timeline(script: DemoScript) {
  const perChar = Math.max(14, Math.min(34, 1500 / Math.max(1, script.request.length)))
  const typed = Math.round(perChar * script.request.length)
  const calls = script.calls.map((_, i) => {
    const start = typed + 350 + i * 850
    return { start, done: start + 550 }
  })
  const media = (calls.at(-1)?.done ?? typed) + 300
  const closing = media + 4200
  return { perChar, typed, calls, media, closing, end: closing + 3800 }
}

export type Timeline = ReturnType<typeof timeline>
