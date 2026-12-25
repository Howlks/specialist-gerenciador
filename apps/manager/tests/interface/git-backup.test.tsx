/** @vitest-environment jsdom */
// The Git backup in Settings on the demo (manager/git-backup-screen.md): the address, the plan before anything, what the
// confirmation sends, the plan that changed, and each error in words.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import type { SaApi } from '../../src/shared/api'
import type { GitBackupErrorCode, GitPullView, GitPushView, Lang } from '../../src/shared/types'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { en, pt } from '../../src/interface/src/i18n'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

const URL = 'git@github.com:ana/copia.git'

async function setup(lang: Lang = 'pt', over: Partial<SaApi> = {}) {
  const demo = createDemoApi()
  const store = createStore({ ...initialState(await demo.boot()), lang, view: 'settings' })
  const sent: unknown[][] = []
  const base = { ...demo, ...over }
  const api = {
    ...base,
    gitPush: async (...args: Parameters<SaApi['gitPush']>) => (sent.push(['push', ...args]), base.gitPush(...args)),
    gitPull: async (...args: Parameters<SaApi['gitPull']>) => (sent.push(['pull', ...args]), base.gitPull(...args)),
  } as SaApi
  render(
    <AppProvider store={store} api={api}>
      <App initialRequest={null} />
    </AppProvider>,
  )
  return { store, sent }
}

const enabled = async (name: string) => {
  const b = (await screen.findByRole('button', { name })) as HTMLButtonElement
  await waitFor(() => expect(b.disabled).toBe(false))
  return b
}

const PUSH: GitPushView = { remote: URL, branch: 'main', privacy: 'unknown', added: [], removed: [{ id: 'claude:skill:old', ai: 'claude' }], changed: [{ id: 'claude:skill:notes', ai: 'claude' }], leftOut: [{ id: 'claude:skill:own', ai: 'claude', reason: 'private' }], kept: [{ id: 'claude:skill:x', ai: 'claude', reason: 'leftOut', why: 'secretText' }], profilesPrivate: 1, stripped: [], files: [], sent: { at: '2026-12-25T00:00:00.000Z', mark: 'a'.repeat(64) } }
const PULL: GitPullView = { remote: URL, branch: 'main', items: [{ id: 'claude:skill:notes', ai: 'claude', status: 'imported' }], profiles: 'none', refused: [{ id: 'claude:skill:a', ai: 'claude', by: 'policy', why: { pt: 'o item é proibido', en: 'the item is forbidden' } }, { id: 'claude:skill:b', ai: 'claude', by: 'curation', why: { pt: 'motivo', en: 'reason' } }], risk: ['no-such-item'], connectors: [{ id: 'claude:mcp:db', ai: 'claude', runs: 'npx db <b>x</b>', fill: ['env.KEY'] }], different: false, changes: true, mark: 'b'.repeat(64) }

afterEach(cleanup)

