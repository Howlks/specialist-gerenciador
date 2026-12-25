// The "Perfis" screen (manager/profiles-screen.md): what each AI loads in every conversation, the profiles, and the jobs
// that apply one or go back. The rules and the files are the specialist-context library's, through packages/core; the agent
// chooses the fields the window receives (never a path to follow, a lever, instructions or a connector's description, which
// may carry a secret) and runs each change of the AIs' files as a queue job, only for the plan the window showed.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { AI_LABEL, INSTALL_AIS } from '@specialist-agent/core/ais'
import { itemsBehind } from '@specialist-agent/core/connector-items'
import { type ContextController, type Judged, type MeasuredTools, createContextController, judged } from '@specialist-agent/core/node/context-controller'
import { homeTilde, inLanguage } from '@specialist-agent/core/node/security-report'
import { type Ai, type ChangeResult, type ContextItem, DEFAULT_PROFILE_IDS, HOME_FOLDER, PROFILES_FILE, type Profile, RESERVED_PROFILE_IDS, enabledSecurity, filesThatChange, isProfileId, pinMatch } from 'specialist-context'
import { withNewer } from '@specialist-agent/core/newer-types'
import type { Catalog } from '../shared/catalog.ts'
import type { AiContextView, ChangeIds, ChangeItem, Lang, ProfileChange, ProfileDraft, ProfileRequest, ProfileSaved, ProfileView, ProfilesView } from '../shared/types.ts'
import type { Ctx } from './env.ts'
import type { RunStep } from './jobs.ts'
import { type AgentPolicy, PolicyRefused, createPolicy } from './policy.ts'
import { texts } from './lang.ts'

const MAX_ADVICE = 8
const costOf = (i: ContextItem) => i.cost ?? i.tokens
const reason = (e: unknown) => (e instanceof Error ? e.message : String(e))

const words = (v: unknown, max: number, valid: (x: string) => boolean): string[] | null => {
  if (!Array.isArray(v) || v.length > max) return null
  return v.every((x) => typeof x === 'string' && valid(x)) ? [...new Set(v as string[])] : null
}
const shortWord = (x: string) => x.length >= 1 && x.length <= 24 && !/\s/.test(x)
const itemName = (x: string) => x.trim() !== '' && x.length <= 200
// Shown as text in the window and in the terminal: no control characters.
const line = (v: unknown, max: number): string | null => {
  const s = typeof v === 'string' ? v.trim() : ''
  return s && s.length <= max && !/\p{Cc}/u.test(s) ? s : null
}

/** The tools chosen per connector: each list has at least one (core/per-tool-profile.md R1). Undefined: not sent; null: refused. */
function readTools(v: unknown): Record<string, string[]> | null | undefined {
  if (v === undefined) return undefined
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const entries = Object.entries(v)
  if (entries.length > 200) return null
  const read = entries.map(([name, list]) => [name, itemName(name) ? words(list, 1000, itemName) : null] as const)
  return read.every((x): x is readonly [string, string[]] => !!x[1]?.length) ? Object.fromEntries(read) : null
}

/** A profile the window sends, by its strict shape (R7); null: refused. */
export function readDraft(v: unknown): ProfileDraft | null {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
  const name = line(o.name, 40)
  const description = line(o.description, 280)
  const keywords = words(o.keywords, 60, shortWord)
  const categories = words(o.categories, 20, shortWord)
  const include = words(o.include, 500, itemName)
  const exclude = words(o.exclude, 500, itemName)
  const tools = readTools(o.tools)
  if (!isProfileId(o.id) || RESERVED_PROFILE_IDS.includes(o.id) || !name || !description || !keywords || !categories || !include || !exclude || tools === null) return null
  return { id: o.id, name, description, keywords, categories, include, exclude, ...(tools ? { tools } : {}) }
}

/** The changes of connector tools the window showed; undefined: none, null: another shape. */
function readToolChanges(v: unknown): ChangeIds['tools'] | null {
  if (v === undefined) return undefined
  if (!Array.isArray(v) || v.length > 500) return null
  const out: NonNullable<ChangeIds['tools']> = []
  for (const x of v as unknown[]) {
    const { connector, on, total, off } = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
    const names = words(off, 5000, itemName)
    if (typeof connector !== 'string' || !itemName(connector) || !Number.isSafeInteger(on) || !Number.isSafeInteger(total) || !names) return null
    out.push({ connector, on: on as number, total: total as number, off: names })
  }
  return out
}

