// Google account with a fake Google and Drive: sign in, merge the setup, delete and sign out.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SCOPES } from '@specialist-agent/sync/google'
import { buildPublicConfig } from '@/lib/config'
import { readState, changeState } from '@/lib/state'
import { AccountButton } from '@/features/account/AccountButton'
import { AccountPage } from '@/features/account/AccountPage'
import { AccountProvider, POLL_MS } from '@/features/account/AccountProvider'
import { ItemMarks } from '@/features/installed/ItemMarks'
import { useToast } from '@/components/Toast'
import { PT, Providers } from './support'

const config = buildPublicConfig({ account: { googleClientIdWeb: 'teste.apps.googleusercontent.com' } })
const remote = {
  version: 1,
  updatedAt: '2026-11-01T10:00:00.000Z',
  choices: { ollama: { on: true, at: '2026-11-01T10:00:00.000Z' } },
  devices: {
    pc123456: { id: 'pc123456', name: 'PC de casa', os: 'win', seenAt: '2026-11-01T10:00:00.000Z', app: '3.0.0', installed: { 'plugin:superpowers': { key: 'plugin:superpowers', name: 'superpowers', kind: 'plugin', itemId: 'superpowers', enabled: true } } },
  },
  web: {},
}

function fakeDrive(initial: object = remote) {
  const requests: { url: string; method: string; body?: string }[] = []
  let file: string | null = JSON.stringify(initial)
  // Drive's modifiedTime: goes up on every write.
  let mod = 1
  const f = vi.fn(async (entry: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(entry)
    const method = init.method || 'GET'
    requests.push({ url, method, body: typeof init.body === 'string' ? init.body : undefined })
    if (url.includes('/userinfo')) return Response.json({ sub: '42', email: 'ana@exemplo.com', name: 'Ana' })
    if (url.includes('/revoke')) return new Response('')
    if (url.includes('/upload/drive/v3/files')) {
      file = String(init.body).includes('--sa') ? String(init.body).split('\r\n\r\n')[2].split('\r\n--')[0] : String(init.body)
      mod++
      return Response.json({ id: 'f1', modifiedTime: `m${mod}` })
    }
    if (url.includes('alt=media')) return new Response(file || '', { status: file ? 200 : 404 })
    if (method === 'DELETE') {
      file = null
      return new Response(null, { status: 204 })
    }
    if (url.includes('/drive/v3/files')) return Response.json({ files: file ? [{ id: 'f1', modifiedTime: `m${mod}` }] : [] })
    return new Response('?', { status: 500 })
  })
  /** Another device writes the file. */
  const write = (next: object) => {
    file = JSON.stringify(next)
    mod++
  }
  return { f, requests, file: () => file, write }
}

// Counted when fetch is called, before any answer.
const lists = () => drive.f.mock.calls.filter(([u, i]) => !i?.method && String(u).includes('/drive/v3/files?')).length
const downloads = () => drive.requests.filter((p) => p.url.includes('alt=media')).length
const toasts = () => screen.getAllByRole('status').map((e) => e.textContent)
/** The header's sign-in button (the account page has its own while signed out). */
const signInButton = () => screen.getAllByRole('button', { name: 'Entrar com Google' })[0]!
const revoked = () => drive.requests.some((p) => p.url.includes('/revoke'))
const setHidden = (hidden: boolean) => {
  if (hidden) Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
  else delete (document as unknown as { visibilityState?: unknown }).visibilityState
}

/** Puts another text in the toast, to see whether a later error shows its own. */
function OtherToast() {
  const notify = useToast()
  return <button onClick={() => notify('outro aviso', 60_000)}>outro aviso</button>
}

/** Holds Drive's next answer until `release()`. */
function holdNext() {
  const real = drive.f.getMockImplementation()!
  let release!: () => void
  const gate = new Promise<void>((r) => (release = r))
  drive.f.mockImplementationOnce(async (...a) => {
    await gate
    return real(...a)
  })
  return () => release()
}

/** Signs in with the setup equal to Drive's, so no other sync is pending after the first one. */
async function signedIn() {
  act(() => changeState((e) => ({ ...e, setup: ['ollama'] })))
  render(<Providers config={config}><AccountButton /><AccountPage /><OtherToast /></Providers>)
  fireEvent.click(signInButton())
  await waitFor(() => expect(JSON.parse(drive.file()!).choices.ollama.at).not.toBe(remote.choices.ollama.at))
  await waitFor(() => expect(screen.getByRole('link', { name: /Minha conta: ana@exemplo.com/ })).toBeTruthy())
}

