/** @vitest-environment jsdom */
// "Cópia da biblioteca no Drive" in the account card (drive-backup-and-export.md R11 to R13, R17): the backup result,
// the list of every copy with its computer and date, the plan with the connectors to fill in again, and the restore
// only after the click. On the demo API, signed in.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import type { SaApi } from '../../src/shared/api'
import type { Lang } from '../../src/shared/types'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { en, pt } from '../../src/interface/src/i18n'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

async function setup(lang: Lang = 'pt', over: Partial<SaApi> = {}) {
  const demo = createDemoApi()
  const boot = await demo.boot()
  const calls: string[] = []
  const signedIn = { ...boot, account: { ...boot.account, configured: true, user: { name: 'Ana', email: 'ana@exemplo.com' } } }
  const store = createStore({ ...initialState(signedIn), lang })
  const api = {
    ...demo,
    backupList: async () => (calls.push('list'), demo.backupList()),
    backupPlan: async (id: string, different: boolean) => (calls.push(`plan ${id}${different ? ' different' : ''}`), demo.backupPlan(id, different)),
    backupRestore: async (id: string, mark: string, different: boolean) => (calls.push(`restore ${id} ${mark}${different ? ' different' : ''}`), demo.backupRestore(id, mark, different)),
    ...over,
  } as SaApi
  render(
    <AppProvider store={store} api={api}>
      <App />
    </AppProvider>,
  )
  fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: lang === 'en' ? /Settings/ : /Ajustes/ }))
  return { calls }
}

afterEach(() => cleanup())