/** What the window showed: what the job may enable, stash and turn off in a connector; null: another shape. */
export function readIds(v: unknown): ChangeIds | null {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  const enable = words(o.enable, 5000, itemName)
  const store = words(o.store, 5000, itemName)
  const tools = readToolChanges(o.tools)
  return enable && store && tools !== null ? { enable, store, ...(tools ? { tools } : {}) } : null
}

export const readAiName = (v: unknown): Ai | null => INSTALL_AIS.find((ai) => ai === v) ?? null

/** `{ profile: { id, ai } }` or `{ restore: { ai } }`, and nothing else (core/profile-requests.md R1); null: another shape. */
export function readProfileRequest(v: unknown): ProfileRequest | null {
  const only = (x: unknown, keys: string): Record<string, unknown> | null => (x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).sort().join() === keys ? (x as Record<string, unknown>) : null)
  const p = only(only(v, 'profile')?.profile, 'ai,id')
  const r = only(only(v, 'restore')?.restore, 'ai')
  const ai = readAiName((p ?? r)?.ai)
  if (!ai) return null
  if (!p) return { restore: { ai } }
  return isProfileId(p.id) ? { profile: { id: p.id, ai } } : null
}

/** The connector tools a change turns off, and the connectors that get theirs back. */
function toolsOf({ toolFilters: f }: ChangeResult): NonNullable<ProfileChange['tools']> {
  return f ? [...f.filtered.map((x) => ({ connector: x.connector, on: x.enabled.length, total: x.total, off: x.disabled.map((d) => d.name) })), ...f.released.map((connector) => ({ connector, on: 0, total: 0, off: [] }))] : []
}

const mark = ({ enable, store, tools = [] }: ChangeIds) =>
  JSON.stringify([[...enable].sort(), [...store].sort(), tools.map((x) => JSON.stringify([x.connector, x.on, x.total, [...x.off].sort()])).sort()])

export interface ProfilesDeps {
  ctx: Pick<Ctx, 'home' | 'env' | 'os'>
  catalog: () => Catalog | null
  /** The team policy of this computer (core/team-policy.md R15). Without it, the one of `ctx`. */
  policy?: AgentPolicy
}