let drive: ReturnType<typeof fakeDrive>
beforeEach(() => {
  drive = fakeDrive()
  vi.stubGlobal('fetch', drive.f)
  ;(window as unknown as { google: unknown }).google = {
    accounts: { oauth2: { initTokenClient: (cfg: { callback: (r: object) => void }) => ({ requestAccessToken: () => cfg.callback({ access_token: 'tok', expires_in: 3600, scope: SCOPES.join(' ') }) }) } },
  }
})
afterEach(() => {
  vi.useRealTimers()
  setHidden(false)
  vi.unstubAllGlobals()
  delete (window as unknown as { google?: unknown }).google
})

describe('Google account', () => {
  it('hidden without the client ID', () => {
    const { container } = render(<Providers><AccountProvider><AccountButton /></AccountProvider></Providers>)
    expect(container.textContent).toBe('')
  })

  it('contacts Google only after the click, or for someone who already signed in on this browser (R19)', async () => {
    const google = (window as unknown as { google?: unknown }).google
    delete (window as unknown as { google?: unknown }).google
    const scripts = () => [...document.querySelectorAll<HTMLScriptElement>('script[src*="accounts.google.com"]')]
    const page = <Providers config={config}><AccountButton /><AccountPage /></Providers>
    const first = render(page)
    await act(async () => undefined)
    expect(scripts()).toEqual([])
    fireEvent.click(signInButton())
    expect(scripts()).toHaveLength(1)
    // The library answers, and the same click signs in.
    ;(window as unknown as { google?: unknown }).google = google
    await waitFor(() => expect(screen.getByRole('link', { name: /Minha conta: ana@exemplo.com/ })).toBeTruthy())
    first.unmount()
    for (const s of scripts()) s.remove()
    delete (window as unknown as { google?: unknown }).google
    render(page)
    await act(async () => undefined)
    expect(scripts()).toHaveLength(1)
    for (const s of scripts()) s.remove()
    ;(window as unknown as { google?: unknown }).google = google
  })

  it('signs in, merges the setup with Drive, shows the PC and signs out', async () => {
    act(() => changeState((e) => ({ ...e, setup: ['superpowers'] })))
    render(
      <Providers config={config}>
        <AccountButton />
        <AccountPage />
        <ItemMarks id="superpowers" />
      </Providers>,
    )
    fireEvent.click(signInButton())
    await waitFor(() => expect(readState().setup).toEqual(['ollama', 'superpowers']))
    const saved = JSON.parse(drive.file()!)
    expect(saved.choices.superpowers.on).toBe(true)
    expect(saved.choices.ollama.on).toBe(true)
    expect(screen.getByText('Instalado no PC de casa')).toBeTruthy()
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Sair' })))
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Entre para ver a sua conta' })).toBeTruthy())
    expect(screen.queryByRole('link', { name: /Minha conta/ })).toBeNull()
    // "Sair" sends nothing to Google: a revocation would sign the manager out on every computer (R13)
    expect(revoked()).toBe(false)
    expect(screen.getByText(/os seus computadores seguem conectados.*myaccount\.google\.com\/connections/)).toBeTruthy()
    expect(localStorage.getItem('sa-account')).toBeNull()
    expect(readState().setup).toEqual(['ollama', 'superpowers'])
  })

  it('deleting the Drive data also signs out, so returning to the tab does not write the file again', async () => {
    act(() => changeState((e) => ({ ...e, setup: ['superpowers'] })))
    render(<Providers config={config}><AccountButton /><AccountPage /></Providers>)
    fireEvent.click(signInButton())
    await waitFor(() => expect(readState().setup).toEqual(['ollama', 'superpowers']))
    fireEvent.click(screen.getByRole('button', { name: 'Apagar meus dados do Drive' }))
    expect(screen.getByRole('alert').textContent).toMatch(/Apagar os arquivos do Specialist Agent do seu Google Drive, cópias da biblioteca inclusive/)
    expect(screen.getByRole('alert').textContent).toMatch(/desconecta o app da sua Conta do Google em todos os computadores/)
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Apagar do Drive' })))
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Entre para ver a sua conta' })).toBeTruthy())
    expect(drive.file()).toBeNull()
    expect(drive.requests.some((p) => p.method === 'DELETE')).toBe(true)
    // the only action that revokes (R14)
    expect(revoked()).toBe(true)
    const before = drive.requests.length
    await act(async () => window.dispatchEvent(new Event('focus')))
    await act(async () => new Promise((r) => setTimeout(r, 50)))
    expect(drive.requests.length).toBe(before)
    expect(drive.file()).toBeNull()
    expect(readState().setup).toEqual(['ollama', 'superpowers'])
  })

  it('a choice this catalog does not know stays on in Drive across syncs and out of the local setup', async () => {
    drive = fakeDrive({ ...remote, choices: { ...remote.choices, 'item-de-um-catalogo-novo': { on: true, at: '2026-11-01T09:00:00.000Z' } } })
    vi.stubGlobal('fetch', drive.f)
    render(<Providers config={config}><AccountButton /></Providers>)
    fireEvent.click(screen.getByRole('button', { name: 'Entrar com Google' }))
    await waitFor(() => expect(readState().setup).toEqual(['ollama']))
    // the second sync starts from the profile stored by the first one
    const uploads = () => drive.requests.filter((p) => p.url.includes('/upload/')).length
    const before = uploads()
    act(() => changeState((e) => ({ ...e, setup: [...e.setup, 'n8n'] })))
    await act(async () => window.dispatchEvent(new Event('focus')))
    await waitFor(() => expect(uploads()).toBeGreaterThan(before))
    const saved = JSON.parse(drive.file()!)
    expect(saved.choices.n8n.on).toBe(true)
    expect(saved.choices['item-de-um-catalogo-novo']).toEqual({ on: true, at: '2026-11-01T09:00:00.000Z' })
    expect(readState().setup).toEqual(['ollama', 'n8n'])
  })

  it('the access expiring with the tab in focus shows "Sincronizar" without a focus event', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      // the same setup as Drive: the sign-in sync changes nothing, so no other sync is pending
      act(() => changeState((e) => ({ ...e, setup: ['ollama'] })))
      render(<Providers config={config}><AccountButton /></Providers>)
      fireEvent.click(screen.getByRole('button', { name: 'Entrar com Google' }))
      await waitFor(() => expect(JSON.parse(drive.file()!).choices.ollama.at).not.toBe(remote.choices.ollama.at))
      expect(screen.queryByRole('button', { name: /O acesso ao Drive venceu/ })).toBeNull()
      // From now on Drive never answers: a sync that starts cannot fail with sem-login and mark the session
      // as expired, so only the expiry itself can switch the top bar.
      drive.f.mockImplementation(() => new Promise<Response>(() => undefined))
      // the fake token lasts 3600 s and counts as expired 60 s before
      await act(async () => vi.advanceTimersByTime(3600_000))
      expect(screen.getByRole('button', { name: /O acesso ao Drive venceu/ })).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })

  it('syncs 2 s after the setup changes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    render(<Providers config={config}><AccountButton /></Providers>)
    fireEvent.click(screen.getByRole('button', { name: 'Entrar com Google' }))
    await waitFor(() => expect(readState().setup).toEqual(['ollama']))
    const before = drive.requests.length
    act(() => changeState((e) => ({ ...e, setup: [...e.setup, 'n8n'] })))
    await act(async () => vi.advanceTimersByTime(2100))
    await waitFor(() => expect(JSON.parse(drive.file()!).choices.n8n?.on).toBe(true))
    expect(drive.requests.length).toBeGreaterThan(before)
    vi.useRealTimers()
  })

  it('keeps in step every 2 minutes while the tab is visible, never while hidden; an unchanged listing skips the download (R5, R5a)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await signedIn()
    const before = { lists: lists(), downloads: downloads(), all: drive.requests.length }
    await act(async () => vi.advanceTimersByTime(POLL_MS))
    await waitFor(() => expect(lists()).toBe(before.lists + 1))
    // the same file as after the last sync and nothing changed here: one request, no download
    expect(drive.requests.length).toBe(before.all + 1)
    expect(downloads()).toBe(before.downloads)
    // hidden tab: nothing goes out
    setHidden(true)
    await act(async () => vi.advanceTimersByTime(POLL_MS * 3))
    await act(async () => window.dispatchEvent(new Event('focus')))
    expect(drive.requests.length).toBe(before.all + 1)
    // another computer writes; the next poll downloads it
    setHidden(false)
    drive.write({ ...remote, choices: { ...remote.choices, n8n: { on: true, at: '2099-01-01T00:00:00.000Z' } } })
    await act(async () => vi.advanceTimersByTime(POLL_MS))
    await waitFor(() => expect(readState().setup).toEqual(['ollama', 'n8n']))
    expect(downloads()).toBe(before.downloads + 1)
  })

  it('syncs when the tab becomes visible again', async () => {
    await signedIn()
    const before = lists()
    setHidden(true)
    await act(async () => document.dispatchEvent(new Event('visibilitychange')))
    expect(lists()).toBe(before)
    setHidden(false)
    await act(async () => document.dispatchEvent(new Event('visibilitychange')))
    await waitFor(() => expect(lists()).toBe(before + 1))
  })

  it('focus and visibilitychange of one return to the tab make one sync (R5)', async () => {
    await signedIn()
    const before = lists()
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
      window.dispatchEvent(new Event('focus'))
    })
    await waitFor(() => expect(lists()).toBe(before + 1))
    await act(async () => new Promise((r) => setTimeout(r, 50)))
    expect(lists()).toBe(before + 1)
  })

  it('a sync asked for during another one runs once, right after it (R5)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await signedIn()
    const release = holdNext()
    const before = lists()
    await act(async () => window.dispatchEvent(new Event('focus')))
    // past the 1 s that merges one return to the tab
    await act(async () => vi.advanceTimersByTime(1100))
    // asked three times while the first one waits on Drive: one more sync, not three, and none dropped
    await act(async () => {
      window.dispatchEvent(new Event('focus'))
      window.dispatchEvent(new Event('focus'))
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(lists()).toBe(before + 1)
    await act(async () => release())
    await waitFor(() => expect(lists()).toBe(before + 2))
    await act(async () => new Promise((r) => setTimeout(r, 50)))
    expect(lists()).toBe(before + 2)
  })

  it('keeps the last error on the account page until the next good sync (R15)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await signedIn()
    drive.f.mockImplementationOnce(async () => new Response('?', { status: 500 }))
    await act(async () => window.dispatchEvent(new Event('focus')))
    await screen.findByText('O Google não respondeu como esperado. Tente de novo.')
    expect(screen.getByText(/A última sincronização falhou às .*O Google não respondeu como esperado/)).toBeTruthy()
    await act(async () => vi.advanceTimersByTime(1100))
    await act(async () => window.dispatchEvent(new Event('focus')))
    await waitFor(() => expect(screen.queryByText(/A última sincronização falhou/)).toBeNull())
    expect(screen.getByText(/Sincronizado às/)).toBeTruthy()
  })

  it('a background sync that fails again the same way shows no new toast; "Sincronizar agora" does (R15)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    await signedIn()
    const failed = PT.t('account.error.google')
    drive.f.mockImplementation(async () => new Response('?', { status: 500 }))
    await act(async () => window.dispatchEvent(new Event('focus')))
    await screen.findByText(failed)
    fireEvent.click(screen.getByRole('button', { name: 'outro aviso' }))
    // the poll fails the same way: lastError moves, the toast keeps the other text
    const calls = drive.f.mock.calls.length
    await act(async () => vi.advanceTimersByTime(POLL_MS))
    await waitFor(() => expect(drive.f.mock.calls.length).toBeGreaterThan(calls))
    await act(async () => new Promise((r) => setTimeout(r, 50)))
    expect(toasts()).toContain('outro aviso')
    // the person asks with the account page's button: the toast shows the error again
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Sincronizar agora' })))
    await waitFor(() => expect(toasts()).toContain(failed))
  })

  it('a choice made while a sync runs stays here and reaches Drive (R5b)', async () => {
    await signedIn()
    // another computer turns n8n on, so the held sync downloads and merges
    drive.write({ ...remote, choices: { ...remote.choices, n8n: { on: true, at: '2026-11-02T00:00:00.000Z' } } })
    const release = holdNext()
    await act(async () => window.dispatchEvent(new Event('focus')))
    act(() => changeState((e) => ({ ...e, setup: [...e.setup, 'superpowers'] })))
    await act(async () => release())
    await waitFor(() => expect(JSON.parse(drive.file()!).choices.superpowers?.on).toBe(true))
    expect([...readState().setup].sort()).toEqual(['n8n', 'ollama', 'superpowers'])
    expect(JSON.parse(drive.file()!).choices.n8n.on).toBe(true)
  })

  it('a sync running when "Apagar" starts is waited for, so none writes the file again (R14)', async () => {
    await signedIn()
    // a change here, so the held sync writes the file
    act(() => changeState((e) => ({ ...e, setup: [...e.setup, 'superpowers'] })))
    const release = holdNext()
    await act(async () => window.dispatchEvent(new Event('focus')))
    fireEvent.click(screen.getByRole('button', { name: 'Apagar meus dados do Drive' }))
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Apagar do Drive' })))
    await act(async () => release())
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Entre para ver a sua conta' })).toBeTruthy())
    expect(drive.file()).toBeNull()
    const firstDelete = drive.requests.findIndex((p) => p.method === 'DELETE')
    const lastUpload = drive.requests.map((p) => p.url.includes('/upload/')).lastIndexOf(true)
    expect(lastUpload).toBeLessThan(firstDelete)
  })

  it('a Google window the browser blocked gets its own text, not the Drive-box one (R15)', async () => {
    ;(window as unknown as { google: unknown }).google = {
      accounts: { oauth2: { initTokenClient: (cfg: { error_callback?: (e: object) => void }) => ({ requestAccessToken: () => cfg.error_callback?.({ type: 'popup_failed_to_open' }) }) } },
    }
    render(<Providers config={config}><AccountButton /></Providers>)
    fireEvent.click(screen.getByRole('button', { name: 'Entrar com Google' }))
    await screen.findByText(PT.t('drive.error.blocked'))
    expect(screen.queryByText(PT.t('account.error.denied'))).toBeNull()
    expect(screen.queryByText(PT.t('account.error.canceled'))).toBeNull()
  })
})
