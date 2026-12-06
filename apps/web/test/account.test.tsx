// Google account with a fake Google and Drive: sign in, merge the setup, delete and sign out.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SCOPES } from '@specialist-agent/sync/google'
import { buildPublicConfig } from '@/lib/config'
import { readState, changeState } from '@/lib/state'
import { AccountButton } from '@/features/account/AccountButton'
import { AccountProvider } from '@/features/account/AccountProvider'
import { ItemMarks } from '@/features/installed/ItemMarks'
import { Providers } from './support'

const config = buildPublicConfig({ conta: { googleClientIdWeb: 'teste.apps.googleusercontent.com' } })
const remote = {
  versao: 1,
  atualizadoEm: '2026-11-01T10:00:00.000Z',
  escolhas: { ollama: { on: true, em: '2026-11-01T10:00:00.000Z' } },
  dispositivos: {
    pc123456: { id: 'pc123456', nome: 'PC de casa', so: 'win', vistoEm: '2026-11-01T10:00:00.000Z', app: '3.0.0', instalados: { 'plugin:superpowers': { chave: 'plugin:superpowers', nome: 'superpowers', tipo: 'plugin', itemId: 'superpowers', ativo: true } } },
  },
  web: {},
}

function fakeDrive(initial: object = remote) {
  const pedidos: { url: string; metodo: string; corpo?: string }[] = []
  let file: string | null = JSON.stringify(initial)
  const f = vi.fn(async (entry: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(entry)
    const metodo = init.method || 'GET'
    pedidos.push({ url, metodo, corpo: typeof init.body === 'string' ? init.body : undefined })
    if (url.includes('/userinfo')) return Response.json({ sub: '42', email: 'ana@exemplo.com', name: 'Ana' })
    if (url.includes('/revoke')) return new Response('')
    if (url.includes('/upload/drive/v3/files')) {
      file = String(init.body).includes('--sa') ? String(init.body).split('\r\n\r\n')[2].split('\r\n--')[0] : String(init.body)
      return Response.json({ id: 'f1' })
    }
    if (url.includes('alt=media')) return new Response(file || '', { status: file ? 200 : 404 })
    if (metodo === 'DELETE') {
      file = null
      return new Response(null, { status: 204 })
    }
    if (url.includes('/drive/v3/files')) return Response.json({ files: file ? [{ id: 'f1' }] : [] })
    return new Response('?', { status: 500 })
  })
  return { f, pedidos, arquivo: () => file }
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
  vi.unstubAllGlobals()
  delete (window as unknown as { google?: unknown }).google
})

describe('Google account', () => {
  it('hidden without the client ID', () => {
    const { container } = render(<Providers><AccountProvider><AccountButton /></AccountProvider></Providers>)
    expect(container.textContent).toBe('')
  })

  it('signs in, merges the setup with Drive, shows the PC and signs out', async () => {
    act(() => changeState((e) => ({ ...e, setup: ['superpowers'] })))
    render(
      <Providers config={config}>
        <AccountButton />
        <ItemMarks id="superpowers" />
      </Providers>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Entrar com Google' }))
    await waitFor(() => expect(readState().setup).toEqual(['ollama', 'superpowers']))
    const saved = JSON.parse(drive.arquivo()!)
    expect(saved.escolhas.superpowers.on).toBe(true)
    expect(saved.escolhas.ollama.on).toBe(true)
    expect(screen.getByText('Instalado no PC de casa')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Sua conta: ana@exemplo.com/ }))
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Sair' })))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Entrar com Google' })).toBeTruthy())
    expect(drive.pedidos.some((p) => p.url.includes('/revoke'))).toBe(true)
    expect(readState().setup).toEqual(['ollama', 'superpowers'])
  })

  it('deleting the Drive data also signs out, so returning to the tab does not write the file again', async () => {
    act(() => changeState((e) => ({ ...e, setup: ['superpowers'] })))
    render(<Providers config={config}><AccountButton /></Providers>)
    fireEvent.click(screen.getByRole('button', { name: 'Entrar com Google' }))
    await waitFor(() => expect(readState().setup).toEqual(['ollama', 'superpowers']))
    fireEvent.click(screen.getByRole('button', { name: /Sua conta: ana@exemplo.com/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Apagar meus dados do Drive' }))
    expect(screen.getByRole('alert').textContent).toMatch(/Apagar os arquivos do Specialist Agent do seu Google Drive, cópias da biblioteca inclusive/)
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Apagar do Drive' })))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Entrar com Google' })).toBeTruthy())
    expect(drive.arquivo()).toBeNull()
    expect(drive.pedidos.some((p) => p.metodo === 'DELETE')).toBe(true)
    expect(drive.pedidos.some((p) => p.url.includes('/revoke'))).toBe(true)
    const before = drive.pedidos.length
    await act(async () => window.dispatchEvent(new Event('focus')))
    await act(async () => new Promise((r) => setTimeout(r, 50)))
    expect(drive.pedidos.length).toBe(before)
    expect(drive.arquivo()).toBeNull()
    expect(readState().setup).toEqual(['ollama', 'superpowers'])
  })

  it('a choice this catalog does not know stays on in Drive across syncs and out of the local setup', async () => {
    drive = fakeDrive({ ...remote, escolhas: { ...remote.escolhas, 'item-de-um-catalogo-novo': { on: true, em: '2026-11-01T09:00:00.000Z' } } })
    vi.stubGlobal('fetch', drive.f)
    render(<Providers config={config}><AccountButton /></Providers>)
    fireEvent.click(screen.getByRole('button', { name: 'Entrar com Google' }))
    await waitFor(() => expect(readState().setup).toEqual(['ollama']))
    // the second sync starts from the profile stored by the first one
    const uploads = () => drive.pedidos.filter((p) => p.url.includes('/upload/')).length
    const before = uploads()
    act(() => changeState((e) => ({ ...e, setup: [...e.setup, 'n8n'] })))
    await act(async () => window.dispatchEvent(new Event('focus')))
    await waitFor(() => expect(uploads()).toBeGreaterThan(before))
    const saved = JSON.parse(drive.arquivo()!)
    expect(saved.escolhas.n8n.on).toBe(true)
    expect(saved.escolhas['item-de-um-catalogo-novo']).toEqual({ on: true, em: '2026-11-01T09:00:00.000Z' })
    expect(readState().setup).toEqual(['ollama', 'n8n'])
  })

  it('the access expiring with the tab in focus shows "Sincronizar" without a focus event', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      // the same setup as Drive: the sign-in sync changes nothing, so no other sync is pending
      act(() => changeState((e) => ({ ...e, setup: ['ollama'] })))
      render(<Providers config={config}><AccountButton /></Providers>)
      fireEvent.click(screen.getByRole('button', { name: 'Entrar com Google' }))
      await waitFor(() => expect(JSON.parse(drive.arquivo()!).escolhas.ollama.em).not.toBe(remote.escolhas.ollama.em))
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
    const before = drive.pedidos.length
    act(() => changeState((e) => ({ ...e, setup: [...e.setup, 'n8n'] })))
    await act(async () => vi.advanceTimersByTime(2100))
    await waitFor(() => expect(JSON.parse(drive.arquivo()!).escolhas.n8n?.on).toBe(true))
    expect(drive.pedidos.length).toBeGreaterThan(before)
    vi.useRealTimers()
  })
})
