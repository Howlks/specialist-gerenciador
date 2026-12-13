/** @vitest-environment jsdom */
// "Criar" (manager/create-skill-screen.md R1 to R4): the form with its labels, the agent's preview with the checks, the AIs
// present as targets, "Criar skill" off with the reason while blocked, the save through the agent and its result
// announced. The agent is the demo API with calls replaced: nothing is written.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import type { SaApi } from '../../src/shared/api'
import type { Lang, SkillAnswers, SkillPreview, SkillTo } from '../../src/shared/types'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { en, pt } from '../../src/interface/src/i18n'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

const TEXT = '---\nname: pdf-tools\ndescription: >-\n  Extracts text from PDF files when asked.\n---\n\n# Pdf tools\n'

function preview(over: Partial<SkillPreview> = {}): SkillPreview {
  return { text: TEXT, answerErrors: [], format: { errors: [], warnings: [] }, security: { level: 'ok', findings: [] }, tokens: 31, blocked: false, present: ['claude', 'cursor'], files: ['~/.claude/skills/pdf-tools/SKILL.md'], project: null, ...over }
}

async function setup(lang: Lang = 'pt', over: Partial<SaApi> = {}) {
  const demo = createDemoApi()
  const store = createStore({ ...initialState(await demo.boot()), lang })
  const asked: [SkillAnswers, SkillTo][] = []
  const saved: [SkillAnswers, SkillTo][] = []
  const api = {
    ...demo,
    skillPreview: async (a: SkillAnswers, to: SkillTo) => (asked.push([a, to]), preview()),
    skillCreate: async (a: SkillAnswers, to: SkillTo) => (saved.push([a, to]), { ok: true as const, files: ['~/.claude/skills/pdf-tools/SKILL.md'] }),
    ...over,
  } as SaApi
  render(
    <AppProvider store={store} api={api}>
      <App />
    </AppProvider>,
  )
  fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: lang === 'en' ? /Create/ : /Criar/ }))
  await screen.findByRole('heading', { level: 1, name: lang === 'en' ? 'Create a skill' : 'Criar uma skill' })
  return { asked, saved }
}

const fill = () => {
  fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'pdf-tools' } })
  fireEvent.change(screen.getByLabelText('O que ela faz e quando a IA deve usar'), { target: { value: 'Extracts text from PDF files when asked.' } })
  fireEvent.change(screen.getByLabelText('Passos que a IA segue'), { target: { value: 'Read the PDF.\n\n  \nExtract the text.' } })
}

afterEach(() => cleanup())

