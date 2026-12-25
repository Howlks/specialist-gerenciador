// The "Perfis" screen in the demo: the real profile rules (specialist-context/browser) over the sample entries, kept in
// memory. Nothing is read from or written to the computer.
import { DEFAULT_PROFILE_IDS, defaultProfiles, matches, mergeProfiles, type Ai, type Catalog as LibraryCatalog, type Profile, type ProfilesConfig } from 'specialist-context/browser'
import { type InstallAi, canFilterTools } from '@specialist-agent/core/ais'
import { localize } from '@specialist-agent/core/catalog'
import type { SaCalls } from '../../../../shared/api'
import type { Catalog, CatalogItem } from '../../../../shared/catalog'
import { type PolicyFiles, policyStops } from '../../../../shared/policy'
import type { ChangeIds, ChangeItem, Entry, Job, Lang, ProfileChange, ProfileDraft, ProfileSaved, ProfilesView } from '../../../../shared/types'
import { AI_LABEL, ENTRY_AIS, isAgentEntry } from '../../state/derived'

type ProfileCalls = Pick<SaCalls, 'profiles' | 'profilePreview' | 'restorePreview' | 'profileSave' | 'profileDelete' | 'profilePin' | 'budgetSave' | 'profileApply' | 'profileRestore' | 'sessions'>

interface Deps {
  cat: Catalog
  byId: Record<string, CatalogItem>
  policy: PolicyFiles
  entries: () => Entry[]
  en: () => boolean
  run: (kind: Job['kind'], title: string, target: string, done: () => void) => Promise<Job>
}

/** Where each AI keeps its connectors; the tools that are off go into the same file, except in Claude Code. */
const SERVERS: Record<InstallAi, string> = {
  claude: '~/.claude.json',
  cursor: '~/.cursor/mcp.json',
  codex: '~/.codex/config.toml',
  antigravity: '~/.gemini/config/mcp_config.json',
  vscode: '~/.copilot/mcp-config.json',
  'gemini-cli': '~/.gemini/settings.json',
  windsurf: '~/.config/devin/mcp_config.json',
  opencode: '~/.config/opencode/opencode.json',
}
const filterFile = (ai: Ai) => (ai === 'claude' ? '~/.claude/settings.json' : SERVERS[ai as InstallAi])

const EXTRA: { ai: Ai; id: string; name: string; kind: string; tokens: number }[] = [{ ai: 'claude', id: 'claude:instructions:CLAUDE.md', name: 'CLAUDE.md', kind: 'instructions', tokens: 640 }]

/** The library writes its texts in the language of SPECIALIST_LANG, or else of the system: a browser has only the second one. */
function inWindowLanguage<T>(lang: Lang, fn: () => T): T {
  const g = globalThis as { process?: { env?: Record<string, string | undefined> } }
  const before = g.process
  g.process = { ...before, env: { ...before?.env, SPECIALIST_LANG: lang } }
  try {
    return fn()
  } finally {
    if (before) g.process = before
    else delete g.process
  }
}

/** The name it was installed with: a profile and a pin say that one, never the catalog's. */
const installed = (e: Entry) => (e.source === 'plugin' ? e.id.split('@')[0]! : e.itemId ? e.id : e.name)

