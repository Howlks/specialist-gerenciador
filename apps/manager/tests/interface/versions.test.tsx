/** @vitest-environment jsdom */
// In the window: roll back with confirmation, skip the new version and what's new in the drawer and in the Queue.
import type { ReactNode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import { readReleaseChanges, startsToAsk } from '@specialist-agent/core/release-changes'
import type { ReleaseView } from '../../src/shared/types'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { ReleaseChanges } from '../../src/interface/src/features/versions/ReleaseChanges'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

async function mount(lang: 'pt' | 'en' = 'pt', node?: ReactNode) {
  const api = createDemoApi()
  const boot = await api.boot()
  const store = createStore({ ...initialState(boot), lang })
  render(
    <AppProvider store={store} api={api}>
      {node ?? <App />}
    </AppProvider>,
  )
  return { store }
}

afterEach(cleanup)

describe('versions', () => {
  test('roll back version: confirms with the version, the date and the plan code, and goes to the Fila', async () => {
    const { store } = await mount()
    store.set({ drawer: { key: 'skill:roblox-game' } })
    const drawer = await screen.findByRole('dialog')
    // The version actions live in the drawer's "Instalar" tab (drawer-and-media.md R25).
    fireEvent.click(within(drawer).getByRole('tab', { name: 'Instalar' }))
    fireEvent.click(within(drawer).getByRole('button', { name: 'Voltar versão' }))
    const modal = await screen.findByRole('dialog', { name: /para a versão anterior/ })
    expect(within(modal).getByText(/Volta para 4d1e0b7/)).toBeTruthy()
    expect(within(modal).getByText(/Código do plano: SA-/)).toBeTruthy()
    expect(store.get().jobs).toHaveLength(0)
    fireEvent.click(within(modal).getByRole('button', { name: 'Voltar versão' }))
    await waitFor(() => expect(store.get().view).toBe('activity'))
    await waitFor(() => expect(store.get().jobs[0]?.kind).toBe('rollback'))
  })

  test('skipping the new version hides the warning until another version; notifying again undoes it', async () => {
    const { store } = await mount()
    const key = 'plugin:superpowers@claude-plugins-official'
    store.set({ drawer: { key } })
    const drawer = await screen.findByRole('dialog')
    // The version actions live in the drawer's "Instalar" tab (drawer-and-media.md R25).
    fireEvent.click(within(drawer).getByRole('tab', { name: 'Instalar' }))
    fireEvent.click(within(drawer).getByRole('button', { name: 'Ignorar a versão 6.4.2' }))
    await waitFor(() => expect(store.get().scan.statuses[key]).toMatchObject({ status: 'atualizado', ignored: '6.4.2' }))
    expect(await within(drawer).findByText('6.4.2 ignorada')).toBeTruthy()
    fireEvent.click(within(drawer).getByRole('button', { name: 'Voltar a avisar' }))
    await waitFor(() => expect(store.get().scan.statuses[key]?.status).toBe('atualizar'))
  })

  test('what\'s new: loads only when the person opens it, in the drawer and in the Fila', async () => {
    const { store } = await mount()
    const key = 'plugin:superpowers@claude-plugins-official'
    store.set({ drawer: { key } })
    const drawer = await screen.findByRole('dialog')
    // The version actions live in the drawer's "Instalar" tab (drawer-and-media.md R25).
    fireEvent.click(within(drawer).getByRole('tab', { name: 'Instalar' }))
    expect(within(drawer).queryByText(/Brainstorm mais rápido/)).toBeNull()
    const det = within(drawer).getByText('O que mudou').closest('details')!
    det.open = true
    fireEvent(det, new Event('toggle'))
    expect(await within(drawer).findByText(/Brainstorm mais rápido/)).toBeTruthy()
    fireEvent.click(within(drawer).getByRole('button', { name: /Atualizar/ }))
    await waitFor(() => expect(store.get().jobs[0]?.kind).toBe('update'))
    store.set({ view: 'activity', drawer: null })
    expect((await screen.findAllByText('O que mudou')).length).toBeGreaterThan(0)
  })
})

// A released commit's summary, as ops-full-scan writes it in security.changes (catalog-security R27).
const FROM = '1'.repeat(40)
const IN_USE = '2'.repeat(40)
const RELEASED = '3'.repeat(40)
function view(changes: Record<string, unknown> | null, o: Partial<ReleaseView> = {}): ReleaseView {
  const summary = changes && readReleaseChanges({ changes: { from: FROM, at: '2026-12-01', findings: [], ...changes } })
  return { commit: RELEASED, from: FROM, summary, partial: false, asks: startsToAsk(summary), text: { files: [], more: 0 }, ...o }
}
const LINES = {
  pt: { internet: 'A nova versão passa a usar a internet.', terminal: 'A nova versão passa a rodar comandos no terminal.', outside: 'A nova versão passa a mexer em arquivos fora do projeto.' },
  en: { internet: 'The new version starts to use the internet.', terminal: 'The new version starts to run terminal commands.', outside: 'The new version starts to reach files outside the project.' },
} as const

describe('what changed in a released commit (rollback-skip-whats-new R25 to R28)', () => {
  const openDrawer = async (lang: 'pt' | 'en') => {
    const { store } = await mount(lang)
    store.set({ drawer: { key: 'skill:roblox-game' } })
    const drawer = await screen.findByRole('dialog')
    fireEvent.click(within(drawer).getByRole('tab', { name: lang === 'en' ? 'Install' : 'Instalar' }))
    const det = within(drawer).getByText(lang === 'en' ? 'What changed' : 'O que mudou').closest('details')!
    det.open = true
    fireEvent(det, new Event('toggle'))
    return { drawer, store }
  }

  test('in the drawer, in pt: the three lines above the rest, the "covers only" note, the text before and after with the cut mark', async () => {
    const { drawer } = await openDrawer('pt')
    const internet = await within(drawer).findByText(LINES.pt.internet)
    expect(within(drawer).getByText(LINES.pt.terminal)).toBeTruthy()
    expect(within(drawer).getByText(LINES.pt.outside)).toBeTruthy()
    // What triggered each line: the entry as written, the hook event and the finding by its text.
    expect(within(drawer).getByText('WebFetch')).toBeTruthy()
    expect(within(drawer).getByText(/roda sozinho no evento PostToolUse do Claude Code/)).toBeTruthy()
    expect(within(drawer).getByText('Read(~/Documents/Roblox/**)')).toBeTruthy()
    expect(within(drawer).getAllByText(/Baixa e roda um script de instalação da internet/).length).toBeGreaterThan(0)
    // Inside the "Por causa de:" list, the finding joins the sentence: lower-case first letter, no period of its own.
    expect(within(drawer).getByText(/^Por causa de: , baixa e roda um script de instalação da internet$/)).toBeTruthy()
    // The lines come before the summary and the text.
    const summary = within(drawer).getByText(/Versão analisada a1b2c3d, liberada em/)
    expect(internet.compareDocumentPosition(summary) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(drawer).getByText(/Este resumo cobre só a última versão liberada, desde 5e6f7a8\. A sua é 9f2c1ab/)).toBeTruthy()
    expect(within(drawer).getByText('Texto das instruções, antes e depois')).toBeTruthy()
    expect(within(drawer).getAllByText('Antes').length).toBeGreaterThan(0)
    expect(within(drawer).getAllByText('Depois').length).toBeGreaterThan(0)
    expect(within(drawer).getByText(/Fetch the latest Roblox API docs/)).toBeTruthy()
    expect(within(drawer).getAllByText('Cortado em 8.000 caracteres.').length).toBeGreaterThan(0)
    // The text is plain text in a <pre>, never Markdown.
    expect(within(drawer).getByText(/# Roblox game[\s\S]*Fetch the latest/).tagName).toBe('PRE')
    // The compare link stays.
    expect(within(drawer).getByRole('link', { name: /Ver todas as mudanças no GitHub/ })).toBeTruthy()
  })

  test('in en: the same lines, note and text', async () => {
    const { drawer } = await openDrawer('en')
    expect(await within(drawer).findByText(LINES.en.internet)).toBeTruthy()
    expect(within(drawer).getByText(LINES.en.terminal)).toBeTruthy()
    expect(within(drawer).getByText(LINES.en.outside)).toBeTruthy()
    expect(within(drawer).getByText(/runs on its own at the Claude Code PostToolUse event/)).toBeTruthy()
    expect(within(drawer).getByText(/^Because of: , downloads and runs an install script from the internet$/)).toBeTruthy()
    expect(within(drawer).getByText(/This summary covers only the last released version, since 5e6f7a8\. Yours is 9f2c1ab/)).toBeTruthy()
    expect(within(drawer).getByText('Instruction text, before and after')).toBeTruthy()
    expect(within(drawer).getAllByText('Cut at 8,000 characters.').length).toBeGreaterThan(0)
  })

  const CASES: [keyof (typeof LINES)['pt'], Record<string, unknown>, RegExp][] = [
    ['internet', { access: { tools: ['WebSearch'], hooks: [] } }, /WebSearch/],
    ['internet', { findings: ['envia-dados'] }, /Manda dados ou chaves para a internet/],
    ['internet', { findings: ['baixa-e-executa'] }, /baixar um script da internet e rodar/],
    ['terminal', { access: { tools: ['PowerShell(Get-ChildItem *)'], hooks: [] } }, /PowerShell\(Get-ChildItem \*\)/],
    ['terminal', { access: { tools: [], hooks: ['Stop'] } }, /evento Stop/],
    ['terminal', { findings: ['sudo'] }, /senha de administrador/],
    ['terminal', { scripts: [{ file: 'package.json', name: 'postinstall' }] }, /package\.json: postinstall/],
    ['outside', { access: { tools: ['Edit(C:\\Users\\voce\\.bashrc)'], hooks: [] } }, /Edit\(C:\\Users/],
    ['outside', { findings: ['credenciais'] }, /arquivos de senha/],
  ]
  test.each(CASES)('only the %s line, from %j', async (kind, changes, why) => {
    await mount('pt', <ReleaseChanges view={view(changes)} />)
    for (const [k, line] of Object.entries(LINES.pt)) expect(!!screen.queryByText(line)).toBe(k === kind)
    expect(screen.getAllByText(why).length).toBeGreaterThan(0)
  })

  test('no line when nothing new is asked for, a project path or no summary', async () => {
    await mount('pt', <ReleaseChanges view={view({ access: { tools: ['Read(src/**)', 'Grep'], hooks: [] }, findings: ['sem-licenca'], instructions: { files: ['SKILL.md'], lines: 3 } })} />)
    for (const line of Object.values(LINES.pt)) expect(screen.queryByText(line)).toBeNull()
    expect(screen.getByText('1 arquivo de instrução mudou (3 linhas).')).toBeTruthy()
    cleanup()
    await mount('en', <ReleaseChanges view={view(null)} />)
    for (const line of Object.values(LINES.en)) expect(screen.queryByText(line)).toBeNull()
    expect(screen.queryByText(/covers only/)).toBeNull()
  })

  test('the "covers only" note: shown when the summary starts at another commit or the one in use is unknown, never otherwise', async () => {
    await mount('pt', <ReleaseChanges view={view({}, { from: IN_USE, partial: true })} />)
    expect(screen.getByText(/cobre só a última versão liberada, desde 1111111\. A sua é 2222222/)).toBeTruthy()
    cleanup()
    await mount('en', <ReleaseChanges view={view({}, { from: null, partial: true, text: { why: 'no-commit' } })} />)
    expect(screen.getByText(/I don't know which version you have, so more may have changed/)).toBeTruthy()
    expect(screen.getByText(/I don't know which version you have, so I can't show the instruction text/)).toBeTruthy()
    cleanup()
    await mount('pt', <ReleaseChanges view={view({})} />)
    expect(screen.queryByText(/cobre só/)).toBeNull()
  })

  test('the text: added, removed and changed files, a file too large, the cut mark, the rest counted and why there is none', async () => {
    const files: ReleaseView['text'] = {
      files: [
        { path: 'SKILL.md', status: 'changed', before: { text: 'old line', cut: false }, after: { text: 'x'.repeat(8000), cut: true } },
        { path: 'agents/big.md', status: 'added', before: null, after: { text: null, cut: false } },
        { path: 'commands/gone.md', status: 'removed', before: { text: 'gone', cut: false }, after: null },
      ],
      more: 2,
    }
    await mount('pt', <ReleaseChanges view={view({}, { text: files })} />)
    expect(screen.getByText('old line').tagName).toBe('PRE')
    expect(screen.getByText('x'.repeat(8000))).toBeTruthy()
    expect(screen.getAllByText('Cortado em 8.000 caracteres.')).toHaveLength(1)
    expect(screen.getByText('Grande demais para mostrar aqui.')).toBeTruthy()
    expect(screen.getByText('novo')).toBeTruthy()
    expect(screen.getByText('removido')).toBeTruthy()
    expect(screen.getByText('E mais 2 arquivos de instrução.')).toBeTruthy()
    cleanup()
    for (const [why, text] of [
      ['no-git', 'Without git on this computer'],
      ['no-net', 'In offline mode'],
      ['fetch-failed', "I couldn't fetch both versions"],
      ['too-many-files', 'file list is too large to compare here'],
    ] as const) {
      await mount('en', <ReleaseChanges view={view({ findings: ['hooks'] }, { text: { why } })} />)
      expect(screen.getByText(new RegExp(text))).toBeTruthy()
      // The summary and the lines still show without the text (R29).
      expect(screen.getByText(LINES.en.terminal)).toBeTruthy()
      cleanup()
    }
    await mount('pt', <ReleaseChanges view={view({})} />)
    expect(screen.getByText('Nenhum arquivo de instrução mudou.')).toBeTruthy()
  })
})