export function createProfiles({ ctx, catalog, policy: given }: ProfilesDeps) {
  const policy = given ?? createPolicy({ ctx, byId: () => Object.fromEntries([...(catalog()?.items ?? []), ...(catalog()?.newer ?? [])].map((m) => [m.id, m])) })
  const linked = (items: readonly ContextItem[]) => items.flatMap(itemsBehind)
  /** A profile never turns on what the policy refuses nor stashes what it requires: the whole change stops. */
  const stopsOf = (r: ChangeResult) => (r.enable.length || r.store.length ? policy.stops({ enable: linked(r.enable), leave: linked(r.store) }) : [])
  const controller = (): ContextController => createContextController({ home: ctx.home, project: null, env: ctx.env, os: ctx.os, catalog: catalog() })
  const profilesFile = () => join(ctx.home, HOME_FOLDER, PROFILES_FILE)
  const tilde = (p: string) => homeTilde(p, ctx.home)

  /**
   * One read of the screen asks for each AI's inventory once per profile: the adapters answer the first one again, as a
   * copy, because the controller writes its own marks on the items.
   */
  function readingOnce(): ContextController {
    const ctl = controller()
    for (const ai of INSTALL_AIS) {
      const adapter = ctl.adapters[ai]
      const read = adapter.inventory
      let first: ContextItem[] | null = null
      adapter.inventory = (m) => structuredClone((first ??= read(m)))
    }
    return ctl
  }

  /** The profiles.json there is and does not read as an object: every write is refused, and the screen says so (R14). */
  function unreadable(): string | null {
    const file = profilesFile()
    if (!existsSync(file)) return null
    try {
      const v: unknown = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
      return v && typeof v === 'object' && !Array.isArray(v) ? null : tilde(file)
    } catch {
      return tilde(file)
    }
  }

  const toolsIn = (m: MeasuredTools | undefined) => (m ? { tools: m.tools, ...(m.namesOnly ? { namesOnly: true } : {}) } : {})
  const changeItem = (i: ContextItem): ChangeItem => ({ id: i.id, name: i.name, kind: i.kind, tokens: costOf(i) })

  /** Everything the screen shows; reads only (R2 to R6). An AI that cannot be read is left out, and the others stay. */
  function view(lang: Lang): ProfilesView {
    return inLanguage(lang, () => {
      const ctl = readingOnce()
      const config = ctl.profilesConfig()
      const pinned = pinMatch(config.pinned)
      const summaries = ctl.present().flatMap((ai) => {
        try {
          return ctl.context([ai])
        } catch {
          return []
        }
      })
      const advice = ctl.recommendations(summaries)
      const measured = Object.fromEntries(summaries.map((s) => [s.ai, ctl.profileTools(s.ai)]))
      const ais: AiContextView[] = summaries.map((s) => ({
        ai: s.ai,
        toolFilter: !!measured[s.ai],
        total: s.total,
        budget: config.budget?.[s.ai] ?? null,
        library: s.library,
        profile: s.profile,
        advice: advice.filter((r) => r.ai === s.ai).slice(0, MAX_ADVICE).map(({ text, command, savings }) => ({ text, savings, ...(command ? { command: `specialist-agent ${command}` } : {}) })),
        items: s.items.map((i) => ({
          id: i.id,
          name: i.name,
          kind: i.kind,
          tokens: costOf(i),
          enabled: i.enabled,
          manageable: i.manageable,
          ...(i.kind === 'mcp' && (i.estimated ?? !i.tools) ? { estimated: true } : {}),
          ...(i.inLibrary ? { stored: true } : {}),
          ...toolsIn(measured[s.ai]?.[i.id]),
          ...(i.manageable && pinned(i) ? { pinned: true } : {}),
          ...(i.kind === 'plugin' && i.hasHooks ? { hooks: true } : {}),
          ...(i.reason ? { reason: i.reason } : {}),
        })),
      }))
      const profiles = ctl.profiles().map((p): ProfileView => {
        const own = Object.hasOwn(config.profiles, p.id)
        const by: ProfileView['by'] = {}
        for (const s of summaries) {
          const plan = ctl.profilePlan(p.id, s.ai)
          by[s.ai] = {
            on: s.items.filter((i) => i.manageable && i.enabled).length - plan.store.length + plan.enable.length,
            savings: plan.store.reduce((n, i) => n + i.tokens, 0) - plan.enable.reduce((n, i) => n + costOf(i), 0),
          }
        }
        return {
          id: p.id,
          name: p.name,
          description: p.description,
          origin: !DEFAULT_PROFILE_IDS.includes(p.id) ? 'yours' : own ? 'changed' : 'default',
          keywords: p.keywords,
          categories: p.categories,
          include: p.include,
          exclude: p.exclude,
          tools: p.tools ?? {},
          activeIn: summaries.filter((s) => s.profile === p.id).map((s) => s.ai),
          by,
        }
      })
      return { ais, profiles, pinned: config.pinned, error: unreadable() }
    })
  }

  /** The profile the draft would become: what the window does not edit (the theme's items) or did not send (the connector tools) stays as it is. */
  function complete(ctl: ContextController, d: ProfileDraft): Profile {
    const now = ctl.profiles().find((p) => p.id === d.id)
    const tools = d.tools ?? now?.tools
    return { ...d, catalogItems: now?.catalogItems ?? [], ...(tools ? { tools } : {}) }
  }

  function change(ctl: ContextController, r: ChangeResult): ProfileChange {
    const total = ctl.context([r.ai])[0]?.total ?? 0
    const stops = stopsOf(r)
    const cat = catalog()
    const f = r.toolFilters
    const tools = toolsOf(r)
    return {
      ...(tools.length ? { tools } : {}),
      ...(f?.whole.length ? { whole: f.whole.map((x) => ({ connector: x.connector, reason: x.reason })) } : {}),
      ...(f?.unknown.length ? { unknown: f.unknown } : {}),
      enable: r.enable.map(changeItem),
      store: r.store.map(changeItem),
      pinned: r.pinned.map(changeItem),
      savings: r.savings,
      total: total - r.savings,
      budget: ctl.profilesConfig().budget?.[r.ai] ?? null,
      restart: r.restartNeeded,
      files: filesThatChange(r, ctl.library.folder).map(tilde),
      security: cat ? enabledSecurity(r.enable, withNewer(cat) as unknown as Parameters<typeof enabledSecurity>[1]) : null,
      ...(stops.length ? { stops } : {}),
    }
  }

  /** What applying would do, of a saved profile (its id) or of the draft in the editor; writes nothing (R9, R15). null: no such profile or AI. */
  function preview(target: string | ProfileDraft, ai: Ai, lang: Lang): ProfileChange | null {
    return inLanguage(lang, () => {
      const ctl = readingOnce()
      if (!ctl.present().includes(ai)) return null
      if (typeof target === 'string' && !ctl.profiles().some((p) => p.id === target)) return null
      return change(ctl, ctl.applyProfile(typeof target === 'string' ? target : complete(ctl, target), ai, { simulate: true }))
    })
  }

  /** What going back would do; null with no active profile in the AI (R17). */
  function restorePreview(ai: Ai, lang: Lang): ProfileChange | null {
    return inLanguage(lang, () => {
      const ctl = readingOnce()
      const r = ctl.present().includes(ai) ? ctl.restore(ai, { simulate: true }) : null
      return r && change(ctl, r)
    })
  }

  /** One item to the library, or back with `on` (manager/rules-and-overlap.md R7). null: it is not there to move. */
  function moveOne(ctl: ContextController, id: string, ai: Ai, on: boolean, how: Judged): ChangeResult | null {
    const item = ctl.present().includes(ai) ? ctl.items(ai).find((i) => i.id === id && (on ? i.inLibrary : i.manageable && i.enabled && !i.inLibrary)) : undefined
    if (!item) return null
    return (on ? ctl.unstore([item.storedRef ?? id], { ai, ...how }) : ctl.store([id], { ai, simulate: !!how.simulate }))[0] ?? null
  }

  function movePreview(id: string, ai: Ai, on: boolean, lang: Lang): ProfileChange | null {
    return inLanguage(lang, () => {
      const ctl = readingOnce()
      const r = moveOne(ctl, id, ai, on, { simulate: true })
      return r && change(ctl, r)
    })
  }

  /** Runs one write of profiles.json and answers with the screen read again, or with the reason nothing changed. */
  function write(lang: Lang, fn: (ctl: ContextController) => ProfileSaved | void): ProfileSaved {
    const broken = unreadable()
    if (broken) return { ok: false, code: 'unreadable', detail: broken }
    try {
      const refused = inLanguage(lang, () => fn(controller()))
      return refused ?? { ok: true, view: view(lang) }
    } catch (e) {
      return { ok: false, code: 'failed', detail: reason(e) }
    }
  }

  const save = (d: ProfileDraft, isNew: boolean, lang: Lang) =>
    write(lang, (ctl) => {
      if (isNew && ctl.profiles().some((p) => p.id === d.id)) return { ok: false, code: 'exists', detail: d.id }
      ctl.saveProfile(complete(ctl, d), { replace: !isNew })
    })

  const remove = (id: string, lang: Lang) =>
    write(lang, (ctl) => {
      const active = Object.entries(ctl.library.read().profiles).find(([, s]) => s?.active === id)
      if (active) return { ok: false, code: 'active', detail: AI_LABEL[active[0] as Ai] ?? active[0] }
      if (!Object.hasOwn(ctl.profilesConfig().profiles, id)) return { ok: false, code: 'default', detail: id }
      ctl.deleteProfile(id)
    })

  const pin = (name: string, on: boolean, lang: Lang) => write(lang, (ctl) => void (on ? ctl.pin([name]) : ctl.unpin([name])))
  const budget = (ai: Ai, tokens: number | null, lang: Lang) => write(lang, (ctl) => void ctl.setBudget(ai, tokens))

  /** Runs the change if it is still the one the window showed (R16); the library's own words go to the log when an item fails. */
  function step(label: string, lang: Lang, seen: ChangeIds, ai: Ai, run: (ctl: ContextController, how: Judged) => ChangeResult | null): RunStep {
    const T = texts(lang)
    return {
      k: 'fn',
      label,
      run: (log) =>
        inLanguage(lang, () => {
          const ctl = controller()
          const plan = run(ctl, { simulate: true })
          if (!plan || mark({ enable: plan.enable.map((i) => i.id), store: plan.store.map((i) => i.id), tools: toolsOf(plan) }) !== mark(seen)) {
            log('! ' + T.profileChanged)
            return { ok: false }
          }
          // The policy may have changed while the job waited.
          const stops = stopsOf(plan)
          if (stops.length) {
            for (const s of stops) log('! ' + s[lang])
            return { ok: false }
          }
          const r = run(ctl, judged(plan))!
          if (r.enable.length) log(T.profileOn(r.enable.map((i) => i.name).join(', ')))
          if (r.store.length) log(T.profileOff(r.store.map((i) => i.name).join(', ')))
          for (const x of r.errors) log(`! ${x.id}: ${x.error}`)
          log(T.profileSavings(r.savings))
          if (r.restartNeeded) log(T.newSession(AI_LABEL[ai]))
          return { ok: !r.errors.length }
        }),
    }
  }

  /** Before a job: the policy's 403 with the reasons. */
  function refuse(r: ChangeResult): void {
    const stops = stopsOf(r)
    if (stops.length) throw new PolicyRefused(stops)
  }

  /** The job that applies the profile (R16); null: no such profile, or the AI is not on this computer. */
  function applyJob(id: string, ai: Ai, seen: ChangeIds, lang: Lang): { title: string; steps: RunStep[]; target: string } | null {
    return inLanguage(lang, () => {
      const ctl = controller()
      const p = ctl.profiles().find((x) => x.id === id)
      if (!p || !ctl.present().includes(ai)) return null
      refuse(ctl.applyProfile(id, ai, { simulate: true }))
      const title = texts(lang).profileApply(p.name, AI_LABEL[ai])
      const target = `profile:${ai}`
      return { title, target, steps: [{ k: 'header', key: target, label: title }, step(title, lang, seen, ai, (c, how) => c.applyProfile(id, ai, how))] }
    })
  }

  /** The job that goes back to the state before the first profile (R17); null with no active profile in the AI. */
  function restoreJob(ai: Ai, seen: ChangeIds, lang: Lang): { title: string; steps: RunStep[]; target: string } | null {
    const ctl = controller()
    if (!ctl.library.read().profiles[ai]) return null
    const plan = inLanguage(lang, () => ctl.restore(ai, { simulate: true }))
    if (plan) refuse(plan)
    const title = texts(lang).profileRestore(AI_LABEL[ai])
    const target = `profile:${ai}`
    return { title, target, steps: [{ k: 'header', key: target, label: title }, step(title, lang, seen, ai, (c, how) => c.restore(ai, how))] }
  }

  /** Whether the request can be shown: a known profile, an AI of this computer and, to go back, an active profile. Reads only. */
  function canShow(r: ProfileRequest): boolean {
    const ctl = controller()
    if ('restore' in r) return ctl.present().includes(r.restore.ai) && !!ctl.library.read().profiles[r.restore.ai]
    return ctl.present().includes(r.profile.ai) && ctl.profiles().some((p) => p.id === r.profile.id)
  }

  /** The job that stores one item or brings it back; null: it is not there to move. */
  function moveJob(id: string, ai: Ai, on: boolean, seen: ChangeIds, lang: Lang): { title: string; steps: RunStep[]; target: string } | null {
    return inLanguage(lang, () => {
      const plan = moveOne(controller(), id, ai, on, { simulate: true })
      if (!plan) return null
      refuse(plan)
      const T = texts(lang)
      const name = [...plan.enable, ...plan.store][0]?.name ?? id
      const title = on ? T.libraryReturn(name, AI_LABEL[ai]) : T.libraryStore(name, AI_LABEL[ai])
      const target = `library:${id}`
      return { title, target, steps: [{ k: 'header', key: target, label: title }, step(title, lang, seen, ai, (c, how) => moveOne(c, id, ai, on, how))] }
    })
  }

  return { canShow, movePreview, moveJob, view, preview, restorePreview, save, remove, pin, budget, applyJob, restoreJob }
}

export type Profiles = ReturnType<typeof createProfiles>
