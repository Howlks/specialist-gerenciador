// The demo of "Regras e sobreposição" (manager/rules-and-overlap.md R11): a sample computer, changed only in memory.
import { AI_LABEL, type InstallAi } from '@specialist-agent/core/ais'
import type { SaCalls } from '../../../../shared/api'
import { planRuleGoes, ruleGoes } from '../../../../shared/rule-plan'
import type { Ai, Job, JobKind, JobStep, OverlapView, PlanRule, ProfileChange, RulePlanResult, RuleRequest, RuleTargetView, RuleView, RulesView } from '../../../../shared/types'

type RulesCalls = Pick<SaCalls, 'rules' | 'unifyRules' | 'overlap' | 'libraryPreview' | 'libraryMove' | 'rulePlan' | 'ruleApply'>

const SHOP = '1f0c5a7be2d94836'
const file = (id: string, kind: RuleView['kind'], name: string, path: string, tokens: number, state: RuleView['state'], movable = false): RuleView => ({ id, kind, name, path, state, tokens: state === 'library' ? 0 : tokens, cost: tokens, movable, imports: [] })

/** The file of a rule in each AI, for every project (null: none) and in one. With `*`, a file of its own; without, a block in it. */
const FILES: Record<InstallAi, [user: string | null, project: string]> = {
  claude: ['~/.claude/rules/*.md', '.claude/rules/*.md'],
  cursor: [null, '.cursor/rules/*.mdc'],
  codex: ['~/.codex/AGENTS.md', 'AGENTS.md'],
  antigravity: ['~/.gemini/config/rules/*.md', '.agents/rules/*.md'],
  vscode: ['~/.copilot/copilot-instructions.md', '.github/copilot-instructions.md'],
  'gemini-cli': ['~/.gemini/GEMINI.md', 'GEMINI.md'],
  windsurf: ['~/.devin/rules/*.md', '.devin/rules/*.md'],
  opencode: ['~/.config/opencode/AGENTS.md', 'AGENTS.md'],
}

interface Deps {
  /** The text of a catalog rule: the demo downloads nothing and shows what the catalog says about it. */
  textOf: (id: string) => string | null
  en: () => boolean
  run: (kind: JobKind, title: string, target: string, done: () => void) => Promise<Job>
}

