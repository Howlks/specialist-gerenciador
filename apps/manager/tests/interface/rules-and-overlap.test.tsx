/** @vitest-environment jsdom */
// "Regras e sobreposição" on the demo (manager/rules-and-overlap.md): the files of each AI, the project, the confirmations
// and what each one sends, and the groups with their suggestion.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import type { SaApi } from '../../src/shared/api'
import type { Lang, OverlapView } from '../../src/shared/types'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

async function setup(lang: Lang = 'pt', over: (demo: SaApi) => Partial<SaApi> = () => ({})) {
  const demo = createDemoApi()
  const store = createStore({ ...initialState(await demo.boot()), lang, view: 'rules' })
  const sent: unknown[][] = []
  const api = {
    ...demo,
    unifyRules: async (...args: Parameters<SaApi['unifyRules']>) => (sent.push(['unifyRules', ...args]), demo.unifyRules(...args)),
    ruleApply: async (...args: Parameters<SaApi['ruleApply']>) => (sent.push(['ruleApply', ...args]), demo.ruleApply(...args)),
    libraryMove: async (...args: Parameters<SaApi['libraryMove']>) => (sent.push(['libraryMove', ...args]), demo.libraryMove(...args)),
    ...over(demo),
  } as SaApi
  render(
    <AppProvider store={store} api={api}>
      <App initialRequest={null} />
    </AppProvider>,
  )
  return { store, sent }
}

afterEach(cleanup)

