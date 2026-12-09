/** @vitest-environment jsdom */
// "Hooks e permissões" in Installed (hooks-and-permissions.md) on the demo: the sources, what each hook runs with its
// secret masked, the risk flags, the note on projects not read, who switches each one off, and the confirmation before a
// switch-off or a switch-on, which sends only the id.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import type { SaApi } from '../../src/shared/api'
import type { HooksView, Lang } from '../../src/shared/types'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { en, pt } from '../../src/interface/src/i18n'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

async function setup(lang: Lang = 'pt', over: (demo: SaApi) => Partial<SaApi> = () => ({})) {
  const demo = createDemoApi()
  const store = createStore({ ...initialState(await demo.boot()), lang })
  const sent: { call: string; args: unknown[] }[] = []
  let reads = 0
  const api = {
    ...demo,
    hooksAndPermissions: async () => (reads++, demo.hooksAndPermissions()),
    settingOff: async (...args: [string]) => (sent.push({ call: 'settingOff', args }), demo.settingOff(...args)),
    settingOn: async (...args: [string]) => (sent.push({ call: 'settingOn', args }), demo.settingOn(...args)),
    ...over(demo),
  } as SaApi
  render(
    <AppProvider store={store} api={api}>
      <App initialRequest={null} />
    </AppProvider>,
  )
  return { store, sent, reads: () => reads }
}

/** Opens the tab and gives its panel. */
async function openTab(name: RegExp) {
  fireEvent.click(await screen.findByRole('tab', { name }))
  return screen.getByRole('tabpanel')
}

afterEach(cleanup)

