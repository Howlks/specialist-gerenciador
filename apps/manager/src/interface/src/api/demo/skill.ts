// "Criar" in the demo (manager/create-skill-screen.md R5): a sample of the SKILL.md for the preview and screenshots. No check
// runs here (the agent runs the core's), and "Criar skill" writes nothing: it says where the files would go. "Escolher
// pasta" gives a sample project, with no dialog.
import type { Ai } from 'specialist-context'
import type { SkillAnswers, SkillPreview, SkillTo } from '../../../../shared/types'

/** The folder that has `skills` in it, from the home folder: the first one each AI reads (core/controller-adapters.md R11). */
const FOLDER: Record<Ai, string> = { claude: '.claude', cursor: '.cursor', codex: '.agents', antigravity: '.gemini/config', vscode: '.copilot', 'gemini-cli': '.gemini', windsurf: '.config/devin', opencode: '.config/opencode' }
/** The same inside a project. */
const PROJECT_FOLDER: Record<Ai, string> = { ...FOLDER, antigravity: '.agents', vscode: '.github', windsurf: '.devin', opencode: '.opencode' }
const PROJECT = { id: '0123456789abcdef', shown: '~/projetos/meu-app' }

function preview(a: SkillAnswers, to: SkillTo): SkillPreview {
  const name = a.name.trim()
  const description = a.description.replace(/\s+/g, ' ').trim()
  const steps = a.steps.map((s, i) => `${i + 1}. ${s.trim()}`)
  const examples = (a.examples ?? []).map((e) => `- ${e.trim()}`)
  const missing = (['name', 'description', 'steps'] as const).filter((f) => (f === 'name' ? !name : f === 'description' ? description.length < 20 : !steps.length))
  const head = ['---', `name: ${name}`, 'description: >-', `  ${description}`, ...(a.manual ? ['disable-model-invocation: true'] : []), '---', '']
  const body = [`# ${name.charAt(0).toUpperCase()}${name.slice(1).replace(/-/g, ' ')}`, '', '## Quando usar', '', description, '', '## Passos', '', ...steps, ...(examples.length ? ['', '## Exemplos', '', ...examples] : []), '']
  const text = missing.length ? null : [...head, ...body].join('\n')
  const answerErrors = missing.map((field) => ({ field, id: field === 'name' ? 'name-invalid' : field === 'description' ? 'description-short' : 'steps-missing' }))
  const project = to.project === PROJECT.id ? PROJECT.shown : null
  const base = to.project === undefined ? '~' : project
  const files = text && base ? to.ais.map((ai) => `${base}/${(to.project === undefined ? FOLDER : PROJECT_FOLDER)[ai]}/skills/${name}/SKILL.md`) : []
  return { text, answerErrors, format: { errors: [], warnings: [] }, security: { level: 'ok', findings: [] }, tokens: a.manual ? 0 : 20 + Math.ceil(description.length / 4), blocked: !text, present: ['claude', 'cursor'], files, project }
}

export const demoSkill = {
  skillPreview: async (a: SkillAnswers, to: SkillTo) => preview(a, to),
  skillCreate: async (a: SkillAnswers, to: SkillTo) => {
    const p = preview(a, to)
    if (p.blocked) return { ok: false as const, error: 'answers' as const, paths: [] }
    if (to.project !== undefined && !p.project) return { ok: false as const, error: 'no-project' as const, paths: [] }
    return p.files.length ? { ok: true as const, files: p.files } : { ok: false as const, error: 'no-target' as const, paths: [] }
  },
  skillProject: async () => PROJECT,
}
