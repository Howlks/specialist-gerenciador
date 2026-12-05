/** @vitest-environment jsdom */
// "Agentes mais chamados": where each agent comes from and what the row offers (usage.md R19 to R22).
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import type { SaApi } from '../../src/shared/api'
import type { AgentSource, Entry, Lang, OpenTarget, UsageTotals } from '../../src/shared/types'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { screens as enScreens } from '../../src/interface/src/i18n/en/screens'
import { screens as ptScreens } from '../../src/interface/src/i18n/pt/screens'
import { createActions } from '../../src/interface/src/state/actions'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

const PLUGIN = 'plugin:superpowers@claude-plugins-official'
const superpowers: Entry = {
  key: PLUGIN,
  source: 'plugin',
  id: 'superpowers@claude-plugins-official',
  name: 'superpowers',
  itemId: 'superpowers',
  kind: 'plugin',
  enabled: true,
  can: { toggle: true, update: true, remove: true, open: true },
  inventory: { skills: [], commands: [], agents: ['code-reviewer'], mcp: [] },
}

const count = { 'agent:superpowers:code-reviewer': 9, 'agent:db-migrator': 7, 'agent:release-notes': 5, 'agent:Explore': 4, 'agent:old-helper': 2 }
const totals: UsageTotals = { days: 30, from: '', count, last: Object.fromEntries(Object.keys(count).map((k) => [k, '2026-11-20'])), perDay: {}, updatedAt: '2026-12-01T10:00:00Z', files: 3 }

const USER_FILE = '/home/voce/.claude/agents/db-migrator.md'
const sourcesOf = (): Record<string, AgentSource> => ({
  'superpowers:code-reviewer': { name: 'superpowers:code-reviewer', kind: 'plugin', key: PLUGIN },
  'db-migrator': { name: 'db-migrator', kind: 'user', path: USER_FILE },
  'release-notes': { name: 'release-notes', kind: 'project', path: '/home/voce/projetos/loja/.claude/agents/release-notes.md', project: '/home/voce/projetos/loja' },
  Explore: { name: 'Explore', kind: 'builtin' },
  'old-helper': { name: 'old-helper', kind: 'missing' },
})

/** The Usage screen with these agents, an agent that answers from `sources`, and what the window asked. */
async function setup(lang: Lang = 'pt', over: Partial<SaApi> = {}) {
  const demo = createDemoApi()
  const initial = initialState(await demo.boot())
  const store = createStore({ ...initial, lang, usage: { 30: totals }, usageDays: 30, scan: { ...initial.scan, entries: [superpowers], statuses: {} } })
  const sources = sourcesOf()
  const asked: string[][] = []
  const removed: unknown[][] = []
  const opened: OpenTarget[] = []
  const api = {
    ...demo,
    agentSources: async (names: string[]) => (asked.push(names), names.map((n) => sources[n] || { name: n, kind: 'missing' as const })),
    removeAgent: async (...args: unknown[]) => {
      removed.push(args)
      sources[String(args[0])] = { name: String(args[0]), kind: 'missing' }
      return { ok: true, kept: null }
    },
    open: async (t: OpenTarget) => (opened.push(t), true),
    ...over,
  } as SaApi
  render(
    <AppProvider store={store} api={api}>
      <App />
    </AppProvider>,
  )
  fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: lang === 'pt' ? /^Uso/ : /^Usage/ }))
  return { store, asked, removed, opened, a: createActions(store, api) }
}

/** The row of an agent, by the name it shows. */
const rowOf = (label: string) => screen.getByText((_, el) => el?.tagName === 'B' && (el.textContent || '').startsWith(label)).closest('div')!.parentElement as HTMLElement

afterEach(() => cleanup())