describe('the tab (R2 to R5, R11)', () => {
  test('sources, what each hook runs, the masked secret, the flags and the note on other projects (pt)', async () => {
    await setup('pt')
    const tab = await screen.findByRole('tab', { name: /^Hooks e permissões/ })
    // Its count: hooks plus rules of the demo.
    expect(tab.textContent).toMatch(/Hooks e permissões\s*12$/)
    const panel = await openTab(/^Hooks e permissões/)
    expect(within(panel).getByText(/3 projetos onde o Claude Code já rodou.*Outros projetos não foram lidos\./)).toBeTruthy()
    for (const title of ['Hooks (7)', 'Regras de permissão (5)', 'Modo de permissão padrão', 'Desligados por aqui (1)']) expect(within(panel).getByRole('heading', { name: title })).toBeTruthy()
    // What each handler runs, by type (R3).
    expect(within(panel).getByText('https://hooks.example.com/notify?token=***')).toBeTruthy()
    expect(within(panel).getByText('node ~/.claude/hooks/guard-bash.js')).toBeTruthy()
    expect(within(panel).getByText('github › list_commits')).toBeTruthy()
    expect(within(panel).getByText('Confira se os testes rodaram antes de terminar.')).toBeTruthy()
    for (const type of ['comando', 'endereço', 'ferramenta de conector', 'prompt', 'agente']) expect(within(panel).getAllByText(type).length).toBeGreaterThan(0)
    // The flags (R4).
    expect(within(panel).getByText('ignora as permissões')).toBeTruthy()
    expect(within(panel).getByText('libera tudo')).toBeTruthy()
    expect(within(panel).getByText('segredo em texto puro (escondido aqui)')).toBeTruthy()
    // Sources and files.
    for (const src of ['usuário', 'projeto · ~/dev/loja', 'plugin', 'skill', 'subagente', 'política gerenciada', 'local (projeto) · ~/dev/loja'])
      expect(within(panel).getAllByText(src).length).toBeGreaterThan(0)
    expect(within(panel).getByText(/Um arquivo não pôde ser lido/)).toBeTruthy()
    expect(within(panel).getByText(/JSON inválido/)).toBeTruthy()
    // The banner's text is a <p>: no list or other block inside it (invalid HTML).
    expect(panel.querySelector('p ul, p ol, p div')).toBeNull()
  })

  test('who switches it off: read-only policy, the plugin, the skill and the subagent (R5)', async () => {
    const { store } = await setup('pt')
    const panel = await openTab(/^Hooks e permissões/)
    expect(within(panel).getAllByText('Só leitura: vem da política gerenciada.')).toHaveLength(2)
    expect(within(panel).getByText(/Desliga só junto com o plugin superpowers\./)).toBeTruthy()
    expect(within(panel).getByText(/Desliga só junto com a skill commit-helper\./)).toBeTruthy()
    expect(within(panel).getByText('Desliga só junto com o subagente revisor.')).toBeTruthy()
    // Switchable: the user's, the project's and the local ones.
    // Each button names its hook or rule (installed-screen.md R33).
    expect(within(panel).getAllByRole('button', { name: /^Desligar: / })).toHaveLength(7)
    for (const name of ['Desligar: PreToolUse (Bash)', 'Desligar: Stop', 'Desligar: permitir Bash', 'Desligar: negar Read(./secrets/**)']) expect(within(panel).getByRole('button', { name })).toBeTruthy()
    expect(within(panel).getByRole('button', { name: 'Ligar: permitir Bash(rm:*)' })).toBeTruthy()
    fireEvent.click(within(panel).getByRole('button', { name: 'Ver plugin' }))
    expect(store.get().drawer).toEqual({ key: 'plugin:superpowers@claude-plugins-official' })
    fireEvent.click(within(panel).getByRole('button', { name: 'Ver skill' }))
    expect(store.get().drawer).toEqual({ key: 'skill:commit-helper' })
  })

  test('the tab bar moves with the arrow keys between the tabs shown (installed-screen.md R30)', async () => {
    await setup('pt')
    await screen.findByRole('tab', { name: /^Hooks e permissões/ })
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map((t) => t.textContent?.replace(/\d+$/, ''))).toEqual(['Plugins, skills e conectores', 'Programas e pastas', 'Hooks e permissões'])
    fireEvent.keyDown(tabs[0]!, { key: 'End' })
    expect(screen.getByRole('tab', { name: /^Hooks e permissões/ }).getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(screen.getByRole('tab', { name: /^Hooks e permissões/ }), { key: 'ArrowRight' })
    expect(screen.getByRole('tab', { name: /^Plugins, skills/ }).getAttribute('aria-selected')).toBe('true')
  })

  test('a handler type with no translated name shows its own name (R3)', async () => {
    await setup('pt', (demo) => ({
      hooksAndPermissions: async () => {
        const v = await demo.hooksAndPermissions()
        return { ...v, hooks: [...v.hooks, { ...v.hooks[1]!, id: 'hook:user:a1b2c3d4:Notification:0.0:0f0f0f0f', event: 'Notification', run: { type: 'websocket' } }] }
      },
    }))
    const panel = await openTab(/^Hooks e permissões/)
    expect(within(panel).getByText('websocket')).toBeTruthy()
    expect(within(panel).queryByText(/hk\.run\./)).toBeNull()
  })

  test('with nothing to show the tab does not appear', async () => {
    const empty: HooksView = { hooks: [], permissions: [], modes: [], stashed: [], unreadable: [], projects: 0 }
    const { store } = await setup('pt', () => ({ hooksAndPermissions: async () => empty }))
    await screen.findByRole('tab', { name: /^Programas e pastas/ })
    await waitFor(() => expect(store.get().hooks).toEqual(empty))
    expect(screen.queryByRole('tab', { name: /^Hooks e permissões/ })).toBeNull()
  })
})