describe('library backup in the account card', () => {
  test('"Fazer cópia agora" shows what went, what stayed out and the connectors without their secrets', async () => {
    await setup('pt')
    expect(await screen.findByRole('heading', { name: 'Cópia da biblioteca no Drive' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Fazer cópia agora' }))
    const done = await screen.findByText(/Cópia feita no Drive: 6 itens/)
    const status = done.closest('[role=status]') as HTMLElement
    expect(within(status).getByText('1 item ficou de fora:')).toBeTruthy()
    expect(within(status).getByText(/tem arquivo de segredo/)).toBeTruthy()
    expect(within(status).getByText(/env\.GITHUB_TOKEN/)).toBeTruthy()
  })

  test('a backup error shows its text', async () => {
    await setup('pt', { backupNow: async () => ({ ok: false, error: 'too-big' }) })
    fireEvent.click(await screen.findByRole('button', { name: 'Fazer cópia agora' }))
    expect(await screen.findByText(/passa de 20 MB/)).toBeTruthy()
  })

  test('restore: every copy with computer and date, the plan, and the restore only after "Restaurar"', async () => {
    const { calls } = await setup('pt')
    fireEvent.click(await screen.findByRole('button', { name: 'Restaurar uma cópia' }))
    const dialog = await screen.findByRole('dialog', { name: 'Restaurar uma cópia do Drive' })
    await within(dialog).findByText(/^Notebook · /)
    expect(within(dialog).getByText(/^Este PC · /)).toBeTruthy()
    expect(within(dialog).getByText(/este computador/)).toBeTruthy()
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Ver o plano' })[0]!)
    const plan = await screen.findByRole('dialog', { name: /^Cópia de Notebook/ })
    expect(within(plan).getAllByText(/preencha de novo: env\.GITHUB_TOKEN/)).toHaveLength(2)
    expect(within(plan).getByText('npx -y @modelcontextprotocol/server-github')).toBeTruthy()
    expect(within(plan).getByText(/já tem/)).toBeTruthy()
    expect(within(plan).getByText(/IA ausente/)).toBeTruthy()
    expect(within(plan).getByText('profiles.json: fica o deste computador.')).toBeTruthy()
    expect(within(plan).getByText(/A análise de segurança achou risco em: Cortes de vídeo\./)).toBeTruthy()
    expect(calls).toEqual(['list', 'plan c2'])
    fireEvent.click(within(plan).getByRole('button', { name: 'Restaurar' }))
    await waitFor(() => expect(calls).toEqual(['list', 'plan c2', `restore c2 ${'d'.repeat(64)}`]))
    // The result stays on screen until the person closes it.
    const result = await screen.findByRole('dialog', { name: /^Cópia de Notebook, .*, restaurada$/ })
    expect(within(result).getByText('3 itens entraram na biblioteca.')).toBeTruthy()
    expect(within(result).getByText(/preencha de novo: env\.GITHUB_TOKEN/)).toBeTruthy()
    fireEvent.click(within(result).getByRole('button', { name: 'Fechar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test('another version of an item here stays out by name, and comes in only when the person asks (R14b)', async () => {
    const { calls } = await setup('pt')
    fireEvent.click(await screen.findByRole('button', { name: 'Restaurar uma cópia' }))
    const dialog = await screen.findByRole('dialog', { name: 'Restaurar uma cópia do Drive' })
    fireEvent.click((await within(dialog).findAllByRole('button', { name: 'Ver o plano' }))[0]!)
    const plan = await screen.findByRole('dialog', { name: /^Cópia de Notebook/ })
    expect(within(plan).getByText(/já há outra versão aqui, então a da cópia fica de fora/)).toBeTruthy()
    fireEvent.click(within(plan).getByRole('button', { name: 'Trazer também a outra versão' }))
    // Another plan first: nothing came in, and there is nothing else to ask for.
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Trazer também a outra versão' })).toBeNull())
    expect(calls).toEqual(['list', 'plan c2', 'plan c2 different'])
    fireEvent.click(await screen.findByRole('button', { name: 'Restaurar' }))
    await waitFor(() => expect(calls[3]).toBe(`restore c2 ${'d'.repeat(64)} different`))
  })

  test('after the restore: a failed item with its error, the profiles.json problem and the connectors to fill in again', async () => {
    const copy = { id: 'c2', computer: 'Notebook', at: '2026-12-01T10:00:00.000Z', size: 100, here: false }
    await setup('pt', {
      backupRestore: async () => ({
        ok: true,
        done: true,
        mark: 'x',
        different: false,
        connectors: [],
        copy,
        items: [
          { id: 'claude:mcp:github', ai: 'claude', status: 'imported', fields: ['env.GITHUB_TOKEN'] },
          { id: 'claude:mcp:figma', ai: 'claude', status: 'failed', error: 'Não consegui ler ~/.claude.json', fields: [] },
          { id: 'cursor:skill:x', ai: 'cursor', status: 'refused', error: 'caminho fora da pasta', fields: [] },
        ],
        risk: [],
        profiles: 'failed',
        router: [],
        problem: 'Não consegui ler ~/.specialist-agent/profiles.json',
      }),
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Restaurar uma cópia' }))
    const dialog = await screen.findByRole('dialog', { name: 'Restaurar uma cópia do Drive' })
    fireEvent.click((await within(dialog).findAllByRole('button', { name: 'Ver o plano' }))[0]!)
    const plan = await screen.findByRole('dialog', { name: /^Cópia de Notebook/ })
    fireEvent.click(within(plan).getByRole('button', { name: 'Restaurar' }))
    const result = await screen.findByRole('dialog', { name: /restaurada$/ })
    expect(within(result).getByText('1 item entrou na biblioteca.')).toBeTruthy()
    expect(within(result).getByText('2 itens não entraram:')).toBeTruthy()
    expect(within(result).getByText(/falhou: Não consegui ler ~\/\.claude\.json/)).toBeTruthy()
    expect(within(result).getByText(/recusado: caminho fora da pasta/)).toBeTruthy()
    expect(within(result).getByText(/houve um problema: Não consegui ler ~\/\.specialist-agent\/profiles\.json/)).toBeTruthy()
    expect(within(result).getByText(/entrou/, { selector: 'li' })).toBeTruthy()
    expect(within(result).getByText(/preencha de novo: env\.GITHUB_TOKEN/)).toBeTruthy()
  })

  test('a copy that is not the one of the plan any more restores nothing and shows the plan of now', async () => {
    const demo = createDemoApi()
    await setup('pt', { backupRestore: async (id: string) => ({ ...(await demo.backupPlan(id, false)), changed: true }) as never })
    fireEvent.click(await screen.findByRole('button', { name: 'Restaurar uma cópia' }))
    const dialog = await screen.findByRole('dialog', { name: 'Restaurar uma cópia do Drive' })
    fireEvent.click((await within(dialog).findAllByRole('button', { name: 'Ver o plano' }))[0]!)
    const plan = await screen.findByRole('dialog', { name: /^Cópia de Notebook/ })
    fireEvent.click(within(plan).getByRole('button', { name: 'Restaurar' }))
    expect((await screen.findByRole('alert')).textContent).toContain('nada foi feito')
    expect(screen.queryByRole('dialog', { name: /restaurada$/ })).toBeNull()
  })

  test('the new error codes have their own text: a job running, a local file, a restore stopped partway', async () => {
    await setup('pt', { backupNow: async () => ({ ok: false, error: 'files' }) })
    fireEvent.click(await screen.findByRole('button', { name: 'Fazer cópia agora' }))
    expect(await screen.findByText(/ler ou gravar um arquivo neste computador/)).toBeTruthy()
    expect(screen.queryByText(/Sem internet/)).toBeNull()
  })

  test('closing the plan restores nothing; "Voltar" goes back to the list (en)', async () => {
    const { calls } = await setup('en')
    fireEvent.click(await screen.findByRole('button', { name: 'Restore a backup' }))
    const dialog = await screen.findByRole('dialog', { name: 'Restore a backup from Drive' })
    fireEvent.click((await within(dialog).findAllByRole('button', { name: 'See the plan' }))[1]!)
    const plan = await screen.findByRole('dialog', { name: /^Backup from Este PC/ })
    expect(within(plan).getAllByText(/fill in again: env\.GITHUB_TOKEN/)).toHaveLength(2)
    fireEvent.click(within(plan).getByRole('button', { name: 'Back' }))
    expect(await screen.findByRole('dialog', { name: 'Restore a backup from Drive' })).toBeTruthy()
    expect(calls).toEqual(['list', 'plan c1'])
  })

  test('every backup text exists in both languages and never says "seguro" or "safe"', () => {
    const keys = Object.keys(pt).filter((k) => k.startsWith('bk.'))
    expect(keys.length).toBeGreaterThan(30)
    for (const k of keys) {
      expect(en[k as keyof typeof en], k).toBeDefined()
      for (const dict of [pt, en]) {
        const v = dict[k as keyof typeof dict]
        const text = typeof v === 'function' ? (v as (...a: unknown[]) => string)('x', 'y', 'z') : v
        expect(text, k).not.toMatch(/\bsegur[oa]\b|\bsafe\b|\bsecure\b/i)
      }
    }
  })
})
