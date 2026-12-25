// How much of Claude Code's context the installed items take before the first message (manager/usage.md R24 to R27).
// One table of context windows by model; the manager's screens and any other place read it from here.

export const SMALL_WINDOW = 200_000
export const LARGE_WINDOW = 1_000_000
/** The windows the person can pick by hand (usage.md R27). */
export const CONTEXT_WINDOWS = [SMALL_WINDOW, LARGE_WINDOW] as const
export type ContextWindowSize = (typeof CONTEXT_WINDOWS)[number]

export type ModelFamily = 'fable' | 'mythos' | 'opus' | 'sonnet' | 'haiku'

/** Where the windows come from and when they were last checked there (usage.md R25). */
export const CONTEXT_WINDOW_SOURCES = {
  checkedOn: '2026-12-24',
  /** The window of each model on the Claude API. */
  models: 'https://platform.claude.com/docs/en/models/overview',
  /** What Claude Code gives each model, the `[1m]` suffix and CLAUDE_CODE_DISABLE_1M_CONTEXT. */
  claudeCode: 'https://code.claude.com/docs/en/model-config',
} as const

/**
 * The documented windows (usage.md R25): from `largeFrom` on, the family has 1,000,000 tokens (null: every version);
 * the versions in `largeWithSuffix` have it only with the `[1m]` suffix; every other version has 200,000.
 */
export const CONTEXT_WINDOW_TABLE: readonly { family: ModelFamily; largeFrom: string | null; largeWithSuffix: readonly string[] }[] = [
  { family: 'fable', largeFrom: null, largeWithSuffix: [] },
  { family: 'mythos', largeFrom: null, largeWithSuffix: [] },
  { family: 'opus', largeFrom: '4.7', largeWithSuffix: ['4.6'] },
  { family: 'sonnet', largeFrom: '5', largeWithSuffix: ['4.6'] },
  { family: 'haiku', largeFrom: '5.5', largeWithSuffix: [] },
]

/** Why the window has its size: the table, the `[1m]` suffix, an older model, the switch in settings, or a model the table does not know. */
export type WindowReason = 'model' | 'suffix' | 'older' | 'disabled' | 'unknown' | 'none'

export interface ParsedModel {
  family: ModelFamily
  /** [major, minor]; null for an alias without a version (`opus`). */
  version: [number, number] | null
  suffix1m: boolean
}

const FAMILY = '(fable|mythos|opus|sonnet|haiku)'
/** `claude-opus-4-7`, `claude-sonnet-4-5-20250929`, `us.anthropic.claude-sonnet-4-6-v1:0`, `opus`. */
const NEW_ORDER = new RegExp(`${FAMILY}(?:[-_.]?(\\d{1,2})(?:[-.](\\d{1,2})(?!\\d))?)?`)
/** `claude-3-5-sonnet-20241022`, `claude-3-opus-20240229`. */
const OLD_ORDER = new RegExp(`(?:^|[^\\d])(\\d)(?:[-.](\\d))?-${FAMILY}`)

/** Reads a model id in the forms Claude Code accepts; null when it names no Claude family. */
export function parseModel(id: string | null | undefined): ParsedModel | null {
  if (!id || typeof id !== 'string') return null
  const text = id.trim().toLowerCase()
  const suffix1m = /\[1m\]\s*$/.test(text)
  const bare = text.replace(/\[1m\]\s*$/, '')
  const old = OLD_ORDER.exec(bare)
  if (old) return { family: old[3] as ModelFamily, version: [Number(old[1]), Number(old[2] || 0)], suffix1m }
  const m = NEW_ORDER.exec(bare)
  if (!m) return null
  // A number of 8 digits is a date, never a version: the regex already stops at 2 digits.
  const version: [number, number] | null = m[2] ? [Number(m[2]), Number(m[3] || 0)] : null
  return { family: m[1] as ModelFamily, version, suffix1m }
}

const versionOf = (v: string): [number, number] => {
  const [a = '0', b = '0'] = v.split('.')
  return [Number(a), Number(b)]
}
const atLeast = (v: [number, number], min: [number, number]) => v[0] > min[0] || (v[0] === min[0] && v[1] >= min[1])
const same = (v: [number, number], w: [number, number]) => v[0] === w[0] && v[1] === w[1]

/** The window of a model (usage.md R25). `disable1m`: `CLAUDE_CODE_DISABLE_1M_CONTEXT` is on in Claude Code's settings. */
export function contextWindowFor(model: string | null | undefined, { disable1m = false }: { disable1m?: boolean } = {}): { window: ContextWindowSize; reason: WindowReason } {
  if (disable1m) return { window: SMALL_WINDOW, reason: 'disabled' }
  if (!model || !String(model).trim()) return { window: LARGE_WINDOW, reason: 'none' }
  const p = parseModel(model)
  const row = p && CONTEXT_WINDOW_TABLE.find((r) => r.family === p.family)
  if (!p || !row || !p.version) return { window: LARGE_WINDOW, reason: 'unknown' }
  if (row.largeFrom === null || atLeast(p.version, versionOf(row.largeFrom))) return { window: LARGE_WINDOW, reason: 'model' }
  if (p.suffix1m && row.largeWithSuffix.some((v) => same(p.version!, versionOf(v)))) return { window: LARGE_WINDOW, reason: 'suffix' }
  return { window: SMALL_WINDOW, reason: 'older' }
}

/** What Claude Code's `settings.json` says about the model: the `model` field and the 1M switch in `env` (usage.md R26). */
export function contextModelFrom(settings: unknown): { model: string | null; disable1m: boolean } {
  const s = settings && typeof settings === 'object' && !Array.isArray(settings) ? (settings as Record<string, unknown>) : {}
  const model = typeof s.model === 'string' && s.model.trim() ? s.model.trim().slice(0, 200) : null
  const env = s.env && typeof s.env === 'object' && !Array.isArray(s.env) ? (s.env as Record<string, unknown>) : {}
  const flag = env.CLAUDE_CODE_DISABLE_1M_CONTEXT
  const disable1m = flag === true || flag === 1 || (typeof flag === 'string' && /^(1|true)$/i.test(flag.trim()))
  return { model, disable1m }
}

/** The share of the window, in whole percent; `under1` when there is something but it rounds to 0 (usage.md R24). */
export function contextShare(tokens: number, window: number): { percent: number; under1: boolean } {
  if (!(tokens > 0) || !(window > 0)) return { percent: 0, under1: false }
  const exact = (tokens * 100) / window
  return exact < 1 ? { percent: 0, under1: true } : { percent: Math.round(exact), under1: false }
}

/** A window the person picked (the `contextWindow` setting), or null for "from the model". */
export const isContextWindow = (v: unknown): v is ContextWindowSize => (CONTEXT_WINDOWS as readonly unknown[]).includes(v)
