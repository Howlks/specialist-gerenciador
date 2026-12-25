// "Regras e sobreposição" (manager/rules-and-overlap.md): the instruction and rule files each AI reads, the CLAUDE.md
// that makes Claude Code read a project's AGENTS.md, and a rule put in each AI or taken out. The rules are packages/core's; the agent finds the projects, names them
// by an id and shows paths with `~`.
import { createHash } from 'node:crypto'
import { isAdvancedItem, securityLevel } from '@specialist-agent/core/catalog'
import { createContextController } from '@specialist-agent/core/node/context-controller'
import { InstructionsError, planUnify, readInstructions, ruleInLibrary, writeUnify } from '@specialist-agent/core/node/instructions'
import { recordRemoval, removedRules } from '@specialist-agent/core/node/removals'
import { RuleSourceError, downloadRule, ruleStop } from '@specialist-agent/core/node/rule-source'
import { RuleError, applyRule, installedRules, parseRule, planRuleInstall, planRuleRemoval, ruleName, type Rule, type RulePlan } from '@specialist-agent/core/node/rules-install'
import { homeTilde, inLanguage } from '@specialist-agent/core/node/security-report'
import type { Catalog, CatalogItem } from '../shared/catalog.ts'
import { type PolicyFiles, policyStops } from '../shared/policy.ts'
import type { InstallAi, Lang, PlanRule, RuleApplyResult, RuleErrorCode, RulePlanResult, RulePlanView, RuleRequest, RulesView, UnifyResult } from '../shared/types.ts'
import { agentFileId } from './agent-sources.ts'
import { planRuleGoes, ruleGoes } from '../shared/rule-plan.ts'
import type { Ctx } from './env.ts'
import { foldersToRead } from './hooks.ts'
import type { RunStep } from './jobs.ts'
import { texts } from './lang.ts'
import { PolicyRefused } from './policy.ts'
import { readAiName } from './profiles.ts'

export interface RulesDeps {
  ctx: Ctx
  catalog: () => Catalog | null
  /** The project folders the usage index knows, read when the call comes. */
  projects: () => readonly string[]
  /** The team policy, read when the call comes. */
  policy?: () => PolicyFiles
  /** For tests: the download of a catalog rule. Undefined: no network. */
  fetch?: () => typeof fetch | undefined
}

type Refusal = { ok: false; error: RuleErrorCode; detail: string }
interface Prepared {
  env: Parameters<typeof applyRule>[0]
  plan: RulePlan
  rule: Rule | null
  warn: boolean
  stops: { pt: string; en: string }[]
  mark: string
}

/** A rule request by its strict shape; null when it is another thing. The text is judged by the core. */
export function readRuleRequest(v: unknown): RuleRequest | null {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const ais = Array.isArray(o.ais) ? [...new Set(o.ais)].map(readAiName) : []
  const project = o.project === null ? null : typeof o.project === 'string' && /^[0-9a-f]{16}$/.test(o.project) ? o.project : undefined
  if (!ais.length || ais.length > 20 || project === undefined) return null
  const where = { ais: ais.filter((x) => x !== null), project }
  if (where.ais.length !== ais.length) return null
  const name = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length <= 300
  if (o.do === 'remove') return name(o.name) ? { do: 'remove', name: o.name, ...where } : null
  const from = (o.from && typeof o.from === 'object' ? o.from : {}) as Record<string, unknown>
  if (o.do !== 'install') return null
  if (name(from.id)) return { do: 'install', from: { id: from.id }, ...where }
  return name(from.name) && typeof from.text === 'string' ? { do: 'install', from: { name: from.name, text: from.text }, ...where } : null
}