describe('installing and removing a rule (R12 to R15)', () => {
  test('own text: the plan shows before the button works, and what was done stays on screen', async () => {
    const { sent } = await setup('en')
    fireEvent.click(await screen.findByRole('button', { name: 'Install a rule of mine' }))
    const box = await screen.findByRole('dialog', { name: 'Install a rule of yours' })
    const go = within(box).getByRole('button', { name: 'Install rule' }) as HTMLButtonElement
    expect(go.disabled).toBe(true)
    fireEvent.change(within(box).getByRole('textbox', { name: 'Name of the rule' }), { target: { value: 'tone' } })
    fireEvent.change(within(box).getByRole('textbox', { name: 'Text of the rule' }), { target: { value: 'Write short answers.' } })
    fireEvent.click(within(box).getByRole('checkbox', { name: 'Codex' }))
    expect(await within(box).findByText('~/.claude/rules/tone.md')).toBeTruthy()
    expect(within(box).getByText('~/.codex/AGENTS.md')).toBeTruthy()
    expect(within(box).getByRole('region', { name: 'Whole text of the rule' }).textContent).toContain('Write short answers.')
    expect(sent).toEqual([])
    fireEvent.click(go)
    expect(await within(await screen.findByRole('dialog')).findByText('Rule installed.')).toBeTruthy()
    expect(sent).toHaveLength(1)
    expect(sent[0]!.slice(0, 2)).toEqual(['ruleApply', { ais: ['claude', 'codex'], project: null, do: 'install', from: { name: 'tone', text: 'Write short answers.' } }])
    expect(await screen.findByRole('button', { name: 'Remove the rule tone' })).toBeTruthy()
  })

  test('a file fills the name and the text; one that is not UTF-8 is refused', async () => {
    await setup('en')
    fireEvent.click(await screen.findByRole('button', { name: 'Install a rule of mine' }))
    const box = await screen.findByRole('dialog')
    const input = box.querySelector('input[type=file]')!
    const pick = (name: string, bytes: Uint8Array) => fireEvent.change(input, { target: { files: [{ name, size: bytes.length, arrayBuffer: async () => bytes.buffer }] } })
    pick('Meu Padrão.md', new TextEncoder().encode('Short.'))
    await waitFor(() => expect((within(box).getByRole('textbox', { name: 'Name of the rule' }) as HTMLInputElement).value).toBe('meu-padrao'))
    expect((within(box).getByRole('textbox', { name: 'Text of the rule' }) as HTMLTextAreaElement).value).toBe('Short.')
    pick('bad.md', new Uint8Array([0xff, 0xfe, 0x00]))
    expect(await within(box).findByRole('alert')).toBeTruthy()
  })

  test('a taken name stops it and says so; removing asks first and the row leaves', async () => {
    const { sent } = await setup()
    fireEvent.click(await screen.findByRole('button', { name: 'Instalar uma regra minha' }))
    const box = await screen.findByRole('dialog')
    fireEvent.change(within(box).getByRole('textbox', { name: 'Nome da regra' }), { target: { value: 'commits' } })
    fireEvent.change(within(box).getByRole('textbox', { name: 'Texto da regra' }), { target: { value: 'Oi.' } })
    expect(await within(box).findByText(/Já existe um arquivo com este nome/)).toBeTruthy()
    expect((within(box).getByRole('button', { name: 'Instalar regra' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(within(box).getByRole('button', { name: 'Cancelar' }))

    fireEvent.click(await screen.findByRole('button', { name: 'Remover a regra estilo' }))
    const out = await screen.findByRole('dialog', { name: 'Remover a regra estilo?' })
    const go = within(out).getByRole('button', { name: 'Remover regra' }) as HTMLButtonElement
    await waitFor(() => expect(go.disabled).toBe(false))
    expect(sent).toEqual([])
    fireEvent.click(go)
    expect(await screen.findByText('Regra removida.')).toBeTruthy()
    expect(screen.getByText(/rode no terminal: specialist-agent remove --undo/)).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Remover a regra estilo' })).toBeNull())
  })
})

describe('the rules tab (R1 to R7)', () => {
  test('each AI with its total and files; storing one asks first and sends the plan shown', async () => {
    const { sent } = await setup()
    expect(await screen.findByRole('heading', { name: 'Claude Code' })).toBeTruthy()
    const panel = screen.getByRole('tabpanel')
    for (const name of ['Codex', 'Gemini CLI']) expect(within(panel).getByRole('heading', { name })).toBeTruthy()
    expect(within(panel).getByText('Traz junto ~/.claude/estilo.md (~130 tokens)')).toBeTruthy()
    // A file that always loads has no button.
    expect(within(panel).queryByRole('button', { name: /Guardar CLAUDE\.md/ })).toBeNull()
    fireEvent.click(within(panel).getByRole('button', { name: 'Guardar commits na biblioteca' }))
    const box = await screen.findByRole('dialog', { name: 'Guardar commits do Claude Code na biblioteca?' })
    const go = within(box).getByRole('button', { name: 'Guardar' }) as HTMLButtonElement
    await waitFor(() => expect(go.disabled).toBe(false))
    expect(sent).toEqual([])
    fireEvent.click(go)
    await waitFor(() => expect(sent).toEqual([['libraryMove', 'claude:rule:commits', 'claude', false, { enable: [], store: ['claude:rule:commits'] }]]))
  })

  test('a project: its files, and the CLAUDE.md created only after the confirmation', async () => {
    const { sent } = await setup('en')
    fireEvent.change(await screen.findByRole('combobox', { name: 'Show' }), { target: { value: '1f0c5a7be2d94836' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Create CLAUDE.md' }))
    const box = await screen.findByRole('dialog', { name: "Create this project's CLAUDE.md?" })
    expect(within(box).getByText('~/projetos/loja/CLAUDE.md')).toBeTruthy()
    expect(within(box).getByText('@AGENTS.md')).toBeTruthy()
    expect(sent).toEqual([])
    fireEvent.click(within(box).getByRole('button', { name: 'Create the file' }))
    expect(await screen.findByText("~/projetos/loja/CLAUDE.md already reads this project's AGENTS.md.")).toBeTruthy()
    expect(sent).toEqual([['unifyRules', '1f0c5a7be2d94836']])
  })

  test('a refused CLAUDE.md says why and stays open; without the key nothing closes', async () => {
    const answers = [null, { ok: false, error: 'exists', detail: 'exists' }]
    await setup('pt', () => ({ unifyRules: async () => answers.shift() as never }))
    fireEvent.change(await screen.findByRole('combobox', { name: 'Mostrar' }), { target: { value: '1f0c5a7be2d94836' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Criar CLAUDE.md' }))
    const go = await screen.findByRole('button', { name: 'Criar o arquivo' })
    fireEvent.click(go)
    await waitFor(() => expect((go as HTMLButtonElement).disabled).toBe(false))
    expect(screen.getByRole('dialog')).toBeTruthy()
    fireEvent.click(go)
    expect(await screen.findByText('Apareceu um CLAUDE.md agora; ele ficou como estava.')).toBeTruthy()
  })

  test('no answer: the reason and a way to try again', async () => {
    let fails = true
    await setup('pt', (demo) => ({ rules: async (p) => (fails ? Promise.reject(new Error('down')) : demo.rules(p)) }))
    const again = await screen.findByRole('button', { name: 'Tentar de novo' })
    fails = false
    fireEvent.click(again)
    expect(await screen.findByRole('heading', { name: 'Claude Code' })).toBeTruthy()
  })
})

describe('the overlap tab (R8 to R10)', () => {
  test('reads only when the tab opens; groups with places, uses and suggestion', async () => {
    let reads = 0
    await setup('pt', (demo) => ({ overlap: async () => (reads++, demo.overlap()) }))
    await screen.findByRole('heading', { name: 'Claude Code' })
    expect(reads).toBe(0)
    fireEvent.click(screen.getByRole('tab', { name: 'Sobreposição' }))
    const copy = (await screen.findByRole('heading', { name: 'frontend-design' })).closest('li')!
    expect(reads).toBe(1)
    expect(within(copy).getByText('Projeto ~/projetos/loja')).toBeTruthy()
    expect(within(copy).getByText('Fique com a global e apague a cópia dos projetos acima.')).toBeTruthy()
    expect(screen.getByText(/diferem: SKILL\.md, exemplos\.md/)).toBeTruthy()
    expect(screen.getByText('Veja se fazem o mesmo e fique com um só. O mais usado é commit-curto.')).toBeTruthy()
    expect(screen.getByText('Nenhuma sobreposição.')).toBeTruthy()
  })

  test('only a group the core gives an item to store has the button; a policy with problems is said', async () => {
    const place = (id: string) => ({ id, name: 'notes', project: null, path: `~/x/${id}`, description: '', enabled: true, tokens: 30, mtime: null, differs: [] })
    const base = { type: 'copy' as const, kind: 'skill' as const, leftover: 30, uses30: null, newest: null, similarity: null, mostUsed: null }
    const v: OverlapView = {
      projects: 1, overLimit: 2, invalidPolicies: ['~/.specialist-agent/policy.json'],
      ais: [{ ai: 'claude', name: 'Claude Code', groups: [
        { ...base, names: ['notes'], suggestion: 'keep-one', store: 'claude:skill:notes', required: [], places: [place('claude:skill:notes'), place('claude:skill:notes#2')] },
        { ...base, names: ['needed'], suggestion: 'keep-required', store: null, required: ['needed'], places: [place('a'), place('b')] },
      ] }],
    }
    const { store } = await setup('en', () => ({ overlap: async () => v }))
    fireEvent.click(await screen.findByRole('tab', { name: 'Overlap' }))
    expect(await screen.findByText(/what it requires is not known: ~\/\.specialist-agent\/policy\.json/)).toBeTruthy()
    expect(screen.getByText(/The team policy requires needed/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Store one in the library' }))
    expect(store.get().modal).toMatchObject({ type: 'profile', target: { mode: 'store', id: 'claude:skill:notes', name: 'notes' } })
  })
})
