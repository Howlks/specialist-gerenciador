/** @vitest-environment jsdom */
// The out-of-date Claude Code in the window: banner, confirmation, reasons, administrator button, My PC row,
// job hint and the demo's fake (claude-code-version.md R8, R10 to R13). Only the demo API: nothing runs.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { SaApi, SaEvents } from '../../src/shared/api'
import { CLAUDE_CODE_MIN, type ClaudeCodeState, type ClaudeUpdateResult, type Job, type OS, type ScanState } from '../../src/shared/types'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

const OLD: ClaudeCodeState = { version: '2.1.29', outdated: true, dir: 'C:\\Program Files\\nodejs', result: null }
const at = '2026-12-05T12:00:00.000Z'
const failed = (kind: ClaudeUpdateResult['kind'], extra: Partial<ClaudeUpdateResult> = {}): ClaudeCodeState => ({ ...OLD, result: { kind, version: '2.1.29', at, ...extra } })

/** The window with the demo API, `claudeCode` in the state, and the calls in `over`. Returns the `state` emitter. */
async function open({ claudeCode = OLD as ClaudeCodeState | null, os = 'win' as OS, lang = 'pt' as 'pt' | 'en', over = {} as Partial<SaApi>, jobs = [] as Job[] } = {}) {
  const demo = createDemoApi()
  const stateListeners: ((s: ScanState) => void)[] = []
  const api = {
    ...demo,
    ...over,
    on: (ev, fn) => {
      if (ev === 'state') stateListeners.push(fn as (s: ScanState) => void)
      return demo.on(ev, fn)
    },
  } as SaApi
  const boot = await api.boot()
  const initial = initialState({ ...boot, os })
  const store = createStore({ ...initial, lang, jobs, scan: { ...initial.scan, claudeCode } })
  render(
    <AppProvider store={store} api={api}>
      <App />
    </AppProvider>,
  )
  const emitState = (patch: Partial<ScanState>) => stateListeners.forEach((f) => f({ ...store.get().scan, ...patch }))
  return { store, api, emitState }
}

const goTo = async (name: string) => {
  fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: new RegExp(name) }))
  await screen.findByRole('heading', { level: 1, name })
}

afterEach(() => cleanup())

