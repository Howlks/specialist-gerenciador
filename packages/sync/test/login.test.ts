import { describe, expect, it } from 'vitest'
import { criarLoginDesktop, pkce } from '../src/node.ts'
import { criarLoginWeb, type GoogleOAuth2 } from '../src/web.ts'
import { ESCOPOS, ErroConta } from '../src/google.ts'
import { createHash } from 'node:crypto'

const usuario = { sub: '42', email: 'ana@exemplo.com', name: 'Ana', picture: 'https://foto/ana.png' }

function googleFalso(escopo = ESCOPOS.join(' ')) {
  const trocas: URLSearchParams[] = []
  const revogados: string[] = []
  const f = (async (url: string, init: RequestInit = {}) => {
    if (url.startsWith('http://127.0.0.1')) return globalThis.fetch(url, init)
    if (url.includes('/token')) {
      const p = new URLSearchParams(String(init.body))
      trocas.push(p)
      if (p.get('grant_type') === 'refresh_token' && p.get('refresh_token') === 'morto') return Response.json({ error: 'invalid_grant' }, { status: 400 })
      return Response.json({ access_token: 'acesso-' + trocas.length, expires_in: 3600, refresh_token: 'refresh-1', scope: escopo })
    }
    if (url.includes('/userinfo')) return Response.json(usuario)
    if (url.includes('/revoke')) {
      revogados.push(new URLSearchParams(String(init.body)).get('token')!)
      return new Response('')
    }
    return new Response('?', { status: 500 })
  }) as typeof fetch
  return { f, trocas, revogados }
}

function cofreMemoria() {
  let valor: string | null = null
  return { ler: async () => valor, gravar: async (v: string | null) => void (valor = v), get: () => valor }
}

