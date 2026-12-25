/** @vitest-environment jsdom */
// The whole window in demo mode: screens, drawer, install plan, queue, account and language.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import { AI_NAME } from 'specialist-context/browser'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

async function mount(initialRequest: { ids: string[]; from: 'site' } | null = null, lang: 'pt' | 'en' = 'pt') {
  const api = createDemoApi()
  const boot = await api.boot()
  const store = createStore({ ...initialState(boot), lang })
  render(
    <AppProvider store={store} api={api}>
      <App initialRequest={initialRequest} />
    </AppProvider>,
  )
  return { api, store }
}

const nav = (name: RegExp) => fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name }))

afterEach(cleanup)

describe('window in demo mode', () => {
  test('shows the installed items with status and the update all button', async () => {
    await mount()
    expect(screen.getByRole('heading', { level: 1, name: 'Instalados' })).toBeTruthy()
    expect(screen.getAllByRole('row').length).toBeGreaterThan(10)
    // Table for the screen reader: each column of each row is a cell or a column header.
    expect(screen.getAllByRole('columnheader').length).toBeGreaterThan(0)
    for (const line of screen.getAllByRole('row')) for (const c of Array.from(line.children)) expect(['cell', 'columnheader']).toContain(c.getAttribute('role'))
    expect(screen.getByRole('button', { name: /Atualizar tudo \(4\)/ })).toBeTruthy()
    expect(screen.getAllByText(/Atualização/).length).toBeGreaterThan(0)
  })

  test('each menu screen opens with its own title', async () => {
    await mount()
    const screens: [RegExp, string][] = [
      [/Na web/, 'Na web'],
      [/Descobrir/, 'Descobrir'],
      [/Packs/, 'Packs'],
      [/Criar/, 'Criar uma skill'],
      [/Uso/, 'Uso'],
      [/Fila/, 'Fila'],
      [/Meu PC/, 'Meu PC'],
      [/Ajustes/, 'Ajustes'],
    ]
    for (const [button, title] of screens) {
      nav(button)
      expect(await screen.findByRole('heading', { level: 1, name: title })).toBeTruthy()
    }
  })

  test('a link with an id outside the catalog warns instead of disappearing', async () => {
    await mount({ ids: ['nao-existe', 'superpowers'], from: 'site' })
    expect(await screen.findByText(/Não achei no catálogo: nao-existe/)).toBeTruthy()
    expect(await screen.findByRole('dialog')).toBeTruthy()
    cleanup()
    await mount({ ids: ['SA-XXXX'], from: 'site' })
    expect(await screen.findByText(/Não achei no catálogo: SA-XXXX/)).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test('the row opens the details drawer and Esc closes it', async () => {
    await mount()
    fireEvent.click(screen.getByText('Superpowers'))
    const drawer = await screen.findByRole('dialog', { name: 'Superpowers' })
    expect(within(drawer).getByText('O que ele faz')).toBeTruthy()
    expect(within(drawer).getByRole('tab', { name: 'Segurança' })).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  test('install from Descobrir: plan, confirmation and the job in the Fila', async () => {
    const { store } = await mount()
    nav(/Descobrir/)
    fireEvent.change(screen.getByPlaceholderText(/Buscar/), { target: { value: 'Task Master' } })
    const card = (await screen.findAllByRole('article')).find((a) => within(a).queryByText(/Task ?Master/i))!
    fireEvent.click(within(card).getByRole('button', { name: /^Instalar: / }))
    const plan = await screen.findByRole('dialog', { name: /Instalar 1 item/ })
    fireEvent.click(within(plan).getByRole('button', { name: /^Instalar 1/ }))
    await waitFor(() => expect(store.get().view).toBe('activity'))
    expect(await screen.findByText(/Instalar 1 item/)).toBeTruthy()
    await waitFor(() => expect(['done', 'manual']).toContain(store.get().jobs[0]?.state), { timeout: 8000 })
  }, 10000)

  test('advanced use: the warning shows on the card and the plan only installs after confirming the reading', async () => {
    await mount()
    nav(/Descobrir/)
    fireEvent.change(screen.getByPlaceholderText(/Buscar/), { target: { value: 'frida' } })
    const card = (await screen.findAllByRole('article')).find((a) => within(a).queryByText('Frida'))!
    expect(within(card).getByText('Uso avançado')).toBeTruthy()
    fireEvent.click(within(card).getByRole('button', { name: /^Instalar: / }))
    const plan = await screen.findByRole('dialog', { name: /Instalar/ })
    expect(within(plan).getAllByText(/aparelho de teste/).length).toBeGreaterThan(0)
    const install = within(plan).getByRole('button', { name: /^Instalar \d/ }) as HTMLButtonElement
    expect(install.disabled).toBe(true)
    fireEvent.click(within(plan).getByRole('checkbox', { name: /Li os avisos de uso avançado/ }))
    expect(install.disabled).toBe(false)
  })

  test('advanced use through the pack: Ghidra alone also asks for confirmation, with the pack warning', async () => {
    await mount()
    nav(/Descobrir/)
    fireEvent.change(screen.getByPlaceholderText(/Buscar/), { target: { value: 'ghidra' } })
    const card = (await screen.findAllByRole('article')).find((a) => within(a).queryByRole('heading', { name: /^Ghidra/ }))!
    fireEvent.click(within(card).getByRole('button', { name: /^Instalar: / }))
    const plan = await screen.findByRole('dialog', { name: /Instalar/ })
    expect(within(plan).getByText(/Programas do PC por dentro:/)).toBeTruthy()
    expect((within(plan).getByRole('button', { name: /^Instalar \d/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  test('enabling and disabling shows the item busy until the job ends', async () => {
    await mount()
    const sw = screen.getByRole('switch', { name: /Superpowers/ })
    fireEvent.click(sw)
    await waitFor(() => expect(screen.getByRole('switch', { name: /Superpowers/ }).getAttribute('aria-busy')).toBe('true'))
    await waitFor(() => expect(screen.getByRole('switch', { name: /Superpowers/ }).getAttribute('aria-checked')).toBe('false'), { timeout: 4000 })
  })

  test('account: sign in, see the items chosen on the site and confirm before deleting from Drive', async () => {
    await mount()
    nav(/Ajustes/)
    fireEvent.click(await screen.findByRole('button', { name: 'Entrar com Google' }))
    expect(await screen.findByText('voce@exemplo.com', {}, { timeout: 3000 })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Apagar meus dados do Drive/ }))
    const confirm = await screen.findByRole('dialog', { name: /Apagar seus dados do Drive/ })
    // The erase revokes the grant the site and the manager share (manager/google-account.md R13).
    expect(confirm.textContent).toContain('desconecta o app da sua Conta do Google em todos os computadores e no site')
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    nav(/Instalados/)
    expect(await screen.findByRole('heading', { name: 'Escolhidos no site' })).toBeTruthy()
  })

  test('while reading what is installed, shows the loading panel with the explanation and the bar', async () => {
    const { store } = await mount()
    act(() => store.set((s) => ({ scan: { ...s.scan, entries: [], scannedAt: null } })))
    expect(await screen.findByRole('heading', { name: 'Lendo o que está instalado neste computador' })).toBeTruthy()
    expect(screen.getByRole('progressbar', { name: 'Lendo o que está instalado neste computador' })).toBeTruthy()
  })

  test('new agent version: ready to restart, available to download or, outside the installation, how to update', async () => {
    const { store } = await mount()
    act(() => store.set({ update: { status: 'ready', version: '9.9.9', percent: 100, manual: false } }))
    expect(await screen.findByText('Versão 9.9.9 pronta')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reiniciar e atualizar' })).toBeTruthy()
    act(() => store.set({ update: { status: 'available', version: '9.9.9', percent: null, manual: false } }))
    expect(await screen.findByText('Versão 9.9.9 disponível')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Baixar' })).toBeTruthy()
    act(() => store.set({ update: { status: 'available', version: '9.9.9', percent: null, manual: true } }))
    expect(await screen.findByRole('button', { name: 'Como atualizar' })).toBeTruthy()
    // A signature problem is never silent (agent-self-update R20).
    act(() => store.set({ update: { status: 'error', failure: 'signature', version: '9.9.9', percent: null, manual: false } }))
    expect(await screen.findByText(/assinatura da versão 9\.9\.9 não existe ou não confere/)).toBeTruthy()
    act(() => store.set({ update: { status: 'error', failure: 'signature-unchecked', version: '9.9.9', percent: null, manual: false } }))
    expect(await screen.findByText(/Não consegui conferir a assinatura da versão 9\.9\.9/)).toBeTruthy()
    // Neither is a download that got no answer; a check that got none (no version) stays in Settings.
    act(() => store.set({ update: { status: 'error', failure: 'no-answer', version: '9.9.9', percent: null, manual: false } }))
    expect(await screen.findByText('O servidor não respondeu, e nada mudou aqui. Basta tentar de novo mais tarde.')).toBeTruthy()
    act(() => store.set({ update: { status: 'error', failure: 'no-answer', version: null, percent: null, manual: false } }))
    await waitFor(() => expect(screen.queryByText(/O servidor não respondeu/)).toBeNull())
  })

  test('Cursor and Codex in Installed: source line, AI chips with counts and filter, no usage (manager-across-ais R9, R10)', async () => {
    const { store } = await mount()
    const row = (name: string) => screen.getByText(name).closest('[role="row"]') as HTMLElement
    const three = row('Three.js Game Skills')
    expect(within(three).getByText(/^Cursor · ~[\\/]\.cursor[\\/]skills[\\/]threejs-game$/)).toBeTruthy()
    expect(within(row('Chrome DevTools MCP')).getByText('Cursor · Conector · npx chrome-devtools-mcp@latest')).toBeTruthy()
    expect(within(row('CTF Skills')).getByText(/^Codex \+ outras 6 IAs · ~[\\/]\.agents[\\/]skills[\\/]ctf-skills$/)).toBeTruthy()
    // The switch of each one, and usage `—` even with Claude Code history under the same names.
    expect(within(three).getByRole('switch').getAttribute('aria-checked')).toBe('true')
    act(() =>
      store.set((s) => {
        const tt = s.usage![s.usageDays]!
        return { usage: { ...s.usage, [s.usageDays]: { ...tt, count: { ...tt.count, 'skill:threejs-game': 40, 'mcp:chrome-devtools': 40 }, last: { ...tt.last, 'skill:threejs-game': tt.from } } } }
      }),
    )
    expect(row('Three.js Game Skills').textContent).toContain('—')
    // The AI chips, each with its count, and the filter.
    const chip = (name: RegExp) => screen.getByRole('button', { name })
    expect(within(screen.getByRole('group', { name: 'Filtrar por IA' })).getByRole('button', { name: /^Todas as IAs/ })).toBeTruthy()
    expect(chip(/^Todas as IAs/)).toBeTruthy()
    expect(chip(/^Cursor\s*3$/)).toBeTruthy()
    expect(chip(/^Codex\s*1$/)).toBeTruthy()
    expect(chip(/^Claude Code\s*\d+$/)).toBeTruthy()
    fireEvent.click(chip(/^Cursor/))
    expect(screen.queryByText('Superpowers')).toBeNull()
    // CTF Skills is in the folder Codex and Cursor both read.
    expect(screen.getByText('CTF Skills')).toBeTruthy()
    expect(screen.getByText('Three.js Game Skills')).toBeTruthy()
    fireEvent.click(chip(/^Codex/))
    expect(screen.queryByText('Three.js Game Skills')).toBeNull()
    fireEvent.click(chip(/^Todas as IAs/))
    expect(screen.getByText('Superpowers')).toBeTruthy()
    // The Usage screen shows them only under "Peso por IA", each with its switch.
    nav(/Uso/)
    await screen.findByRole('heading', { level: 1, name: 'Uso' })
    const cursor = screen.getByRole('region', { name: /^Cursor/ })
    expect(within(cursor).getAllByRole('switch')).toHaveLength(2)
    expect(within(cursor).getByText('Chrome DevTools MCP')).toBeTruthy()
    expect(screen.getAllByText('Three.js Game Skills')).toHaveLength(1)
  })

  test('the AI chips in English, and "Na web" without Cursor and Codex (manager-across-ais R9, R11)', async () => {
    await mount(null, 'en')
    expect(within(screen.getByRole('group', { name: 'Filter by AI' })).getByRole('button', { name: /^All AIs/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Cursor\s*3$/ })).toBeTruthy()
    cleanup()
    await mount()
    nav(/Na web/)
    await screen.findByRole('heading', { level: 1, name: 'Na web' })
    expect(screen.queryByText('Three.js Game Skills')).toBeNull()
    expect(screen.queryByText('CTF Skills')).toBeNull()
    expect(screen.queryByText('Chrome DevTools MCP')).toBeNull()
  })

  test('an item only in Cursor stays offered in Descobrir, until Cursor is picked in the plan (manage-cursor-and-codex R15, R17)', async () => {
    const { store } = await mount()
    nav(/Descobrir/)
    fireEvent.change(screen.getByPlaceholderText(/Buscar/), { target: { value: 'Three.js Game' } })
    const card = (await screen.findAllByRole('article')).find((a) => within(a).queryByText('Three.js Game Skills'))!
    fireEvent.click(within(card).getByRole('button', { name: 'Instalar: Three.js Game Skills' }))
    const plan = await screen.findByRole('dialog', { name: /Instalar 1 item/ })
    fireEvent.click(await within(plan).findByRole('button', { name: 'Cursor' }))
    await waitFor(() => expect(store.get().destination).toBe('cursor'))
    const open = store.get().modal
    expect(open?.type === 'plan' && open.plan?.ai).toBe('cursor')
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.queryByRole('button', { name: 'Instalar: Three.js Game Skills' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Claude Code/ }))
    expect(screen.getByRole('button', { name: 'Instalar: Three.js Game Skills' })).toBeTruthy()
  })

  test('installing in Codex from the window adds the Codex entry, and turning it off keeps it in the list (R1, R2, R15)', async () => {
    const { api, store } = await mount()
    nav(/Descobrir/)
    fireEvent.change(screen.getByPlaceholderText(/Buscar/), { target: { value: 'Task Master' } })
    const card = (await screen.findAllByRole('article')).find((x) => within(x).queryByText(/Task Master/))!
    fireEvent.click(within(card).getByRole('button', { name: /^Instalar: / }))
    const plan = await screen.findByRole('dialog', { name: /Instalar 1 item/ })
    fireEvent.click(await within(plan).findByRole('button', { name: 'Codex' }))
    await waitFor(() => expect((within(plan).getByRole('button', { name: /^Instalar 1/ }) as HTMLButtonElement).disabled).toBe(false))
    // No command runs: the agent registers the connector itself, and the line says so instead of "(0)" (install-plan-and-advanced-use.md R7).
    expect(within(plan).getByText('Ver o que vai ser feito (1)')).toBeTruthy()
    expect(within(plan).queryByText(/Ver os comandos/)).toBeNull()
    fireEvent.click(within(plan).getByRole('button', { name: /^Instalar 1/ }))
    const entry = () => store.get().scan.entries.find((e) => e.key.startsWith('codex:mcp:'))
    await waitFor(() => expect(entry()).toBeTruthy(), { timeout: 8000 })
    expect(store.get().jobs[0]!.title).toMatch(/Codex$/)
    await api.toggle(entry()!.key, false)
    await waitFor(() => expect(entry()).toMatchObject({ enabled: false, stored: true, can: { toggle: true, remove: false } }), { timeout: 8000 })
  }, 20000)

  test.each(['antigravity', 'vscode', 'gemini-cli', 'windsurf', 'opencode'] as const)('%s: its chip, its item off, on and removed, and the plan into it (manage-cursor-and-codex R1, R2, R7, R15)', async (ai) => {
    const { api, store } = await mount()
    const name = AI_NAME[ai]
    const pattern = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    fireEvent.click(within(screen.getByRole('group', { name: 'Filtrar por IA' })).getByRole('button', { name: new RegExp('^' + pattern) }))
    expect(screen.queryByText('Superpowers')).toBeNull()
    const own = () => store.get().scan.entries.find((e) => e.ai === ai)
    const row = () => screen.getByText(own()!.name).closest('[role="row"]') as HTMLElement
    expect(within(row()).getByText(new RegExp('^' + pattern + ' · '))).toBeTruthy()
    // The sample one of OpenCode starts stashed: it only turns on.
    if (own()!.enabled) {
      fireEvent.click(within(row()).getByRole('switch'))
      await waitFor(() => expect(own()).toMatchObject({ enabled: false, stored: true, can: { toggle: true, remove: false } }), { timeout: 8000 })
    }
    await api.toggle(own()!.key, true)
    await waitFor(() => expect(own()).toMatchObject({ enabled: true, can: { toggle: true, remove: true } }), { timeout: 8000 })
    await api.remove(own()!.key)
    await waitFor(() => expect(own()).toBeUndefined(), { timeout: 8000 })
    const plan = await api.plan(['supabase-mcp', 'superpowers'], ai)
    expect(plan.items.map((i) => [i.ai, i.status, i.reason])).toEqual([[ai, 'install', null], [ai, 'skip', `Sem receita para o ${name}: só no Claude Code`]])
  }, 30000)

  test('changing the language changes the window texts', async () => {
    await mount()
    nav(/Ajustes/)
    fireEvent.change(await screen.findByRole('combobox', { name: 'Idioma' }), { target: { value: 'en' } })
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeTruthy()
    expect(within(screen.getByRole('navigation')).getByRole('button', { name: /Installed/ })).toBeTruthy()
  })
})
