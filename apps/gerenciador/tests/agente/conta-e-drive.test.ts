// Conta Google e sincronização com o Drive (#139): o Google falso responde pela rede falsa; nada sai do teste.
import { afterEach, describe, expect, test, vi } from 'vitest'
import { URLS } from '@specialist-agent/sync/google'
import { perfilVazio, type Perfil } from '@specialist-agent/sync/perfil'
import { createAccount, type AccountDeps } from '../../src/agente/account/account'
import { criarRpc } from '../../src/agente/rpc'

const GUARDADO = JSON.stringify({ refreshToken: 'r1', usuario: { id: 'u1', email: 'ana@exemplo.com', nome: 'Ana' } })

/** Google e Drive de mentira. Com `recusar`, o Drive responde 401 a tudo, mesmo com o token recém-renovado. */
function google() {
  const g = { recusar: false, listagens: 0, renovacoes: 0, revogados: 0 }
  const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json' } })
  const fetch = (async (url: string, init?: RequestInit) => {
    if (url === URLS.token) return (g.renovacoes++, json({ access_token: `a${g.renovacoes}`, expires_in: 3600 }))
    if (url === URLS.revogar) return (g.revogados++, new Response(null, { status: 200 }))
    if (g.recusar) return new Response(null, { status: 401 })
    if (url.startsWith(`${URLS.arquivos}?`)) return (g.listagens++, json({ files: [{ id: 'f1' }] }))
    if (url.startsWith(`${URLS.arquivos}/f1?alt=media`)) return json(perfilVazio())
    if (init?.method === 'DELETE') return new Response(null, { status: 204 })
    return json({ id: 'f1' })
  }) as typeof globalThis.fetch
  return { g, fetch }
}

function montar(fetch: typeof globalThis.fetch, cofre = { valor: GUARDADO as string | null }) {
  const local = { perfil: perfilVazio() as Perfil, limpou: 0 }
  const deps: AccountDeps = {
    clientId: 'cliente',
    clientSecret: 'segredo',
    cofre: { ler: async () => cofre.valor, gravar: async (v) => void (cofre.valor = v) },
    local: {
      read: () => local.perfil,
      write: (p: Perfil) => void (local.perfil = p),
      clear: () => void ((local.perfil = perfilVazio()), local.limpou++),
      deviceId: () => 'pc-teste-1',
    } as never,
    fetch,
    openBrowser: () => undefined,
    lang: () => 'pt',
    device: () => ({ nome: 'PC', os: 'linux' as never, app: '1.0.0', entries: [], pc: null }),
    knownItem: () => true,
    emit: () => undefined,
  }
  const conta = createAccount(deps)
  return { conta, cofre, local }
}

const contas: { stop(): void }[] = []
afterEach(() => {
  contas.splice(0).forEach((c) => c.stop())
  vi.restoreAllMocks()
})

describe('conta Google e Drive (#139)', () => {
  test('foco na janela: sincroniza só se a última sincronização tem mais de 2 minutos (R5)', async () => {
    const { g, fetch } = google()
    const { conta } = montar(fetch)
    contas.push(conta)
    await conta.start()
    expect(g.listagens).toBe(1)
    conta.onFocus()
    expect(conta.get().busy).toBeNull()
    const agora = Date.now()
    vi.spyOn(Date, 'now').mockReturnValue(agora + 3 * 60e3)
    conta.onFocus()
    expect(conta.get().busy).toBe('sync')
    await conta.sync()
    expect(g.listagens).toBe(2)
  })

  test('accountFocus chega ao onFocus da conta sem pedir a chave da janela (R5, R15)', async () => {
    const onFocus = vi.fn()
    const estado = { configured: true, user: null }
    const account = { onFocus, get: () => estado }
    const rpc = criarRpc({ c: {}, ctx: {}, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, atualizacao: {}, account, sistema: {}, autoLang: () => 'pt' } as never)
    expect(await rpc.chamar('accountFocus', [], { confirmado: false } as never)).toBe(estado)
    expect(onFocus).toHaveBeenCalledTimes(1)
  })
})