describe('the Git backup in Settings', () => {
  test('without a repository the buttons wait for an address; the send goes only after the plan and the click (R3 to R5)', async () => {
    const { sent } = await setup()
    const push = (await screen.findByRole('button', { name: 'Enviar cópia' })) as HTMLButtonElement
    const field = await screen.findByRole('textbox', { name: 'Endereço do repositório' })
    expect(push.disabled).toBe(true)
    fireEvent.change(field, { target: { value: ` ${URL} ` } })
    fireEvent.click(await enabled('Enviar cópia'))
    const box = await screen.findByRole('dialog', { name: 'Enviar cópia para o repositório?' })
    expect(await within(box).findByText('Entra no repositório (3)')).toBeTruthy()
    expect(within(box).getByText('tem arquivo de segredo (.env, chave, certificado)')).toBeTruthy()
    expect(sent).toEqual([['push', URL, null]])
    fireEvent.click(await enabled('Enviar agora'))
    expect(await screen.findByRole('dialog', { name: 'Cópia enviada' })).toBeTruthy()
    expect(sent[1]).toEqual(['push', URL, { at: expect.any(String), mark: 'd'.repeat(64) }])
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))
    // The repository is kept: no more field, and the next send names none.
    await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Endereço do repositório' })).toBeNull())
    expect(screen.getByText(/^Último envio: /)).toBeTruthy()
    fireEvent.click(await enabled('Enviar cópia'))
    expect(await screen.findByRole('dialog', { name: 'A cópia já está em dia' })).toBeTruthy()
    expect(sent[2]).toEqual(['push', null, null])
  })

  test('everything the plan of a send says, and the plan that changed meanwhile, with nothing sent (R5)', async () => {
    await setup('en', { gitBackup: async () => ({ ok: true, remote: URL, commits: [] }), gitPush: async (_url, shown) => ({ ok: true, state: 'plan', plan: PUSH, ...(shown ? { changed: true } : {}) }) })
    fireEvent.click(await enabled('Send backup'))
    const box = await screen.findByRole('dialog', { name: 'Send the backup to the repository?' })
    for (const text of ["Couldn't check whether the repository is private. Check it before sending.", 'Changes in the repository (1)', 'Goes out of the repository (1); its history keeps it', 'it is from a private catalog', 'the copy here does not go: it has a secret in its text', 'profiles.json goes without 1 reference to private items.']) expect(await within(box).findByText(text), text).toBeTruthy()
    fireEvent.click(await enabled('Send now'))
    expect(await within(box).findByRole('alert')).toBeTruthy()
    expect(within(box).getByRole('alert').textContent).toContain('Something changed since the plan you saw, so nothing was done.')
    expect(within(box).getByRole('button', { name: 'Send now' })).toBeTruthy()
  })

  test('the plan of a pull: risk, what stays out and why, and what each connector runs, as plain text (R7)', async () => {
    const { sent } = await setup('pt', { gitBackup: async () => ({ ok: true, remote: URL, commits: [] }), gitPull: async (_url, mark) => (mark ? { ok: true, state: 'done', plan: PULL, problem: 'x.json' } : { ok: true, state: 'plan', plan: PULL }) })
    fireEvent.click(await enabled('Trazer cópia'))
    const box = await screen.findByRole('dialog', { name: 'Trazer a cópia do repositório?' })
    for (const text of ['A análise de segurança achou risco em: no-such-item. Leia os alertas do item antes de instalar.', 'política da equipe, o item é proibido', 'bloqueado pela curadoria: motivo', 'npx db <b>x</b>', 'preencha de novo: env.KEY']) expect(await within(box).findByText(text), text).toBeTruthy()
    fireEvent.click(await enabled('Trazer agora'))
    expect(await screen.findByRole('dialog', { name: 'Cópia trazida' })).toBeTruthy()
    expect(sent).toEqual([['pull', null, null, false], ['pull', null, PULL.mark, false]])
    expect(screen.getByText('1 item entrou na biblioteca.')).toBeTruthy()
  })

  test('another version of an item here stays out by name, and comes in only when the person asks (R7)', async () => {
    const version = (different: boolean): GitPullView => ({ ...PULL, risk: [], different, items: [{ id: 'claude:skill:notes', ai: 'claude', status: different ? 'imported' : 'different' }], changes: different, mark: (different ? 'c' : 'b').repeat(64) })
    const { sent } = await setup('en', { gitBackup: async () => ({ ok: true, remote: URL, commits: [] }), gitPull: async (_url, mark, different) => ({ ok: true, state: mark ? 'done' : different ? 'plan' : 'nothing', plan: version(different) }) })
    fireEvent.click(await enabled('Bring backup'))
    expect(await screen.findByText('another version is already here, so the one in the copy stays out')).toBeTruthy()
    fireEvent.click(await enabled('Bring the other version too'))
    fireEvent.click(await enabled('Bring now'))
    await waitFor(() => expect(sent).toEqual([['pull', null, null, false], ['pull', null, null, true], ['pull', null, 'c'.repeat(64), true]]))
    expect(screen.queryByRole('button', { name: 'Bring the other version too' })).toBeNull()
  })

  test('an error shows in words with git’s message below, and closing leaves nothing on screen (R8)', async () => {
    await setup('en', { gitBackup: async () => ({ ok: true, remote: URL, commits: [] }), gitPush: async () => ({ ok: false, error: 'git', detail: 'fatal: no route' }) })
    fireEvent.click(await enabled('Send backup'))
    const box = await screen.findByRole('dialog', { name: "Couldn't do the backup" })
    expect(within(box).getByRole('alert').textContent).toBe('git refused:fatal: no route')
    expect(within(box).queryByRole('button', { name: 'Send now' })).toBeNull()
    fireEvent.click(within(box).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test('every error code has a text in both languages (R8)', () => {
    const codes: Record<GitBackupErrorCode, true> = { noGit: true, noIdentity: true, noUrl: true, url: true, otherUrl: true, config: true, public: true, notOurs: true, behind: true, empty: true, library: true, invalid: true, 'too-big': true, 'too-many': true, files: true, partial: true, private: true, git: true, busy: true, jobs: true, policy: true }
    for (const c of Object.keys(codes)) for (const dict of [pt, en]) expect(dict, c).toHaveProperty([`gb.err.${c}`])
  })
})