describe('login no app do computador', () => {
  it('PKCE: challenge é o SHA-256 do verifier', () => {
    const { verifier, challenge } = pkce()
    const esperado = createHash('sha256').update(verifier).digest('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    expect(challenge).toBe(esperado)
    expect(verifier.length).toBeGreaterThanOrEqual(43)
  })

  it('abre o navegador, recebe o código no 127.0.0.1, guarda no cofre e renova sozinho', async () => {
    const g = googleFalso()
    const cofre = cofreMemoria()
    const login = criarLoginDesktop({
      clientId: 'id',
      clientSecret: 'segredo',
      cofre,
      fetch: g.f,
      abrirNavegador: async (url) => {
        const u = new URL(url)
        expect(u.searchParams.get('code_challenge_method')).toBe('S256')
        expect(u.searchParams.get('access_type')).toBe('offline')
        const volta = new URL(u.searchParams.get('redirect_uri')!)
        expect(volta.hostname).toBe('127.0.0.1')
        // a request without the right state is ignored
        await globalThis.fetch(`${volta.origin}/?code=falso&state=outro`)
        setTimeout(() => void globalThis.fetch(`${volta.origin}/?code=c0d1g0&state=${u.searchParams.get('state')}`), 10)
      },
    })
    const u = await login.entrar()
    expect(u).toEqual({ id: '42', email: 'ana@exemplo.com', nome: 'Ana', foto: 'https://foto/ana.png' })
    expect(g.trocas[0]!.get('code')).toBe('c0d1g0')
    expect(g.trocas[0]!.get('code_verifier')).toBeTruthy()
    expect(JSON.parse(cofre.get()!).refreshToken).toBe('refresh-1')
    expect(await login.token()).toBe('acesso-1')
    expect(await login.token(true)).toBe('acesso-2')
    await login.sair()
    expect(g.revogados).toEqual(['refresh-1'])
    expect(cofre.get()).toBeNull()
    await expect(login.token()).rejects.toMatchObject({ codigo: 'sem-login' })
  })

  it('sem a permissão do Drive, recusa e revoga', async () => {
    const g = googleFalso('openid email profile')
    const login = criarLoginDesktop({
      clientId: 'id',
      clientSecret: 'segredo',
      cofre: cofreMemoria(),
      fetch: g.f,
      abrirNavegador: (url) => {
        const u = new URL(url)
        void globalThis.fetch(`${u.searchParams.get('redirect_uri')}/?code=x&state=${u.searchParams.get('state')}`)
      },
    })
    await expect(login.entrar()).rejects.toMatchObject({ codigo: 'negado' })
    expect(g.revogados).toEqual(['refresh-1'])
  })

  it('refresh token revogado limpa o cofre e pede login', async () => {
    const g = googleFalso()
    const cofre = cofreMemoria()
    await cofre.gravar(JSON.stringify({ refreshToken: 'morto', usuario: { id: '1', email: '', nome: 'X' } }))
    const login = criarLoginDesktop({ clientId: 'id', clientSecret: 's', cofre, fetch: g.f, abrirNavegador: () => undefined })
    await expect(login.token()).rejects.toBeInstanceOf(ErroConta)
    expect(cofre.get()).toBeNull()
  })

  it('esquecer apaga o cofre e o token da memória sem revogar no Google', async () => {
    const g = googleFalso()
    const cofre = cofreMemoria()
    await cofre.gravar(JSON.stringify({ refreshToken: 'refresh-1', usuario: { id: '1', email: '', nome: 'X' } }))
    const login = criarLoginDesktop({ clientId: 'id', clientSecret: 's', cofre, fetch: g.f, abrirNavegador: () => undefined })
    expect(await login.token()).toBe('acesso-1')
    await login.esquecer()
    expect(g.revogados).toEqual([])
    expect(cofre.get()).toBeNull()
    await expect(login.token()).rejects.toMatchObject({ codigo: 'sem-login' })
  })

  it('cancelar desiste do login em andamento', async () => {
    const login = criarLoginDesktop({ clientId: 'id', clientSecret: 's', cofre: cofreMemoria(), fetch: googleFalso().f, abrirNavegador: () => setTimeout(() => login.cancelar(), 5) })
    await expect(login.entrar()).rejects.toMatchObject({ codigo: 'cancelado' })
  })
})

describe('login no site', () => {
  function gisFalso(resposta: Record<string, unknown>) {
    let pedidos = 0
    const g: GoogleOAuth2 = {
      initTokenClient: (cfg) => ({
        requestAccessToken: () => {
          pedidos++
          setTimeout(() => cfg.callback(resposta as never), 0)
        },
      }),
    }
    return { g, pedidos: () => pedidos }
  }
  const memoria = () => {
    const m = new Map<string, string>()
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
  }

  it('entra, guarda a sessão, avisa e sai', async () => {
    const g = googleFalso()
    const gis = gisFalso({ access_token: 'web-1', expires_in: 3600, scope: ESCOPOS.join(' ') })
    let agora = 1_000_000
    const login = criarLoginWeb({ clientId: 'id', armazenamento: memoria(), carregar: async () => gis.g, fetch: g.f, agora: () => agora })
    const vistos: unknown[] = []
    login.aoMudar((s) => vistos.push(s?.usuario.nome ?? null))
    await login.preparar()
    const s = await login.entrar()
    expect(s.usuario.nome).toBe('Ana')
    expect(await login.token()).toBe('web-1')
    agora += 3600_000
    expect(login.sessao()).toBeNull()
    expect(login.ultimoUsuario()?.email).toBe('ana@exemplo.com')
    await expect(login.token()).rejects.toMatchObject({ codigo: 'sem-login' })
    await login.sair()
    expect(g.revogados).toEqual(['web-1'])
    expect(vistos).toEqual(['Ana', null])
  })

  it('sem a permissão do Drive, não entra', async () => {
    const gis = gisFalso({ access_token: 'w', expires_in: 3600, scope: 'openid email' })
    const login = criarLoginWeb({ clientId: 'id', armazenamento: memoria(), carregar: async () => gis.g, fetch: googleFalso().f })
    await expect(login.entrar()).rejects.toMatchObject({ codigo: 'negado' })
  })

  it('sem client ID, o login nem é criado', () => {
    expect(() => criarLoginWeb({ clientId: '' })).toThrow(ErroConta)
  })
})