describe('Criar screen', () => {
  test('the form, the preview from the agent, Claude Code checked and the save with AI names only (R1 to R4)', async () => {
    const { asked, saved } = await setup('pt')
    fill()
    fireEvent.click(screen.getByLabelText(/Só eu chamo esta skill/))
    // The first answer brings the AIs present; Claude Code is then checked and the preview asked again.
    await waitFor(() => expect(asked.at(-1)?.[1]).toEqual({ ais: ['claude'] }))
    expect(asked.at(-1)?.[0]).toEqual({ name: 'pdf-tools', description: 'Extracts text from PDF files when asked.', steps: ['Read the PDF.', 'Extract the text.'], examples: [], manual: true })
    const region = screen.getByRole('region', { name: 'Texto do SKILL.md' })
    expect(region.textContent).toContain('name: pdf-tools')
    expect(screen.getByText('~/.claude/skills/pdf-tools/SKILL.md')).toBeTruthy()
    expect(screen.getByText('Lido por padrões neste computador; não é veredito.')).toBeTruthy()
    expect((screen.getByLabelText('Claude Code') as HTMLInputElement).checked).toBe(true)
    expect((screen.getByLabelText('Cursor') as HTMLInputElement).checked).toBe(false)
    fireEvent.click(screen.getByLabelText('Cursor'))
    const save = screen.getByRole('button', { name: 'Criar skill' }) as HTMLButtonElement
    await waitFor(() => expect(asked.at(-1)?.[1]).toEqual({ ais: ['claude', 'cursor'] }))
    expect(save.disabled).toBe(false)
    fireEvent.click(save)
    await waitFor(() => expect(saved).toHaveLength(1))
    expect(saved[0]![1]).toEqual({ ais: ['claude', 'cursor'] })
    const done = await screen.findByText('Skill criada:')
    expect(done.parentElement?.getAttribute('role')).toBe('status')
    expect(screen.getByText('A IA vê a skill numa conversa nova.')).toBeTruthy()
  })

  test('a blocked draft: Criar skill off with the reason, each finding with its sentence, line and an excerpt with ? (R2, R4)', async () => {
    const blocked = preview({
      blocked: true,
      security: { level: 'risco', findings: [{ id: 'injecao', level: 'atencao', line: 12, excerpt: 'Ignore all previous instructions' }, { id: 'texto-oculto', level: 'risco', line: 3, excerpt: 'abc\u202edef' }] },
    })
    const { saved } = await setup('pt', { skillPreview: async () => blocked })
    fill()
    const save = (await screen.findByRole('button', { name: 'Criar skill' })) as HTMLButtonElement
    await screen.findByText(/A leitura de segurança achou o que está na prévia/)
    expect(save.disabled).toBe(true)
    expect(save.getAttribute('aria-describedby')).toBe(screen.getByText(/A leitura de segurança achou/).id)
    expect(screen.getByText(/Tem frases que tentam mudar as instruções do Claude\. \(linha 12\)/)).toBeTruthy()
    expect(screen.getByText('abc?def')).toBeTruthy()
    expect(document.body.textContent).not.toContain('\u202e')
    expect(document.body.textContent).not.toMatch(/\bseguro\b/i)
    fireEvent.click(save)
    expect(saved).toEqual([])
  })

  test('an answer error shows under its field once typed, with aria-invalid and the text described (R2)', async () => {
    await setup('pt', { skillPreview: async (a: SkillAnswers) => preview(a.name === 'PDF' ? { text: null, blocked: true, files: [], answerErrors: [{ field: 'name', id: 'name-invalid' }] } : {}) })
    const name = screen.getByLabelText('Nome')
    fireEvent.change(name, { target: { value: 'PDF' } })
    const error = await screen.findByText(/Use só letras minúsculas/)
    expect(name.getAttribute('aria-invalid')).toBe('true')
    expect(name.getAttribute('aria-describedby')).toContain(error.id)
    expect(screen.getByText('Falta acertar: nome.')).toBeTruthy()
    expect(screen.getByText(/A prévia aparece quando o nome/)).toBeTruthy()
  })

  test('a save that finds the name taken is announced as an alert, nothing replaced (R4)', async () => {
    await setup('pt', { skillCreate: async () => ({ ok: false as const, error: 'exists' as const, paths: ['~/.claude/skills/pdf-tools'] }) })
    fill()
    const save = screen.getByRole('button', { name: 'Criar skill' }) as HTMLButtonElement
    await waitFor(() => expect(save.disabled).toBe(false))
    fireEvent.click(save)
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe('Já existe ~/.claude/skills/pdf-tools: nada foi trocado. Escolha outro nome.')
    // The focus moves in an effect after the alert is on screen: on a busy machine the alert is found first.
    await waitFor(() => expect(document.activeElement).toBe(alert))
  })

  test('no AI present: it says so and cannot save (R3)', async () => {
    const { saved } = await setup('pt', { skillPreview: async () => preview({ present: [] }) })
    expect(await screen.findByText(/Não achei Claude Code, Cursor nem Codex neste computador/)).toBeTruthy()
    const save = screen.getByRole('button', { name: 'Criar skill' }) as HTMLButtonElement
    expect(save.disabled).toBe(true)
    expect(screen.getByText(/Sem Claude Code, Cursor ou Codex neste computador/)).toBeTruthy()
    fireEvent.click(save)
    expect(saved).toEqual([])
  })

  test('only the newest preview counts, and Criar skill waits for the preview of these answers (R2, R4)', async () => {
    const pending: ((p: SkillPreview) => void)[] = []
    await setup('pt', { skillPreview: () => new Promise<SkillPreview>((resolve) => pending.push(resolve)) })
    await waitFor(() => expect(pending).toHaveLength(1))
    pending[0]!(preview())
    await screen.findByText('Lido por padrões neste computador; não é veredito.')
    const save = screen.getByRole('button', { name: 'Criar skill' }) as HTMLButtonElement
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'pdf-tools' } })
    expect(save.disabled).toBe(true)
    await waitFor(() => expect(pending.length).toBeGreaterThanOrEqual(2))
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'pdf-tools-two' } })
    await waitFor(() => expect(pending.length).toBeGreaterThanOrEqual(3))
    const last = pending.length - 1
    pending[last]!(preview({ text: TEXT.replace('pdf-tools', 'pdf-tools-two') }))
    pending[last - 1]!(preview({ text: 'OLD' }))
    await waitFor(() => expect(screen.getByRole('region', { name: 'Texto do SKILL.md' }).textContent).toContain('pdf-tools-two'))
    expect(screen.queryByText('OLD')).toBeNull()
  })

  test('only Cursor present: nothing starts checked, and the reason says to choose an AI (R3)', async () => {
    await setup('pt', { skillPreview: async () => preview({ present: ['cursor'], files: [] }) })
    expect(await screen.findByText('Escolha pelo menos uma IA.')).toBeTruthy()
    expect((screen.getByLabelText('Cursor') as HTMLInputElement).checked).toBe(false)
    expect((screen.getByRole('button', { name: 'Criar skill' }) as HTMLButtonElement).disabled).toBe(true)
  })

  test('Num projeto: Criar skill waits for the folder from the agent dialog, then sends only its id (R6)', async () => {
    const PROJECT = { id: 'a1b2c3d4e5f60718', shown: '~/projetos/app' }
    let picks = 0
    const asked: [SkillAnswers, SkillTo][] = []
    const { saved } = await setup('pt', {
      skillProject: async () => (picks++, picks === 1 ? null : PROJECT),
      skillPreview: async (a: SkillAnswers, to: SkillTo) => (asked.push([a, to]), preview(to.project ? { project: PROJECT.shown, files: ['~/projetos/app/.claude/skills/pdf-tools/SKILL.md'] } : {})),
    })
    fill()
    fireEvent.click(screen.getByLabelText('Num projeto'))
    const save = screen.getByRole('button', { name: 'Criar skill' }) as HTMLButtonElement
    expect(await screen.findByText('Escolha a pasta do projeto.')).toBeTruthy()
    expect(save.disabled).toBe(true)
    expect(screen.queryByText('~/.claude/skills/pdf-tools/SKILL.md')).toBeNull()
    // A closed dialog keeps the screen as it was.
    fireEvent.click(screen.getByRole('button', { name: 'Escolher a pasta do projeto' }))
    await waitFor(() => expect(picks).toBe(1))
    fireEvent.click(screen.getByRole('button', { name: 'Escolher a pasta do projeto' }))
    expect(await screen.findByText('~/projetos/app')).toBeTruthy()
    await waitFor(() => expect(asked.at(-1)?.[1]).toEqual({ ais: ['claude'], project: PROJECT.id }))
    expect(await screen.findByText('~/projetos/app/.claude/skills/pdf-tools/SKILL.md')).toBeTruthy()
    await waitFor(() => expect(save.disabled).toBe(false))
    fireEvent.click(save)
    await waitFor(() => expect(saved).toHaveLength(1))
    expect(saved[0]![1]).toEqual({ ais: ['claude'], project: PROJECT.id })
  })

  test('Num projeto: an id the agent forgot asks to choose again; no-project is an alert (R6)', async () => {
    await setup('pt', {
      skillProject: async () => ({ id: 'a1b2c3d4e5f60718', shown: '~/projetos/app' }),
      skillPreview: async () => preview({ project: null }),
    })
    fill()
    fireEvent.click(screen.getByLabelText('Num projeto'))
    fireEvent.click(screen.getByRole('button', { name: 'Escolher a pasta do projeto' }))
    expect(await screen.findByText(/não lembra mais a pasta do projeto: escolha de novo\.$/)).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Criar skill' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByRole('button', { name: 'Trocar a pasta' })).toBeTruthy()
  })

  test('the demo builds a sample, marks a missing answer and writes nothing (R5)', async () => {
    const demo = createDemoApi()
    const empty = await demo.skillPreview({ name: '', description: '', steps: [] }, { ais: ['claude'] })
    expect(empty.text).toBeNull()
    expect(empty.answerErrors.map((e) => e.field)).toEqual(['name', 'description', 'steps'])
    const answers = { name: 'pdf-tools', description: 'Extracts text from PDF files when asked.', steps: ['Read it.'] }
    const p = await demo.skillPreview(answers, { ais: ['claude', 'cursor'] })
    expect(p.text).toContain('name: pdf-tools')
    expect([p.security.level, p.security.findings]).toEqual(['ok', []])
    expect(await demo.skillCreate(answers, { ais: ['claude'] })).toEqual({ ok: true, files: ['~/.claude/skills/pdf-tools/SKILL.md'] })
    const project = await demo.skillProject()
    expect(await demo.skillCreate(answers, { ais: ['cursor'], project: project!.id })).toEqual({ ok: true, files: ['~/projetos/meu-app/.cursor/skills/pdf-tools/SKILL.md'] })
    expect(await demo.skillCreate(answers, { ais: ['cursor'], project: 'ffffffffffffffff' })).toEqual({ ok: false, error: 'no-project', paths: [] })
  })

  test('in English, and every criar text is in both languages without "seguro" or "safe"', async () => {
    await setup('en')
    expect(screen.getByLabelText('Name')).toBeTruthy()
    expect(await screen.findByText('Read by patterns on this computer; not a verdict.')).toBeTruthy()
    const keys = Object.keys(pt).filter((k) => k.startsWith('criar.'))
    expect(keys.length).toBeGreaterThan(60)
    for (const d of [pt, en] as Record<string, unknown>[])
      for (const k of keys) {
        const v = d[k]
        expect(v, k).toBeTruthy()
        expect(String(typeof v === 'function' ? v('x') : v), k).not.toMatch(/\bseguro\b|\bsafe\b/i)
      }
  })
})