export function createRules({ ctx, catalog, projects, policy, fetch: network = () => fetch }: RulesDeps) {
  const tilde = (p: string) => homeTilde(p, ctx.home)
  const known = () => foldersToRead(projects(), ctx).map((path) => ({ id: agentFileId(path), path }))

  function unifyOf(folder: string): RulesView['unify'] {
    try {
      const p = planUnify(folder, ctx.home)
      return { status: p.status, file: tilde(p.file), text: p.text.trim() }
    } catch (e) {
      if (!(e instanceof InstructionsError)) throw e
      return e.code === 'unreadable' ? { status: 'unreadable', file: tilde(folder), text: e.message } : null
    }
  }

  const controller = (project: string | null) => createContextController({ home: ctx.home, project, env: ctx.env, os: ctx.os, catalog: catalog() })
  /** The last catalog rules downloaded: the bytes are the ones of each hash, so the confirmation does not download them again. */
  const downloaded = new Map<string, Rule>()
  async function textOf(item: CatalogItem): Promise<Rule> {
    // With the id: two rules may have the same text, and each one carries its name.
    const key = `${item.id}:${item.i.sha256}`
    const have = downloaded.get(key)
    if (have) return have
    const get = network()
    if (!get) throw new RuleSourceError('network', '')
    const rule = await downloadRule(item, { fetch: get })
    if (downloaded.size >= 50) downloaded.delete(downloaded.keys().next().value!)
    downloaded.set(key, rule)
    return rule
  }

  /** The rule and its plan, or why there is none. Writes nothing. Null: the project is no longer known. `written`: what the rules before it leave in their files; `failed`: the downloads that did not come. */
  async function prepare(r: RuleRequest, { written, failed }: { written?: ReadonlyMap<string, string>; failed?: ReadonlyMap<string, unknown> } = {}): Promise<Prepared | Refusal | null> {
    const project = r.project === null ? null : known().find((p) => p.id === r.project)
    if (project === undefined) return null
    const refuse = (error: RuleErrorCode, detail = ''): Refusal => ({ ok: false, error, detail })
    const id = r.do === 'install' && 'id' in r.from ? r.from.id : null
    const item = id === null ? undefined : catalog()?.items.find((m) => m.id === id && m.i.t === 'rulefile')
    if (id !== null && !item) return refuse('unknown', id)
    let rule: Rule | null = null
    let name: string
    let stops: Prepared['stops']
    try {
      if (item) {
        name = item.id
        const stop = ruleStop(item)
        if (stop) return refuse(stop)
      } else if (r.do === 'install' && 'text' in r.from) {
        rule = parseRule(ruleName(r.from.name), r.from.text)
        name = rule.name
      } else name = ruleName(r.do === 'remove' ? r.name : '')
      // The policy knows a rule of the person's only by its name, as in the terminal (core/team-policy.md R21).
      const judged = item ?? ({ id: name, name, repo: '', i: { t: 'info' } } as CatalogItem)
      stops = policy ? policyStops(r.do === 'install' ? { enable: [name] } : { leave: [name] }, { [name]: judged }, policy()) : []
      if (item && !stops.length) {
        if (failed?.has(item.id)) throw failed.get(item.id)
        rule = await textOf(item)
      }
    } catch (e) {
      if (e instanceof RuleSourceError) return refuse(e.code, e.message)
      if (e instanceof RuleError) return refuse(e.code === 'noFile' ? 'unreadable' : e.code, e.message)
      throw e
    }
    const ctl = controller(project?.path ?? null)
    if (!project && r.ais.includes('claude') && ruleInLibrary(ctl, name)) return refuse('stored', name)
    const wanted = { ais: r.ais.filter((ai) => ctl.present().includes(ai)), project: !!project, written }
    const env = ctl.environment
    const plan = stops.length ? { name, targets: [], problems: [] } : r.do === 'remove' ? planRuleRemoval(env, name, wanted) : planRuleInstall(env, rule!, wanted)
    return {
      env,
      plan,
      rule,
      stops,
      warn: !!item && (isAdvancedItem(item, catalog()?.packs ?? []) || securityLevel(item) === 'risk'),
      mark: createHash('sha256').update(JSON.stringify([r.do, rule?.text ?? '', plan])).digest('hex'),
    }
  }

  const viewOf = ({ plan, rule, stops, warn, mark }: Prepared): RulePlanView => ({
    name: plan.name,
    ...(rule ? { text: rule.text, tokens: rule.tokens } : {}),
    targets: plan.targets.map((t) => ({ ais: t.ais, file: tilde(t.file), action: t.action, shared: t.shared, ...(t.over ? { over: t.over } : {}), ...(t.hides ? { hides: tilde(t.hides) } : {}) })),
    problems: plan.problems.map((x) => ({ ...x, file: x.file && tilde(x.file) })),
    ...(stops.length ? { stops } : {}),
    ...(warn ? { warn: true } : {}),
    mark,
  })

  async function rulePlan(r: RuleRequest): Promise<RulePlanResult | null> {
    const p = await prepare(r)
    return !p || 'ok' in p ? p : { ok: true, plan: viewOf(p) }
  }

  /**
   * The rules of an install plan, for every conversation of its AI, each planned over what the ones before it leave: two
   * rules can go to the same file. `step` writes one of them, and only over the file the plan showed.
   */
  async function inPlan(ids: readonly string[], ai: InstallAi, lang: Lang): Promise<{ rules: PlanRule[]; step: (r: PlanRule) => RunStep }> {
    const T = texts(lang)
    const wanted = ids.flatMap((id) => catalog()?.items.find((m) => m.id === id && m.i.t === 'rulefile') ?? [])
    // Every download at the same time; one that fails takes out only its rule.
    const failed = new Map<string, unknown>()
    await Promise.all(wanted.filter((m) => !ruleStop(m)).map((m) => textOf(m).catch((e: unknown) => failed.set(m.id, e))))
    const ready = new Map<string, Prepared>()
    const written = new Map<string, string>()
    const rules: PlanRule[] = []
    for (const { id } of wanted) {
      const p = await prepare({ do: 'install', from: { id }, ais: [ai], project: null }, { written, failed })
      if (!p || 'ok' in p) {
        rules.push({ id, error: p?.error ?? 'unknown', ...(p?.detail ? { detail: p.detail } : {}) })
        continue
      }
      const rule: PlanRule = { id, plan: viewOf(p) }
      rules.push(rule)
      if (!planRuleGoes(rule)) continue
      ready.set(id, p)
      for (const t of p.plan.targets) if (t.after !== null) written.set(t.file, t.after)
    }
    const step = ({ id, plan: shown }: PlanRule): RunStep => ({
      k: 'fn',
      label: T.writeRule(id, (shown?.targets ?? []).map((t) => t.file).join(', ')),
      run: (log) => {
        const p = ready.get(id)!
        const results = applyRule(p.env, p.plan)
        for (const { target, ok, copy, error } of results) {
          const file = tilde(target.file)
          log(ok ? file : `! ${error === 'changed' ? T.ruleChanged(file) : T.ruleNotWritten(file, error ?? '')}`)
          if (copy) log(T.ruleCopy(tilde(copy)))
        }
        return { ok: results.every((x) => x.ok) }
      },
    })
    return { rules, step }
  }

  /** Planned again now: only the plan that was shown runs, and a file that changes in the meantime stays as it is (R13). */
  async function ruleApply(r: RuleRequest, mark: string, read: boolean): Promise<RuleApplyResult | null> {
    const p = await prepare(r)
    if (!p || 'ok' in p) return p
    if (p.stops.length) throw new PolicyRefused(p.stops)
    if (p.mark !== mark || !ruleGoes(p.plan) || (p.warn && !read)) return { ok: false, error: 'planChanged', detail: '' }
    const results = applyRule(p.env, p.plan, { project: r.project !== null })
    // The removal stands without the record: the window then does not promise the way back.
    let noted = true
    if (r.do === 'remove') {
      try {
        recordRemoval(ctx.home, removedRules(p.plan.name, results, r.project === null ? null : p.env.project))
      } catch {
        noted = false
      }
    }
    return {
      ok: true,
      ...(noted ? {} : { unrecorded: true as const }),
      done: results.filter((x) => x.ok).map((x) => ({ ais: x.target.ais, file: tilde(x.target.file), ...(x.copy ? { copy: tilde(x.copy) } : {}) })),
      failed: results.filter((x) => !x.ok).map((x) => ({ ais: x.target.ais, file: tilde(x.target.file), why: x.error === 'changed' ? null : x.error! })),
    }
  }

  /** The rules of this program: one line per name and place, with the AIs that have it. */
  function installed(env: ReturnType<typeof controller>['environment'], ais: ReturnType<ReturnType<typeof controller>['present']>, project: string | null): RulesView['installed'] {
    const list = (inProject: boolean) => {
      const byName = new Map<string, RulesView['installed'][number]>()
      for (const x of installedRules(env, { ais, project: inProject })) {
        const row = byName.get(x.name) ?? { name: x.name, ais: [], project: inProject ? project : null }
        row.ais.push(x.ai)
        byName.set(x.name, row)
      }
      return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name))
    }
    return [...list(false), ...(project ? list(true) : [])]
  }

  /** Reads only (R2 to R5). An id that is no longer known reads as no project. */
  function view(id: string | null, lang: Lang): RulesView {
    return inLanguage(lang, () => {
      const list = known()
      const project = list.find((p) => p.id === id) ?? null
      const ctl = controller(project?.path ?? null)
      const read = readInstructions(ctl)
      return {
        ais: read.ais.map((r) => ({
          ai: r.ai,
          name: r.name,
          total: r.total,
          files: r.files.map((f) => ({
            id: f.id,
            kind: f.kind,
            name: f.name,
            path: tilde(f.path),
            state: f.state,
            tokens: f.tokens,
            cost: f.cost,
            movable: f.manageable && f.scope !== 'project',
            ...(f.reason ? { reason: f.reason } : {}),
            imports: f.imports.map((i) => ({ path: tilde(i.path), state: i.state, tokens: i.tokens })),
            ...(f.truncated ? { truncated: true as const } : {}),
          })),
        })),
        others: read.others.map((o) => ({ ...o, path: tilde(o.path) })),
        projects: list.map((p) => ({ id: p.id, path: tilde(p.path) })).sort((a, b) => a.path.localeCompare(b.path)),
        project: project?.id ?? null,
        unify: project && unifyOf(project.path),
        installed: installed(ctl.environment, ctl.present(), project?.id ?? null),
      }
    })
  }

  /** Creates the CLAUDE.md, planned again now: a file that showed up in the meantime stays as it is (R6). */
  function unify(id: string): UnifyResult | null {
    const project = known().find((p) => p.id === id)
    if (!project) return null
    try {
      const plan = planUnify(project.path, ctx.home)
      writeUnify(plan)
      return { ok: true, file: tilde(plan.file) }
    } catch (e) {
      if (!(e instanceof InstructionsError)) throw e
      return { ok: false, error: e.code, detail: e.message }
    }
  }

  return { view, unify, plan: rulePlan, apply: ruleApply, inPlan }
}

export type Rules = ReturnType<typeof createRules>