describe('out-of-date banner (R10)', () => {
  test('below the minimum: the text and the button, in Portuguese and English', async () => {
    await open()
    expect(await screen.findByText(`Seu Claude Code (2.1.29) está desatualizado. O Specialist Agent precisa da versão ${CLAUDE_CODE_MIN} ou mais nova para atualizar, ativar e remover plugins.`)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Atualizar o Claude' })).toBeTruthy()
    cleanup()
    await open({ lang: 'en' })
    expect(await screen.findByText(`Your Claude Code (2.1.29) is out of date. Specialist Agent needs version ${CLAUDE_CODE_MIN} or newer to update, turn on and remove plugins.`)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Update Claude' })).toBeTruthy()
  })

  test('hidden at the minimum or above, without claude and with an agent that does not send it', async () => {
    for (const claudeCode of [{ ...OLD, version: CLAUDE_CODE_MIN, outdated: false }, { ...OLD, version: '2.1.400', outdated: false }, { ...OLD, version: null, outdated: false }, null]) {
      await open({ claudeCode })
      await screen.findByRole('navigation')
      expect(screen.queryByText(/está desatualizado/)).toBeNull()
      expect(screen.queryByRole('button', { name: 'Atualizar o Claude' })).toBeNull()
      cleanup()
    }
  })

  test('the button asks for confirmation first; only "Atualizar" runs it', async () => {
    const claudeUpdate = vi.fn(async () => null)
    await open({ over: { claudeUpdate } })
    fireEvent.click(await screen.findByRole('button', { name: 'Atualizar o Claude' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Atualizar o Claude Code?')).toBeTruthy()
    expect(within(dialog).getByText('Vou rodar claude update neste computador. O resultado aparece na Fila.')).toBeTruthy()
    expect(claudeUpdate).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(claudeUpdate).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar o Claude' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Atualizar' }))
    await waitFor(() => expect(claudeUpdate).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test('in English, the confirmation says it runs claude update on this computer', async () => {
    await open({ lang: 'en' })
    fireEvent.click(await screen.findByRole('button', { name: 'Update Claude' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('I will run claude update on this computer. The result shows in Activity.')).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: 'Update' })).toBeTruthy()
  })

  test('a job that worked: the banner goes away and a line names the new version', async () => {
    const { emitState } = await open()
    await screen.findByText(/está desatualizado/)
    emitState({ claudeCode: { version: '2.1.300', outdated: false, dir: OLD.dir, result: { kind: 'updated', version: '2.1.300', at } } })
    expect(await screen.findByText('O Claude Code foi atualizado para a versão 2.1.300.')).toBeTruthy()
    expect(screen.queryByText(/está desatualizado/)).toBeNull()
  })

  test('while the job runs, the banner says so, without the button', async () => {
    const running: Job = { id: 'j1', kind: 'claude-update', title: 'Atualizar o Claude Code', targets: ['claude'], state: 'running', createdAt: at, steps: [], log: [], approval: null, results: {} }
    await open({ jobs: [running] })
    expect(await screen.findByText('Atualizando o Claude Code. Acompanhe na Fila.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Atualizar o Claude' })).toBeNull()
  })
})

describe('the reason when the version stays below the minimum (R11, R12)', () => {
  const cases: { claudeCode: ClaudeCodeState; os: OS; pt: string; en: string; command: string | null }[] = [
    { claudeCode: failed('package-manager'), os: 'win', pt: 'Este Claude Code foi instalado pelo WinGet', en: 'This Claude Code was installed with WinGet', command: 'winget upgrade Anthropic.ClaudeCode' },
    { claudeCode: failed('package-manager'), os: 'mac', pt: 'Rode no terminal o primeiro comando; se você instalou o cask claude-code@latest, rode o segundo:', en: 'Run the first command in a terminal; if you installed the claude-code@latest cask, run the second one:', command: 'brew upgrade claude-code' },
    { claudeCode: failed('package-manager'), os: 'linux', pt: 'Atualize pelo gerenciador que o instalou (apt, dnf ou apk).', en: 'Upgrade it with the package manager that installed it (apt, dnf or apk).', command: null },
    { claudeCode: failed('permission'), os: 'win', pt: 'O Claude Code está instalado numa pasta que pede permissão de administrador (C:\\Program Files\\nodejs).', en: 'Claude Code is installed in a folder that needs administrator rights (C:\\Program Files\\nodejs).', command: 'claude update' },
    { claudeCode: failed('permission'), os: 'linux', pt: 'Ajuste as permissões da pasta do npm e depois rode no terminal, sem sudo:', en: 'Fix the npm folder permissions, then run in a terminal, without sudo:', command: 'claude update' },
    { claudeCode: failed('busy'), os: 'win', pt: 'Feche as outras janelas do Claude Code e tente de novo.', en: 'Close the other Claude Code windows and try again.', command: null },
    { claudeCode: failed('blocked'), os: 'linux', pt: 'Este computador bloqueia as atualizações do Claude Code (DISABLE_UPDATES).', en: 'This computer blocks Claude Code updates (DISABLE_UPDATES).', command: null },
    { claudeCode: failed('other', { tail: ['npm error 503', 'network down'] }), os: 'mac', pt: 'O claude update não terminou. As últimas linhas foram:', en: 'claude update did not finish. The last lines were:', command: 'claude update' },
    { claudeCode: failed('admin-refused'), os: 'win', pt: 'O pedido de administrador foi recusado.', en: 'The administrator request was refused.', command: 'claude update' },
    { claudeCode: failed('admin-still-old'), os: 'win', pt: 'A janela de administrador fechou e o Claude Code continua na versão 2.1.29.', en: 'The administrator window closed and Claude Code is still at version 2.1.29.', command: 'claude update' },
  ]

  test.each(cases)('$claudeCode.result.kind on $os, in both languages, with its command', async ({ claudeCode, os, pt, en, command }) => {
    for (const [lang, text] of [['pt', pt], ['en', en]] as const) {
      await open({ claudeCode, os, lang })
      const alert = await screen.findByRole('alert')
      expect(alert.textContent).toContain(text)
      const codes = [...alert.querySelectorAll('code')].map((c) => c.textContent)
      if (command) expect(codes).toContain(command)
      else expect(within(alert).queryByRole('button', { name: lang === 'pt' ? 'Copiar' : 'Copy' })).toBeNull()
      if (claudeCode.result?.kind === 'other') expect(codes).toContain('npm error 503 · network down')
      cleanup()
    }
  })

  test('copy puts the command on the clipboard; blocked updates offer no retry', async () => {
    const copy = vi.fn(async () => true)
    await open({ claudeCode: failed('package-manager'), os: 'win', over: { copy } })
    fireEvent.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'Copiar' }))
    await waitFor(() => expect(copy).toHaveBeenCalledWith('winget upgrade Anthropic.ClaudeCode'))
    cleanup()
    // Homebrew: the claude-code@latest cask is its own command, with its own copy button.
    for (const [lang, first, second] of [['pt', 'Copiar', 'Copiar o do @latest'], ['en', 'Copy', 'Copy the @latest one']] as const) {
      const brew = vi.fn(async () => true)
      await open({ claudeCode: failed('package-manager'), os: 'mac', lang, over: { copy: brew } })
      const alert = await screen.findByRole('alert')
      expect([...alert.querySelectorAll('code')].map((c) => c.textContent)).toEqual(['brew upgrade claude-code', 'brew upgrade claude-code@latest'])
      fireEvent.click(within(alert).getByRole('button', { name: first }))
      fireEvent.click(within(alert).getByRole('button', { name: second }))
      await waitFor(() => expect(brew.mock.calls).toEqual([['brew upgrade claude-code'], ['brew upgrade claude-code@latest']]))
      cleanup()
    }
    await open({ claudeCode: failed('blocked'), os: 'win' })
    await screen.findByRole('alert')
    expect(screen.queryByRole('button', { name: 'Atualizar o Claude' })).toBeNull()
    cleanup()
    // A file in use: the update button stays, to try again.
    await open({ claudeCode: failed('busy'), os: 'win' })
    await screen.findByRole('alert')
    expect(screen.getByRole('button', { name: 'Atualizar o Claude' })).toBeTruthy()
  })

  test('the administrator button: only on Windows after a permission error, and only after its confirmation', async () => {
    for (const [claudeCode, os, shown] of [
      [failed('permission'), 'win', true],
      [failed('admin-refused'), 'win', true],
      [failed('permission'), 'mac', false],
      [failed('permission'), 'linux', false],
      [failed('busy'), 'win', false],
      [failed('other'), 'win', false],
    ] as const) {
      await open({ claudeCode, os })
      await screen.findByRole('alert')
      expect([claudeCode.result?.kind, os, !!screen.queryByRole('button', { name: 'Atualizar como administrador' })]).toEqual([claudeCode.result?.kind, os, shown])
      cleanup()
    }
    const claudeUpdateAdmin = vi.fn(async () => null)
    await open({ claudeCode: failed('permission'), os: 'win', over: { claudeUpdateAdmin } })
    fireEvent.click(await screen.findByRole('button', { name: 'Atualizar como administrador' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Atualizar como administrador?')).toBeTruthy()
    expect(within(dialog).getByText('O Windows vai pedir permissão de administrador e depois abrir uma janela do PowerShell rodando claude update. Feche essa janela quando terminar.')).toBeTruthy()
    expect(claudeUpdateAdmin).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continuar' }))
    await waitFor(() => expect(claudeUpdateAdmin).toHaveBeenCalledTimes(1))
    // The window sends no argument: the agent builds the command alone.
    expect(claudeUpdateAdmin.mock.calls[0]).toEqual([])
    cleanup()
    await open({ claudeCode: failed('permission'), os: 'win', lang: 'en' })
    fireEvent.click(await screen.findByRole('button', { name: 'Update as administrator' }))
    expect(within(await screen.findByRole('dialog')).getByText('Windows will ask for administrator permission and then open a PowerShell window running claude update. Close that window when it finishes.')).toBeTruthy()
  })

  test('"Verificar de novo" reads the version again; at the minimum the banner goes away with the line', async () => {
    const claudeCheck = vi.fn(async (): Promise<ScanState> => ({ ...(await createDemoApi().scan()), claudeCode: { version: CLAUDE_CODE_MIN, outdated: false, dir: OLD.dir, result: { kind: 'updated', version: CLAUDE_CODE_MIN, at: '2026-12-05T12:05:00.000Z' } } }))
    await open({ claudeCode: failed('admin-still-old'), over: { claudeCheck } })
    fireEvent.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'Verificar de novo' }))
    await waitFor(() => expect(claudeCheck).toHaveBeenCalledTimes(1))
    expect(await screen.findByText(`O Claude Code foi atualizado para a versão ${CLAUDE_CODE_MIN}.`)).toBeTruthy()
    expect(screen.queryByText(/está desatualizado/)).toBeNull()
  })
})

