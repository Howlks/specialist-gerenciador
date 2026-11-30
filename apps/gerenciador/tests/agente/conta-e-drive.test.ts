// Conta Google e sincronização com o Drive (#139): o Google falso responde pela rede falsa; nada sai do teste.
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { URLS } from '@specialist-agent/sync/google'
import { perfilVazio, type Perfil } from '@specialist-agent/sync/perfil'
import { createAccount, type AccountDeps } from '../../src/agente/account/account'
import { createCofre } from '../../src/agente/account/cofre'
import { criarRpc } from '../../src/agente/rpc'

// Com `rmMudo.on`, o rmSync faz o que o do Node 24.3 faz com caminho acentuado: nada, e sem erro.
const rmMudo = vi.hoisted(() => ({ on: false }))
vi.mock('node:fs', async (original) => {
  const fs = await original<typeof import('node:fs')>()
  const rmSync: typeof fs.rmSync = (...a) => (rmMudo.on ? undefined : fs.rmSync(...a))
  return { ...fs, default: { ...fs, rmSync }, rmSync }
})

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

/** Com `leituraFalha`, o cofre finge que a leitura falhou (EBUSY, EPERM) e devolve null, como o `cofre.ts`. */
function montar(fetch: typeof globalThis.fetch, cofre = { valor: GUARDADO as string | null, leituraFalha: false }) {
  const local = { perfil: perfilVazio() as Perfil, limpou: 0 }
  const deps: AccountDeps = {
    clientId: 'cliente',
    clientSecret: 'segredo',
    cofre: { ler: async () => (cofre.leituraFalha ? null : cofre.valor), gravar: async (v) => void (cofre.valor = v) },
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
  test('Drive recusa duas vezes (401) mesmo depois de renovar: sai da conta, apaga o cofre sem revogar no Google e o próximo início continua fora (R3, R12)', async () => {
    const { g, fetch } = google()
    g.recusar = true
    const { conta, cofre, local } = montar(fetch)
    contas.push(conta)
    await conta.start()
    expect(g.renovacoes).toBe(2)
    expect(conta.get()).toMatchObject({ user: null, chosen: [], error: 'sem-login', busy: null })
    expect(cofre.valor).toBeNull()
    expect(g.revogados).toBe(0)
    expect(local.limpou).toBe(0)
    // Próximo início, com o mesmo cofre: ninguém logado.
    const depois = montar(fetch, cofre)
    contas.push(depois.conta)
    await depois.conta.start()
    expect(depois.conta.get().user).toBeNull()
  })

  test('cofre ilegível na renovação (sem-login sem resposta do Google): sai só do estado e não apaga o cofre (R12)', async () => {
    const { g, fetch } = google()
    const { conta, cofre } = montar(fetch)
    contas.push(conta)
    await conta.start()
    expect(conta.get().user?.nome).toBe('Ana')
    // O Drive pede um token novo (401) e a leitura do cofre falha uma vez.
    g.recusar = true
    cofre.leituraFalha = true
    await conta.sync()
    expect(conta.get()).toMatchObject({ user: null, error: 'sem-login', busy: null })
    expect(cofre.valor).toBe(GUARDADO)
    expect(g.revogados).toBe(0)
    // A leitura volta e o próximo início continua logado.
    g.recusar = false
    cofre.leituraFalha = false
    const depois = montar(fetch, cofre)
    contas.push(depois.conta)
    await depois.conta.start()
    expect(depois.conta.get().user?.nome).toBe('Ana')
  })

  test('"Apagar meus dados do Drive" com o acesso recusado: sai da conta e apaga o cofre, sem apagar o perfil local (R13)', async () => {
    const { g, fetch } = google()
    const { conta, cofre, local } = montar(fetch)
    contas.push(conta)
    await conta.start()
    expect(conta.get().user?.nome).toBe('Ana')
    g.recusar = true
    const estado = await conta.erase()
    expect(estado).toMatchObject({ user: null, chosen: [], error: 'sem-login', busy: null })
    expect(cofre.valor).toBeNull()
    expect(g.revogados).toBe(0)
    expect(local.limpou).toBe(0)
  })

  test('"Apagar" com outro erro (rede): continua logado, com o cofre, e o erro aparece (R13)', async () => {
    const { fetch } = google()
    let semRede = false
    const comFalha = ((url: string, init?: RequestInit) => (semRede ? Promise.reject(new Error('sem rede')) : fetch(url, init))) as typeof globalThis.fetch
    const { conta, cofre } = montar(comFalha)
    contas.push(conta)
    await conta.start()
    semRede = true
    expect(await conta.erase()).toMatchObject({ user: { nome: 'Ana' }, error: 'rede', busy: null })
    expect(cofre.valor).toBe(GUARDADO)
  })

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

  test('foco na janela depois de uma sincronização que falhou: espera 2 minutos desde a última tentativa (R5)', async () => {
    const { fetch } = google()
    let semRede = false
    let chamadas = 0
    const comFalha = ((url: string, init?: RequestInit) => (chamadas++, semRede ? Promise.reject(new Error('sem rede')) : fetch(url, init))) as typeof globalThis.fetch
    const { conta } = montar(comFalha)
    contas.push(conta)
    await conta.start()
    const agora = Date.now()
    const relogio = vi.spyOn(Date, 'now').mockReturnValue(agora + 3 * 60e3)
    semRede = true
    conta.onFocus()
    await conta.sync()
    expect(conta.get()).toMatchObject({ error: 'rede', busy: null })
    const depoisDaFalha = chamadas
    // Dois focos logo depois da falha: nenhum vai ao Google, e a faixa de erro fica.
    conta.onFocus()
    conta.onFocus()
    expect(conta.get()).toMatchObject({ error: 'rede', busy: null })
    expect(chamadas).toBe(depoisDaFalha)
    // Passados mais de 2 minutos desde a tentativa, o foco tenta de novo.
    relogio.mockReturnValue(agora + 6 * 60e3)
    semRede = false
    conta.onFocus()
    expect(conta.get().busy).toBe('sync')
    await conta.sync()
    expect(conta.get().error).toBeNull()
    expect(chamadas).toBeGreaterThan(depoisDaFalha)
  })

  test('cofre em pasta acentuada: apagar tira o arquivo mesmo com o rmSync mudo do Node 24.3 (R3)', async () => {
    const pasta = mkdtempSync(join(tmpdir(), 'sa-cofre-joão-'))
    try {
      const file = join(pasta, 'conta', 'conta.json')
      const cofre = createCofre(file)
      await cofre.gravar(GUARDADO)
      expect(await cofre.ler()).toBe(GUARDADO)
      rmMudo.on = true
      await cofre.gravar(null)
      expect(existsSync(file)).toBe(false)
      expect(await cofre.ler()).toBeNull()
      await expect(cofre.gravar(null)).resolves.toBeUndefined()
    } finally {
      rmMudo.on = false
      rmSync(pasta, { recursive: true, force: true })
    }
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
