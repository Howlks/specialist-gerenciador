/** @vitest-environment jsdom */
// The Google sign-in in reach (google-account.md R19, R20): the line on Installed while the account is configured and
// nobody is signed in, its close button, and the ended-session text on the account card. On the demo API.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { SaApi } from '../../src/shared/api'
import type { AccountState, Lang } from '../../src/shared/types'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

const HINT = { pt: /Veja no site este computador e o que está instalado nele: entre com o Google\./, en: /See this computer and what it has on the site: sign in with Google\./ }
const ENDED = {
  pt: 'O Google encerrou o acesso deste computador. Entre de novo para ele voltar a aparecer no site.',
  en: "Google ended this computer's access. Sign in again to see it on the site again.",
}

async function setup({ lang = 'pt' as Lang, account = {} as Partial<AccountState>, closed = false } = {}) {
  const demo = createDemoApi()
  const boot = await demo.boot()
  const accountLogin = vi.fn(() => demo.accountLogin())
  const settings = vi.fn((patch: Parameters<SaApi['settings']>[0]) => demo.settings(patch))
  const store = createStore({ ...initialState({ ...boot, settings: { ...boot.settings, accountHintClosed: closed }, account: { ...boot.account, ...account } }), lang })
  const api = { ...demo, accountLogin, settings } as SaApi
  render(
    <AppProvider store={store} api={api}>
      <App />
    </AppProvider>,
  )
  return { accountLogin, settings, store }
}

const hintBanner = (lang: Lang = 'pt'): HTMLElement | null => screen.queryByText(HINT[lang])?.closest('div') ?? null

afterEach(() => cleanup())

describe('Google sign-in in reach on Installed (R20)', () => {
  test.each(['pt', 'en'] as const)('configured and signed out: the line shows and its button signs in (%s)', async (lang) => {
    const { accountLogin, store } = await setup({ lang, account: { configured: true, user: null } })
    const banner = hintBanner(lang)!
    expect(banner).toBeTruthy()
    fireEvent.click(within(banner).getByRole('button', { name: lang === 'pt' ? 'Entrar com Google' : 'Sign in with Google' }))
    expect(accountLogin).toHaveBeenCalledTimes(1)
    // The demo sign-in ends: the line goes away.
    await waitFor(() => expect(store.get().account.user).not.toBeNull(), { timeout: 3000 })
    expect(hintBanner(lang)).toBeNull()
  })

  test('the close button saves accountHintClosed and the line is gone', async () => {
    const { settings } = await setup({ account: { configured: true, user: null } })
    fireEvent.click(within(hintBanner()!).getByRole('button', { name: 'Fechar este aviso' }))
    await waitFor(() => expect(settings).toHaveBeenCalledWith({ accountHintClosed: true }))
    await waitFor(() => expect(hintBanner()).toBeNull())
  })

  test('closed before, signed in, or without credentials: no line', async () => {
    await setup({ account: { configured: true, user: null }, closed: true })
    expect(hintBanner()).toBeNull()
    cleanup()
    await setup({ account: { configured: true, user: { name: 'Ana', email: 'ana@exemplo.com' } } })
    expect(hintBanner()).toBeNull()
    cleanup()
    await setup({ account: { configured: false, user: null } })
    expect(hintBanner()).toBeNull()
  })
})

describe('session ended by Google on the account card (R19)', () => {
  const settingsNav = (lang: Lang) => fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: lang === 'pt' ? /Ajustes/ : /Settings/ }))

  test.each(['pt', 'en'] as const)('the text shows above "Entrar com Google", in place of the signed-out banner (%s)', async (lang) => {
    await setup({ lang, account: { configured: true, user: null, ended: true, error: 'signed-out' } })
    settingsNav(lang)
    const text = await screen.findByText(ENDED[lang])
    const signIn = screen.getAllByRole('button', { name: lang === 'pt' ? 'Entrar com Google' : 'Sign in with Google' }).find((b) => !hintBanner(lang)?.contains(b))!
    expect(text.compareDocumentPosition(signIn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByText(lang === 'pt' ? /Sua sessão com o Google acabou/ : /Your Google session ended/)).toBeNull()
  })

  test('signed out by "Sair" (ended false): no text', async () => {
    await setup({ account: { configured: true, user: null, ended: false } })
    settingsNav('pt')
    await screen.findByRole('heading', { level: 1, name: 'Ajustes' })
    expect(screen.queryByText(ENDED.pt)).toBeNull()
  })
})