describe('My PC and the queue (R8, R10)', () => {
  test('the claude row shows the version and, below the minimum, the out-of-date state with the button', async () => {
    await open()
    await goTo('Meu PC')
    expect(screen.getByText('Versão 2.1.29')).toBeTruthy()
    expect(screen.getByText(/Desatualizado/)).toBeTruthy()
    // The banner's button and the row's.
    expect(screen.getAllByRole('button', { name: 'Atualizar o Claude' })).toHaveLength(2)
    cleanup()
    await open({ claudeCode: { ...OLD, version: '2.1.400', outdated: false }, lang: 'en' })
    await goTo('My PC')
    expect(screen.getByText('Version 2.1.400')).toBeTruthy()
    expect(screen.queryByText(/Out of date/)).toBeNull()
  })

  test('a failed plugin job while Claude Code is out of date names the likely cause', async () => {
    const demo = createDemoApi()
    const plugin = (await demo.scan()).entries.find((e) => e.source === 'plugin')!
    const job: Job = { id: 'j9', kind: 'update', title: 'Atualizar ' + plugin.name, targets: [plugin.key], state: 'error', createdAt: at, steps: [], log: ["error: unknown option '--json'"], approval: null, results: {} }
    await open({ jobs: [job] })
    await goTo('Fila')
    expect(await screen.findByText(`O Claude Code instalado (2.1.29) é mais antigo que a versão ${CLAUDE_CODE_MIN}, e isso pode ter causado o erro.`)).toBeTruthy()
    cleanup()
    await open({ jobs: [job], claudeCode: { ...OLD, version: '2.1.400', outdated: false } })
    await goTo('Fila')
    expect(screen.queryByText(/pode ter causado o erro/)).toBeNull()
  })
})

describe('demo (R13)', () => {
  test('the fake Update Claude job runs nothing and ends at the minimum version', async () => {
    const api = createDemoApi()
    const states: SaEvents['state'][] = []
    api.on('state', (s) => void states.push(s))
    await api.boot()
    const job = await api.claudeUpdate()
    expect(job).toMatchObject({ kind: 'claude-update', targets: ['claude'] })
    await waitFor(() => expect(states.at(-1)?.claudeCode).toMatchObject({ version: CLAUDE_CODE_MIN, outdated: false, result: { kind: 'updated' } }), { timeout: 5000 })
    // Not after a permission error, and not outside Windows: no administrator job.
    expect(await api.claudeUpdateAdmin()).toBeNull()
    expect((await api.claudeCheck()).claudeCode?.version).toBe(CLAUDE_CODE_MIN)
  })
})