export function demoProfiles({ cat, byId, policy, entries, en, run }: Deps): ProfileCalls {
  const config: ProfilesConfig = { version: 1, pinned: [], profiles: {}, budget: { claude: 6000 } }
  const active: Partial<Record<Ai, { id: string; before: Set<string> }>> = {}
  const list = () => mergeProfiles(inWindowLanguage(en() ? 'en' : 'pt', () => defaultProfiles(cat as unknown as LibraryCatalog)), config)
  const of = (ai: Ai) => entries().filter((e) => e.ai === ai && (['plugin', 'skill', 'mcp'].includes(e.source) || isAgentEntry(e)))
  // Measured connectors: the catalog's list of their tools, with a sample weight for each (R20).
  const filters: Partial<Record<Ai, Record<string, string[]>>> = {}
  const toolsOf = (e: Entry) => {
    const list = e.source === 'mcp' && e.transport === 'stdio' && canFilterTools(e.ai!) ? (byId[e.itemId ?? '']?.tools ?? []) : []
    const own = Math.floor((e.tokens ?? 0) / Math.max(1, list.length))
    return list.map((x, i) => ({ name: x.name, tokens: own + ((i * 37) % 90) - 45, on: true }))
  }
  const kept = (e: Entry, tools: Record<string, string[]> | undefined) => {
    const key = Object.keys(tools ?? {}).find((k) => k.toLowerCase() === installed(e).toLowerCase())
    const list = toolsOf(e)
    return key === undefined || !list.length ? null : { on: list.filter((x) => tools![key]!.includes(x.name)), off: list.filter((x) => !tools![key]!.includes(x.name)) }
  }
  const costWith = (e: Entry, tools: Record<string, string[]> | undefined) => fullCost(e) - (kept(e, tools)?.off.reduce((n, x) => n + x.tokens, 0) ?? 0)
  const cost = (e: Entry) => costWith(e, filters[e.ai!])
  const fullCost = (e: Entry) => e.tokens ?? (e.source === 'plugin' ? 180 + (e.inventory?.skills.length || 0) * 95 : e.source === 'mcp' ? 1500 : 60)
  const total = (ai: Ai) => of(ai).reduce((n, e) => n + (e.enabled === false ? 0 : cost(e)), 0) + EXTRA.filter((x) => x.ai === ai).reduce((n, x) => n + x.tokens, 0)
  const nameOf = (e: Entry) => (isAgentEntry(e) && byId[e.itemId ?? ''] ? localize(byId[e.itemId!]!, en() ? 'en' : 'pt').name : installed(e))
  const kindOf = (e: Entry) => (isAgentEntry(e) ? 'agent' : e.source)
  const item = (e: Entry): ChangeItem => ({ id: e.key, name: nameOf(e), kind: kindOf(e), tokens: cost(e) })
  const isPinned = (e: Entry) => config.pinned.includes(installed(e))
  const wanted = (p: Profile, e: Entry) => {
    const m = e.itemId ? byId[e.itemId] : undefined
    if (Object.keys(p.tools ?? {}).some((k) => k.toLowerCase() === installed(e).toLowerCase()) && !p.exclude.includes(installed(e))) return true
    return isPinned(e) || matches(p, { id: e.key, name: installed(e), description: e.description || m?.what || '', tags: m?.cats ?? [], ...(e.itemId ? { catalogId: e.itemId } : {}) })
  }
  function change(ai: Ai, on: (e: Entry) => boolean, tools?: Record<string, string[]>): ProfileChange {
    const all = of(ai).filter((e) => e.can.toggle)
    const enable = all.filter((e) => e.enabled === false && on(e))
    const store = all.filter((e) => e.enabled !== false && !on(e))
    const named = all.filter((e) => e.source === 'mcp' && !isPinned(e) && on(e) && Object.keys(tools ?? {}).some((k) => k.toLowerCase() === installed(e).toLowerCase()))
    const filtered = named.flatMap((e) => {
      const x = kept(e, tools)
      return x?.on.length ? [{ connector: installed(e), on: x.on.length, total: x.on.length + x.off.length, off: x.off.map((y) => y.name) }] : []
    })
    const released = Object.keys(filters[ai] ?? {}).filter((k) => !filtered.some((x) => x.connector === k)).map((connector) => ({ connector, on: 0, total: 0, off: [] }))
    const whole = named.filter((e) => !filtered.some((x) => x.connector === installed(e))).map((e) => ({ connector: installed(e), reason: !canFilterTools(ai) ? ('no-filter-in-ai' as const) : toolsOf(e).length ? ('no-known-tools' as const) : ('not-measured' as const) }))
    const after = all.filter(on).reduce((n, e) => n + (isPinned(e) ? fullCost(e) : costWith(e, tools)), 0)
    const savings = all.reduce((n, e) => n + (e.enabled === false ? 0 : cost(e)), 0) - after
    const linked = (list: Entry[]) => list.flatMap((e) => (e.itemId ? [e.itemId] : []))
    const stops = policyStops({ enable: linked(enable), leave: linked(store) }, byId, policy)
    const flagged = enable.flatMap((e) => {
      const level = e.itemId ? byId[e.itemId]?.security?.level : undefined
      return level === 'warning' || level === 'risk' ? [{ id: e.key, name: installed(e), seal: level }] : []
    })
    return {
      ...(filtered.length || released.length ? { tools: [...filtered, ...released] } : {}),
      ...(whole.length ? { whole } : {}),
      enable: enable.map(item),
      store: store.map(item),
      pinned: all.filter(isPinned).map(item),
      savings,
      total: total(ai) - savings,
      budget: config.budget?.[ai] ?? null,
      restart: filtered.length > 0 || released.length > 0 || [...enable, ...store].some((e) => e.source !== 'skill'),
      files: [...new Set([...[...enable, ...store].map((e) => (isAgentEntry(e) ? '~/.claude/agents' : e.source === 'skill' ? `~/.${ai}/skills/${e.id}` : e.source === 'plugin' ? '~/.claude/settings.json' : SERVERS[ai as InstallAi])), ...(filtered.length || released.length ? [filterFile(ai)] : [])]), '~/.specialist-agent/library'],
      security: { counts: { none: enable.filter((e) => !e.itemId).length }, flagged },
      ...(stops.length ? { stops } : {}),
    }
  }
  const back = (ai: Ai) => (active[ai] ? change(ai, (e) => active[ai]!.before.has(e.key)) : null)
  const setAll = (ai: Ai, ids: ChangeIds) => {
    for (const e of of(ai)) {
      const on = ids.enable.includes(e.key)
      if (!on && !ids.store.includes(e.key)) continue
      e.enabled = on
      e.stored = !on
      e.can = { ...e.can, remove: on, open: on && !!e.path }
    }
  }
  const view = (): ProfilesView => {
    const profiles = list()
    const ais = ENTRY_AIS.filter((ai) => of(ai).length).map((ai) => {
      const items = of(ai)
      const stored = items.filter((e) => e.enabled === false)
      const heavy = items.filter((e) => e.source === 'mcp' && e.enabled !== false && cost(e) >= 300)
      return {
        ai,
        toolFilter: canFilterTools(ai),
        total: total(ai),
        budget: config.budget?.[ai] ?? null,
        library: { items: stored.length, tokens: stored.reduce((n, e) => n + cost(e), 0) },
        profile: active[ai]?.id ?? null,
        advice: heavy.slice(0, 8).map((e) => ({
          text: en() ? `The ${installed(e)} connector puts ~${cost(e)} tokens in every conversation.` : `O conector ${installed(e)} põe ~${cost(e)} tokens em toda conversa.`,
          command: `specialist-agent library store ${ai}:mcp:${e.id}`,
          savings: cost(e),
        })),
        items: [
          ...items.map((e) => ({ id: e.key, name: nameOf(e), kind: kindOf(e), tokens: cost(e), enabled: e.enabled !== false, manageable: e.can.toggle, ...(e.enabled === false ? { stored: true } : {}), ...(toolsOf(e).length ? { tools: toolsOf(e) } : e.source === 'mcp' ? { estimated: true } : {}), ...(isPinned(e) ? { pinned: true } : {}) })),
          ...EXTRA.filter((x) => x.ai === ai).map((x) => ({ id: x.id, name: x.name, kind: x.kind, tokens: x.tokens, enabled: true, manageable: false, reason: en() ? 'Your own instructions' : 'As suas instruções' })),
        ].sort((x, y) => y.tokens - x.tokens),
      }
    })
    return {
      ais,
      pinned: [...config.pinned],
      error: null,
      profiles: profiles.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        keywords: p.keywords,
        categories: p.categories,
        include: p.include,
        exclude: p.exclude,
        tools: p.tools ?? {},
        origin: !DEFAULT_PROFILE_IDS.includes(p.id) ? ('yours' as const) : config.profiles[p.id] ? ('changed' as const) : ('default' as const),
        activeIn: ENTRY_AIS.filter((ai) => active[ai]?.id === p.id),
        by: Object.fromEntries(
          ais.map(({ ai }) => {
            const c = change(ai, (e) => wanted(p, e), p.tools)
            return [ai, { savings: c.savings, on: of(ai).filter((e) => e.can.toggle && e.enabled !== false).length + c.enable.length - c.store.length }]
          }),
        ),
      })),
    }
  }
  const full = (d: ProfileDraft): Profile => ({ ...d, catalogItems: list().find((p) => p.id === d.id)?.catalogItems ?? [] })
  const ok = (): ProfileSaved => ({ ok: true, view: view() })
  return {
    profiles: async () => view(),
    profilePreview: async (target, ai) => {
      const p = typeof target === 'string' ? list().find((x) => x.id === target) : full(target)
      return p ? change(ai, (e) => wanted(p, e), p.tools) : null
    },
    restorePreview: async (ai) => back(ai),
    profileSave: async (p, isNew) => {
      if (isNew && list().some((x) => x.id === p.id)) return { ok: false, code: 'exists', detail: p.id }
      config.profiles[p.id] = full(p)
      return ok()
    },
    profileDelete: async (id) => {
      const ai = ENTRY_AIS.find((x) => active[x]?.id === id)
      if (ai) return { ok: false, code: 'active', detail: AI_LABEL[ai] }
      delete config.profiles[id]
      return ok()
    },
    profilePin: async (name, on) => {
      config.pinned = on ? [...new Set([...config.pinned, name])] : config.pinned.filter((x) => x !== name)
      return ok()
    },
    budgetSave: async (ai, tokens) => {
      const { [ai]: _gone, ...rest } = config.budget ?? {}
      config.budget = tokens === null ? rest : { ...rest, [ai]: tokens }
      return ok()
    },
    profileApply: async (id, ai, shown) => {
      const p = list().find((x) => x.id === id)
      if (!p) return null
      return run('profile', en() ? `Apply the ${p.name} profile in ${AI_LABEL[ai]}` : `Aplicar o perfil ${p.name} no ${AI_LABEL[ai]}`, `profile:${ai}`, () => {
        active[ai] = { id, before: active[ai]?.before ?? new Set(of(ai).filter((e) => e.enabled !== false).map((e) => e.key)) }
        const c = change(ai, (e) => wanted(p, e), p.tools)
        filters[ai] = Object.fromEntries((c.tools ?? []).filter((x) => x.total).map((x) => [x.connector, p.tools![Object.keys(p.tools!).find((k) => k.toLowerCase() === x.connector.toLowerCase())!]!]))
        setAll(ai, shown)
      })
    },
    profileRestore: async (ai, shown) => {
      if (!active[ai]) return null
      return run('restore', en() ? `Take ${AI_LABEL[ai]} back to how it was before the profiles` : `Voltar o ${AI_LABEL[ai]} ao estado de antes dos perfis`, `profile:${ai}`, () => {
        delete active[ai]
        delete filters[ai]
        setAll(ai, shown)
      })
    },
    // One warm session, so the cache warning shows (cache-cost-warning.md R11).
    sessions: async () => ({ count: 1, tokens: 48200, sessions: [{ project: 'loja', tokens: 48200, expires: new Date(Date.now() + 200_000).toISOString() }] }),
  }
}
