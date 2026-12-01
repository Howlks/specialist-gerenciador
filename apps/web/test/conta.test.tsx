// Google account with a fake Google and Drive: sign in, merge the setup, delete and sign out.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ESCOPOS } from '@specialist-agent/sync/google'
import { montarConfigPublica } from '@/lib/config'
import { lerEstado, mudarEstado } from '@/lib/estado'
import { BotaoConta } from '@/features/conta/BotaoConta'
import { ContaProvider } from '@/features/conta/ContaProvider'
import { MarcasItem } from '@/features/instalados/MarcasItem'
import { Provedores } from './apoio'

const config = montarConfigPublica({ conta: { googleClientIdWeb: 'teste.apps.googleusercontent.com' } })
const remoto = {
  versao: 1,
  atualizadoEm: '2026-11-01T10:00:00.000Z',
  escolhas: { ollama: { on: true, em: '2026-11-01T10:00:00.000Z' } },
  dispositivos: {
    pc123456: { id: 'pc123456', nome: 'PC de casa', so: 'win', vistoEm: '2026-11-01T10:00:00.000Z', app: '3.0.0', instalados: { 'plugin:superpowers': { chave: 'plugin:superpowers', nome: 'superpowers', tipo: 'plugin', itemId: 'superpowers', ativo: true } } },
  },
  web: {},
}

function driveFalso() {
  const pedidos: { url: string; metodo: string; corpo?: string }[] = []
  let arquivo: string | null = JSON.stringify(remoto)
  const f = vi.fn(async (entrada: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(entrada)
    const metodo = init.method || 'GET'
    pedidos.push({ url, metodo, corpo: typeof init.body === 'string' ? init.body : undefined })
    if (url.includes('/userinfo')) return Response.json({ sub: '42', email: 'ana@exemplo.com', name: 'Ana' })
    if (url.includes('/revoke')) return new Response('')
    if (url.includes('/upload/drive/v3/files')) {
      arquivo = String(init.body).includes('--sa') ? String(init.body).split('\r\n\r\n')[2].split('\r\n--')[0] : String(init.body)
      return Response.json({ id: 'f1' })
    }
    if (url.includes('alt=media')) return new Response(arquivo || '', { status: arquivo ? 200 : 404 })
    if (metodo === 'DELETE') {
      arquivo = null
      return new Response(null, { status: 204 })
    }
    if (url.includes('/drive/v3/files')) return Response.json({ files: arquivo ? [{ id: 'f1' }] : [] })
    return new Response('?', { status: 500 })
  })
  return { f, pedidos, arquivo: () => arquivo }
}

let drive: ReturnType<typeof driveFalso>
beforeEach(() => {
  drive = driveFalso()
  vi.stubGlobal('fetch', drive.f)
  ;(window as unknown as { google: unknown }).google = {
    accounts: { oauth2: { initTokenClient: (cfg: { callback: (r: object) => void }) => ({ requestAccessToken: () => cfg.callback({ access_token: 'tok', expires_in: 3600, scope: ESCOPOS.join(' ') }) }) } },
  }
})
afterEach(() => {
  vi.unstubAllGlobals()
  delete (window as unknown as { google?: unknown }).google
})

describe('conta Google', () => {
  it('escondida sem o client ID', () => {
    const { container } = render(<Provedores><ContaProvider><BotaoConta /></ContaProvider></Provedores>)
    expect(container.textContent).toBe('')
  })

  it('entra, junta o setup com o Drive, mostra o PC, apaga e sai', async () => {
    act(() => mudarEstado((e) => ({ ...e, setup: ['superpowers'] })))
    render(
      <Provedores config={config}>
        <BotaoConta />
        <MarcasItem id="superpowers" />
      </Provedores>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Entrar com Google' }))
    await waitFor(() => expect(lerEstado().setup).toEqual(['ollama', 'superpowers']))
    const gravado = JSON.parse(drive.arquivo()!)
    expect(gravado.escolhas.superpowers.on).toBe(true)
    expect(gravado.escolhas.ollama.on).toBe(true)
    expect(screen.getByText('Instalado no PC de casa')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Sua conta: ana@exemplo.com/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Apagar meus dados do Drive' }))
    expect(screen.getByRole('alert').textContent).toMatch(/Apagar o arquivo/)
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Apagar do Drive' })))
    await waitFor(() => expect(drive.arquivo()).toBeNull())
    expect(drive.pedidos.some((p) => p.metodo === 'DELETE')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: /Sua conta/ }))
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Sair' })))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Entrar com Google' })).toBeTruthy())
    expect(drive.pedidos.some((p) => p.url.includes('/revoke'))).toBe(true)
    expect(lerEstado().setup).toEqual(['ollama', 'superpowers'])
  })

  it('sincroniza 2 s depois de mudar o setup', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    render(<Provedores config={config}><BotaoConta /></Provedores>)
    fireEvent.click(screen.getByRole('button', { name: 'Entrar com Google' }))
    await waitFor(() => expect(lerEstado().setup).toEqual(['ollama']))
    const antes = drive.pedidos.length
    act(() => mudarEstado((e) => ({ ...e, setup: [...e.setup, 'n8n'] })))
    await act(async () => vi.advanceTimersByTime(2100))
    await waitFor(() => expect(JSON.parse(drive.arquivo()!).escolhas.n8n?.on).toBe(true))
    expect(drive.pedidos.length).toBeGreaterThan(antes)
    vi.useRealTimers()
  })
})