describe('Most called agents', () => {
  test('each source: plugin with its drawer and GitHub, user and project files, Claude Code and not installed (pt)', async () => {
    const { store, asked, opened } = await setup('pt')
    await screen.findByText('do plugin Superpowers')
    // The window asks by name only (never a path) and the agent answers.
    expect(asked[0]).toEqual(['superpowers:code-reviewer', 'db-migrator', 'release-notes', 'Explore', 'old-helper'])

    // Plugin: the name without the prefix, the drawer and the repository the catalog knows.
    const plugin = rowOf('code-reviewer')
    expect(within(plugin).getByRole('link', { name: /GitHub/ }).getAttribute('href')).toBe('https://github.com/obra/superpowers')
    fireEvent.click(within(plugin).getByRole('button', { name: 'Ver plugin' }))
    expect(store.get().drawer).toEqual({ key: PLUGIN })
    fireEvent.keyDown(document, { key: 'Escape' })

    // The user's file: shown in the folder through the agent.
    const user = rowOf('db-migrator')
    expect(within(user).getByText('arquivo seu')).toBeTruthy()
    fireEvent.click(within(user).getByRole('button', { name: 'Mostrar arquivo: db-migrator' }))
    await waitFor(() => expect(opened).toEqual([{ reveal: USER_FILE }]))

    const project = rowOf('release-notes')
    expect(within(project).getByText('do projeto loja')).toBeTruthy()
    expect(within(project).getByRole('button', { name: 'Remover: release-notes' })).toBeTruthy()

    // Claude Code's own and the one no longer installed: no action.
    const builtin = rowOf('Explore')
    expect(within(builtin).getByText('do Claude Code')).toBeTruthy()
    const missing = rowOf('old-helper')
    expect(within(missing).getByText('não está mais instalado')).toBeTruthy()
    for (const r of [builtin, missing]) {
      expect(within(r).queryAllByRole('button')).toHaveLength(0)
      expect(within(r).queryAllByRole('link')).toHaveLength(0)
    }
  })

  test('Remover asks first, with the path; cancel does nothing; confirmed, the agent gets only the name', async () => {
    const { removed } = await setup('pt')
    await screen.findByText('arquivo seu')
    fireEvent.click(within(rowOf('db-migrator')).getByRole('button', { name: 'Remover: db-migrator' }))
    const dialog = await screen.findByRole('dialog', { name: 'Remover o agente db-migrator?' })
    expect(within(dialog).getByText(USER_FILE)).toBeTruthy()
    expect(removed).toEqual([])
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(removed).toEqual([])

    fireEvent.click(within(rowOf('db-migrator')).getByRole('button', { name: 'Remover: db-migrator' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Remover' }))
    await screen.findByText('Agente na lixeira.')
    expect(removed).toEqual([['db-migrator']])
    expect(screen.queryByRole('dialog')).toBeNull()
    // Asked again after the removal: the row says it is no longer installed and offers nothing.
    await waitFor(() => expect(within(rowOf('db-migrator')).getByText('não está mais instalado')).toBeTruthy())
    expect(within(rowOf('db-migrator')).queryAllByRole('button')).toHaveLength(0)
  })

  test('the file kept in the app folder and a refusal are said in a warning', async () => {
    const { a } = await setup('pt', { removeAgent: async () => ({ ok: true, kept: '/home/voce/.specialist-agent/lixeira/x-db-migrator.md' }) })
    await a.removeAgent('db-migrator')
    expect(await screen.findByText('A lixeira do sistema não recebeu. O arquivo ficou guardado em /home/voce/.specialist-agent/lixeira/x-db-migrator.md.')).toBeTruthy()
    cleanup()
    const other = await setup('pt', { removeAgent: async () => ({ ok: false, kept: null }) })
    await other.a.removeAgent('db-migrator')
    expect(await screen.findByText('Não consegui mover o arquivo para a lixeira.')).toBeTruthy()
  })

  test('until the agent answers, the row says only "agente"', async () => {
    await setup('pt', { agentSources: () => new Promise<AgentSource[]>(() => undefined) })
    await screen.findByText('Agentes mais chamados')
    expect(within(rowOf('db-migrator')).getByText('agente')).toBeTruthy()
    expect(within(rowOf('db-migrator')).queryAllByRole('button')).toHaveLength(0)
  })

  test('the same rows in English', async () => {
    await setup('en')
    await screen.findByText('from plugin Superpowers')
    expect(within(rowOf('code-reviewer')).getByRole('button', { name: 'See plugin' })).toBeTruthy()
    expect(within(rowOf('db-migrator')).getByText('your file')).toBeTruthy()
    expect(within(rowOf('db-migrator')).getByRole('button', { name: 'Show file: db-migrator' })).toBeTruthy()
    expect(within(rowOf('release-notes')).getByText('from project loja')).toBeTruthy()
    expect(within(rowOf('Explore')).getByText('built into Claude Code')).toBeTruthy()
    expect(within(rowOf('old-helper')).getByText('no longer installed')).toBeTruthy()
    fireEvent.click(within(rowOf('db-migrator')).getByRole('button', { name: 'Remove: db-migrator' }))
    expect(await screen.findByRole('dialog', { name: 'Remove the agent db-migrator?' })).toBeTruthy()
  })

  test('every text of the agent rows exists in Portuguese and in English', () => {
    const keys = (d: Record<string, unknown>) => Object.keys(d).filter((k) => k.startsWith('ua.')).sort()
    expect(keys(ptScreens).length).toBeGreaterThan(10)
    expect(keys(enScreens)).toEqual(keys(ptScreens))
  })
})

describe('the same agent name in two projects (usage.md R19, R21)', () => {
  test('one line per project, each with its own file; removing the second sends the name and its line id, never the path or a position', async () => {
    const SITE_FILE = '/home/voce/projetos/site/.claude/agents/rn.md'
    const LOJA_FILE = '/home/voce/projetos/loja/.claude/agents/release-notes.md'
    const { removed, opened } = await setup('pt', {
      agentSources: async (names: string[]): Promise<AgentSource[]> =>
        names.map((n) =>
          n === 'release-notes'
            ? { name: n, kind: 'project', path: LOJA_FILE, project: '/home/voce/projetos/loja', id: 'id-loja', also: [{ path: SITE_FILE, project: '/home/voce/projetos/site', id: 'id-site' }] }
            : { name: n, kind: 'missing' },
        ),
    })
    await screen.findByText('do projeto loja')
    expect(screen.getByText('do projeto site')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar arquivo: release-notes · site' }))
    expect(opened).toEqual([{ reveal: SITE_FILE }])
    fireEvent.click(screen.getByRole('button', { name: 'Remover: release-notes · site' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(SITE_FILE)).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: /Remover/ }))
    await waitFor(() => expect(removed).toEqual([['release-notes', 'id-site']]))
    expect(JSON.stringify(removed)).not.toContain(SITE_FILE)
    // The source line sends its own id.
    fireEvent.click(screen.getByRole('button', { name: 'Remover: release-notes' }))
    const first = await screen.findByRole('dialog')
    expect(within(first).getByText(LOJA_FILE)).toBeTruthy()
    fireEvent.click(within(first).getByRole('button', { name: /Remover/ }))
    await waitFor(() => expect(removed).toEqual([['release-notes', 'id-site'], ['release-notes', 'id-loja']]))
  })
})