describe('switch off and on (R6, R7, R9)', () => {
  test('the confirmation shows what it runs and the file; confirmed, only the id goes and the tab reads again', async () => {
    const { sent } = await setup('pt')
    const panel = await openTab(/^Hooks e permissões/)
    const row = within(panel).getByText('node ~/.claude/hooks/guard-bash.js').closest('li')!
    fireEvent.click(within(row as HTMLElement).getByRole('button', { name: 'Desligar: PreToolUse (Bash)' }))
    const dialog = await screen.findByRole('dialog', { name: 'Desligar o hook "PreToolUse (Bash)"?' })
    expect(within(dialog).getByText(/próxima sessão do Claude Code/)).toBeTruthy()
    expect(within(dialog).getByText('node ~/.claude/hooks/guard-bash.js')).toBeTruthy()
    expect(within(dialog).getByText('~/.claude/settings.json')).toBeTruthy()
    // Cancel sends nothing.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(sent).toEqual([])
    fireEvent.click(within(row as HTMLElement).getByRole('button', { name: 'Desligar: PreToolUse (Bash)' }))
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Desligar o hook "PreToolUse (Bash)"?' })).getByRole('button', { name: 'Desligar' }))
    await waitFor(() => expect(sent).toEqual([{ call: 'settingOff', args: ['hook:user:a1b2c3d4:PreToolUse:0.0:11aa22bb'] }]))
    // The job ends and the tab reads again: the hook is under "Desligados por aqui".
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Desligados por aqui (2)' })).toBeTruthy(), { timeout: 4000 })
    expect(screen.getByRole('heading', { name: 'Hooks (6)' })).toBeTruthy()
  })

  test('switching a stashed rule back on asks first and sends only the id', async () => {
    const { sent } = await setup('pt')
    const panel = await openTab(/^Hooks e permissões/)
    fireEvent.click(within(panel).getByRole('button', { name: 'Ligar: permitir Bash(rm:*)' }))
    const dialog = await screen.findByRole('dialog', { name: 'Ligar de novo a regra "permitir Bash(rm:*)"?' })
    expect(within(dialog).getByText(/exatamente como estava/)).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ligar' }))
    await waitFor(() => expect(sent).toEqual([{ call: 'settingOn', args: ['permission:user:a1b2c3d4:allow:2:5e6f7a8b'] }]))
    await waitFor(() => expect(screen.queryByRole('heading', { name: /Desligados por aqui/ })).toBeNull(), { timeout: 4000 })
  })

  test('switching off a deny rule says what it was blocking; an allow rule does not (pt)', async () => {
    await setup('pt')
    const panel = await openTab(/^Hooks e permissões/)
    fireEvent.click(within(panel).getByRole('button', { name: 'Desligar: negar Read(./secrets/**)' }))
    const deny = await screen.findByRole('dialog', { name: 'Desligar a regra "negar Read(./secrets/**)"?' })
    expect(within(deny).getByText(/Esta regra impede o Claude Code de fazer isso\. Desligada, ele passa a poder fazer/)).toBeTruthy()
    expect(within(deny).getByText('~/dev/loja/.claude/settings.json')).toBeTruthy()
    fireEvent.click(within(deny).getByRole('button', { name: 'Cancelar' }))
    fireEvent.click(within(panel).getByRole('button', { name: 'Desligar: permitir Bash' }))
    const allow = await screen.findByRole('dialog', { name: 'Desligar a regra "permitir Bash"?' })
    expect(within(allow).queryByText(/Esta regra/)).toBeNull()
  })

  test('an entry that changed since the read adds no job: the window says so and reads again', async () => {
    let reads = 0
    await setup('pt', (demo) => ({ settingOff: async () => null, hooksAndPermissions: async () => (reads++, demo.hooksAndPermissions()) }))
    const panel = await openTab(/^Hooks e permissões/)
    const before = reads
    fireEvent.click(within(panel).getAllByRole('button', { name: /^Desligar: / })[0]!)
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Desligar' }))
    await screen.findByText('Isso mudou desde a última leitura. Li de novo: confira a aba.')
    await waitFor(() => expect(reads).toBeGreaterThan(before))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('texts (R12)', () => {
  test('in English', async () => {
    await setup('en')
    const panel = await openTab(/^Hooks and permissions/)
    expect(within(panel).getByText(/3 projects where Claude Code has run.*Other projects were not read\./)).toBeTruthy()
    expect(within(panel).getByText('allows everything')).toBeTruthy()
    expect(within(panel).getByText('skips permissions')).toBeTruthy()
    expect(within(panel).getByText(/One file could not be read\. Nothing in it was read, and it is never rewritten/)).toBeTruthy()
    expect(within(panel).getByRole('button', { name: 'Switch off: allow Bash' })).toBeTruthy()
    fireEvent.click(within(panel).getByRole('button', { name: 'Switch off: deny Read(./secrets/**)' }))
    const dialog = await screen.findByRole('dialog', { name: 'Switch off the rule "deny Read(./secrets/**)"?' })
    expect(within(dialog).getByText(/This rule stops Claude Code from doing this\./)).toBeTruthy()
  })

  test('every hk.* text exists in both languages, and none says seguro or safe', () => {
    const keys = (d: Record<string, unknown>) => Object.keys(d).filter((k) => k.startsWith('hk.') || k === 'tab.hooks').sort()
    expect(keys(en as Record<string, unknown>)).toEqual(keys(pt as Record<string, unknown>))
    for (const d of [pt, en] as Record<string, unknown>[])
      for (const k of keys(d)) {
        const v = d[k]
        const text = typeof v === 'function' ? String(v('a', 'b')) : String(v)
        expect(text, k).not.toMatch(/\bsegur[oa]s?\b|\bsafe\b/i)
      }
  })
})
