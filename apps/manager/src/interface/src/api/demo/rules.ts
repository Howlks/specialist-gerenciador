// The demo of "Regras e sobreposição" (manager/rules-and-overlap.md R11): a sample computer, changed only in memory.
import type { SaCalls } from '../../../../shared/api'
import type { Job, JobKind, OverlapView, ProfileChange, RuleView, RulesView } from '../../../../shared/types'

type RulesCalls = Pick<SaCalls, 'rules' | 'unifyRules' | 'overlap' | 'libraryPreview' | 'libraryMove'>

const SHOP = '1f0c5a7be2d94836'
const file = (id: string, kind: RuleView['kind'], name: string, path: string, tokens: number, state: RuleView['state'], movable = false): RuleView => ({ id, kind, name, path, state, tokens: state === 'library' ? 0 : tokens, cost: tokens, movable, imports: [] })

interface Deps {
  en: () => boolean
  run: (kind: JobKind, title: string, target: string, done: () => void) => Promise<Job>
}

export function demoRules({ en, run }: Deps): RulesCalls {
  const stored = new Set(['claude:rule:testes'])
  let unified = false

  const claude = (project: boolean): RuleView[] => [
    { ...file('claude:instructions:CLAUDE.md', 'instructions', 'CLAUDE.md', '~/.claude/CLAUDE.md', 420, 'always'), imports: [{ path: '~/.claude/estilo.md', state: 'ok', tokens: 130 }] },
    ...(project ? [file('claude:project:instructions:CLAUDE.md', 'instructions', unified ? 'CLAUDE.md' : 'CLAUDE.local.md', unified ? '~/projetos/loja/CLAUDE.md' : '~/projetos/loja/CLAUDE.local.md', 180, 'project')] : []),
    ...['commits', 'testes'].map((n, i) => file(`claude:rule:${n}`, 'rule', n, `~/.claude/rules/${n}.md`, 160 + i * 90, stored.has(`claude:rule:${n}`) ? 'library' : 'on', true)),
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
        { ai: 'gemini-cli', name: 'Gemini CLI', total: total(gemini), files: gemini },
      ],
      others: project ? [{ path: '~/projetos/loja/.github/copilot-instructions.md', tokens: 90 }] : [],
      projects: [{ id: SHOP, path: '~/projetos/loja' }, { id: '2f0c5a7be2d94836', path: '~/projetos/site' }],
      project: id,
      unify: project ? { status: unified ? 'uses' : 'create', file: '~/projetos/loja/CLAUDE.md', text: '@AGENTS.md' } : null,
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

  return {
    rules: async (project) => view(project),
    unifyRules: async (project) => {
      if (project !== SHOP) return { ok: false, error: 'noAgents', detail: '' }
      unified = true
      return { ok: true, file: '~/projetos/loja/CLAUDE.md' }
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
}