export function demoRules({ en, run, textOf }: Deps) {
  const stored = new Set(['claude:rule:testes'])
  let unified = false
  /** What was installed from here, per place and AI. */
  const mine = new Map<string, { name: string; ai: Ai; project: string | null; text: string }>([['|claude|estilo', { name: 'estilo', ai: 'claude', project: null, text: '' }]])
  const at = (project: string | null, ai: Ai, name: string) => `${project ?? ''}|${ai}|${name}`
  const fileOf = (ai: Ai, name: string, project: string | null) => {
    const [user, inProject] = FILES[ai as InstallAi]
    const path = project === null ? user : `${project === SHOP ? '~/projetos/loja' : '~/projetos/site'}/${inProject}`
    return path && path.split('*').join(name)
  }
  function rulePlan(r: RuleRequest): RulePlanResult {
    const refuse = (error: Extract<RulePlanResult, { ok: false }>['error'], detail = ''): RulePlanResult => ({ ok: false, error, detail })
    const name = r.do === 'remove' ? r.name : 'id' in r.from ? r.from.id : r.from.name.replace(/\.mdc?$/i, '')
    if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(name)) return refuse('name', name)
    const text = r.do === 'remove' ? undefined : 'id' in r.from ? textOf(r.from.id) : r.from.text.trim()
    if (text === null) return refuse('unknown', name)
    if (text === '') return refuse('empty')
    if (text && text.length > 64 * 1024) return refuse('tooBig')
    if (!r.project && r.ais.includes('claude') && stored.has(`claude:rule:${name}`)) return refuse('stored', name)
    const targets: RuleTargetView[] = []
    const problems: Extract<RulePlanResult, { ok: true }>['plan']['problems'] = []
    for (const ai of r.ais) {
      const path = fileOf(ai, name, r.project)
      const now = mine.get(at(r.project, ai, name))
      if (!path) problems.push({ ai, problem: 'noUserFile', file: '' })
      else if (r.do === 'remove' && !now) problems.push({ ai, problem: 'absent', file: path })
      else if (r.do === 'install' && ai === 'claude' && !now && ['commits', 'testes', 'react'].includes(name)) problems.push({ ai, problem: 'taken', file: path })
      else {
        const own = FILES[ai as InstallAi][1].includes('*')
        targets.push({ ais: [ai], file: path, shared: path.endsWith('/AGENTS.md') && !!r.project, action: r.do === 'remove' ? (own ? 'deleteFile' : 'remove') : now ? (now.text === text ? 'same' : 'update') : own ? 'create' : 'add' })
      }
    }
    return { ok: true, plan: { name, ...(text ? { text, tokens: Math.ceil(text.length / 4) } : {}), targets, problems, mark: JSON.stringify([r, targets.map((x) => x.action)]) } }
  }

  const claude = (project: boolean): RuleView[] => [
    { ...file('claude:instructions:CLAUDE.md', 'instructions', 'CLAUDE.md', '~/.claude/CLAUDE.md', 420, 'always'), imports: [{ path: '~/.claude/estilo.md', state: 'ok', tokens: 130 }] },
    ...(project ? [file('claude:project:instructions:CLAUDE.md', 'instructions', unified ? 'CLAUDE.md' : 'CLAUDE.local.md', unified ? '~/projetos/loja/CLAUDE.md' : '~/projetos/loja/CLAUDE.local.md', 180, 'project')] : []),
    ...['commits', 'testes'].map((n, i) => file(`claude:rule:${n}`, 'rule', n, `~/.claude/rules/${n}.md`, 160 + i * 90, stored.has(`claude:rule:${n}`) ? 'library' : 'on', true)),
    ...[...mine.values()].filter((x) => x.ai === 'claude' && (x.project === null || (project && x.project === SHOP))).map((x) => file(`claude:${x.project ? 'project:' : ''}rule:${x.name}`, 'rule', x.name, fileOf('claude', x.name, x.project)!, Math.ceil(x.text.length / 4) || 45, x.project ? 'project' : 'on')),
    file('claude:rule:react', 'rule', 'react', '~/.claude/rules/react.md', 0, 'onDemand', true),
  ]
  const view = (id: string | null): RulesView => {
    const project = id === SHOP
    const files = claude(project)
    const codex = [file('codex:instructions:AGENTS.md', 'instructions', 'AGENTS.md', '~/.codex/AGENTS.md', 240, 'always')]
    const gemini = [file('gemini-cli:instructions:GEMINI.md', 'instructions', 'GEMINI.md', '~/.gemini/GEMINI.md', 150, 'always')]
    const total = (l: RuleView[]) => l.reduce((n, f) => n + f.tokens, 0)
    return {
      ais: [
        { ai: 'claude', name: 'Claude Code', total: total(files), files },
        { ai: 'codex', name: 'Codex', total: total(codex), files: codex },
        { ai: 'cursor', name: 'Cursor', total: 0, files: [] },
        { ai: 'gemini-cli', name: 'Gemini CLI', total: total(gemini), files: gemini },
        ...(['antigravity', 'vscode', 'windsurf', 'opencode'] as const).map((ai) => ({ ai, name: AI_LABEL[ai], total: 0, files: [] })),
      ],
      others: project ? [{ path: '~/projetos/loja/.github/copilot-instructions.md', tokens: 90 }] : [],
      projects: [{ id: SHOP, path: '~/projetos/loja' }, { id: '2f0c5a7be2d94836', path: '~/projetos/site' }],
      project: id,
      unify: project ? { status: unified ? 'uses' : 'create', file: '~/projetos/loja/CLAUDE.md', text: '@AGENTS.md' } : null,
      installed: [...new Set([...mine.values()].filter((x) => x.project === null || x.project === id).map((x) => `${x.project ?? ''}|${x.name}`))].map((k) => {
        const [project, name] = k.split('|') as [string, string]
        return { name, project: project || null, ais: [...mine.values()].filter((x) => x.name === name && (x.project ?? '') === project).map((x) => x.ai) }
      }),
    }
  }

  const place = (name: string, project: string | null, tokens: number, path: string, differs: string[] = []) => ({ id: `claude:skill:${name}`, name, project, path, description: '', enabled: true, tokens, mtime: null, differs })
  const overlap = (): OverlapView => ({
    projects: 6,
    overLimit: 0,
    invalidPolicies: [],
    ais: [
      {
        ai: 'claude',
        name: 'Claude Code',
        groups: [
          { type: 'copy', kind: 'skill', names: ['frontend-design'], leftover: 85, uses30: { 'frontend-design': 14 }, newest: null, similarity: null, suggestion: 'use-global', mostUsed: null, store: null, required: [], places: [place('frontend-design', null, 85, '~/.claude/skills/frontend-design'), place('frontend-design', '~/projetos/loja', 85, '~/projetos/loja/.claude/skills/frontend-design'), place('frontend-design', '~/projetos/site', 85, '~/projetos/site/.claude/skills/frontend-design')] },
          { type: 'versions', kind: 'skill', names: ['revisar-texto'], leftover: 62, uses30: { 'revisar-texto': 3 }, newest: '~/projetos/site/.claude/skills/revisar-texto', similarity: null, suggestion: 'pick-version', mostUsed: null, store: null, required: [], places: [place('revisar-texto', '~/projetos/loja', 62, '~/projetos/loja/.claude/skills/revisar-texto', ['SKILL.md', 'exemplos.md']), place('revisar-texto', '~/projetos/site', 70, '~/projetos/site/.claude/skills/revisar-texto')] },
          { type: 'similar', kind: 'skill', names: ['commit-curto', 'mensagem-de-commit'], leftover: 40, uses30: { 'commit-curto': 9, 'mensagem-de-commit': 1 }, newest: null, similarity: 0.72, suggestion: 'check-same', mostUsed: 'commit-curto', store: null, required: [], places: [place('commit-curto', null, 44, '~/.claude/skills/commit-curto'), place('mensagem-de-commit', null, 40, '~/.claude/skills/mensagem-de-commit')] },
        ],
      },
      { ai: 'codex', name: 'Codex', groups: [] },
    ],
  })

  const preview = (id: string, on: boolean): ProfileChange | null => {
    const f = claude(false).find((x) => x.id === id && x.movable)
    if (!f || stored.has(id) !== on) return null
    const item = { id, name: f.name, kind: 'rule', tokens: f.cost }
    const savings = on ? -f.cost : f.cost
    return { enable: on ? [item] : [], store: on ? [] : [item], pinned: [], savings, total: 3200 - savings, budget: null, restart: false, files: [f.path, `~/.specialist-agent/library/claude/rules/${f.name}.md`], security: null }
  }

  const write = (name: string, ai: Ai, project: string | null, text = '') => void mine.set(at(project, ai, name), { name, ai, project, text })
  const calls: RulesCalls = {
    rules: async (project) => view(project),
    unifyRules: async (project) => {
      if (project !== SHOP) return { ok: false, error: 'noAgents', detail: '' }
      unified = true
      return { ok: true, file: '~/projetos/loja/CLAUDE.md' }
    },
    rulePlan: async (r) => {
      await new Promise((ok) => setTimeout(ok, 250))
      return rulePlan(r)
    },
    ruleApply: async (r, mark) => {
      const p = rulePlan(r)
      if (!p.ok) return p
      if (p.plan.mark !== mark || !ruleGoes(p.plan)) return { ok: false, error: 'planChanged', detail: '' }
      const change = p.plan.targets.filter((x) => x.action !== 'same')
      for (const ai of change.flatMap((x) => x.ais)) {
        if (r.do === 'remove') mine.delete(at(r.project, ai, p.plan.name))
        else write(p.plan.name, ai, r.project, p.plan.text)
      }
      return { ok: true, failed: [], done: change.map((x) => ({ ais: x.ais, file: x.file, ...(x.action === 'create' ? {} : { copy: `~/.specialist-agent/removed/${x.ais[0]}/rules/2026-12-25-${x.file.split('/').at(-1)}` }) })) }
    },
    overlap: async () => {
      await new Promise((r) => setTimeout(r, 400))
      return overlap()
    },
    libraryPreview: async (id, _ai, on) => preview(id, on),
    libraryMove: async (id, _ai, on) => {
      const p = preview(id, on)
      if (!p) return null
      const name = [...p.enable, ...p.store][0]!.name
      const title = en() ? (on ? `Return ${name} to Claude Code` : `Store ${name} of Claude Code in the library`) : on ? `Devolver ${name} ao Claude Code` : `Guardar ${name} do Claude Code na biblioteca`
      return run(on ? 'enable' : 'disable', title, `library:${id}`, () => {
        if (on) stored.delete(id)
        else stored.add(id)
      })
    },
  }
  return {
    calls,
    /** The rules of an install plan, as the agent's (install-plan-and-advanced-use.md R25). */
    inPlan: async (ids: readonly string[], ai: InstallAi): Promise<PlanRule[]> => {
      await new Promise((ok) => setTimeout(ok, 250))
      return ids.map((id) => {
        const r = rulePlan({ do: 'install', from: { id }, ais: [ai], project: null })
        return r.ok ? { id, plan: r.plan } : { id, error: r.error, detail: r.detail }
      })
    },
    step: ({ id, plan }: PlanRule): JobStep => {
      const files = (plan?.targets ?? []).map((t) => t.file).join(', ')
      return { k: 'fn', label: en() ? `Write the rule ${id} in ${files}` : `Escrever a regra ${id} em ${files}` }
    },
    write: (rules: readonly PlanRule[], ai: InstallAi) => rules.filter(planRuleGoes).forEach((r) => write(r.id, ai, null, r.plan?.text)),
  }
}
