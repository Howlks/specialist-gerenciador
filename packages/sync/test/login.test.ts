import { describe, expect, it } from 'vitest'
import { createDesktopLogin, pkce } from '../src/node.ts'
import { createWebLogin, type GoogleOAuth2 } from '../src/web.ts'
import { SCOPES, AccountError } from '../src/google.ts'
import { createHash } from 'node:crypto'

const user = { sub: '42', email: 'ana@exemplo.com', name: 'Ana', picture: 'https://foto/ana.png' }

function fakeGoogle(scope = SCOPES.join(' ')) {
  const trocas: URLSearchParams[] = []
  const revogados: string[] = []
  const f = (async (url: string, init: RequestInit = {}) => {
    if (url.startsWith('http://127.0.0.1')) return globalThis.fetch(url, init)
    if (url.includes('/token')) {
      const p = new URLSearchParams(String(init.body))
      trocas.push(p)
      if (p.get('grant_type') === 'refresh_token' && p.get('refresh_token') === 'morto') return Response.json({ error: 'invalid_grant' }, { status: 400 })
      return Response.json({ access_token: 'acesso-' + trocas.length, expires_in: 3600, refresh_token: 'refresh-1', scope: scope })
    }
    if (url.includes('/userinfo')) return Response.json(user)
    if (url.includes('/revoke')) {
      revogados.push(new URLSearchParams(String(init.body)).get('token')!)
      return new Response('')
    }
    return new Response('?', { status: 500 })
  }) as typeof fetch
  return { f, trocas, revogados }
}

function memoryVault() {
  let value: string | null = null
  return { ler: async () => value, gravar: async (v: string | null) => void (value = v), get: () => value }
}

describe('sign-in in the desktop app', () => {
  it('PKCE: the challenge is the SHA-256 of the verifier', () => {
    const { verifier, challenge } = pkce()
    const expected = createHash('sha256').update(verifier).digest('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    expect(challenge).toBe(expected)
    expect(verifier.length).toBeGreaterThanOrEqual(43)
  })

  it('opens the browser, receives the code on 127.0.0.1, stores it in the vault and renews by itself', async () => {
    const g = fakeGoogle()
    const cofre = memoryVault()
    const login = createDesktopLogin({
      clientId: 'id',
      clientSecret: 'segredo',
      cofre,
      fetch: g.f,
      abrirNavegador: async (url) => {
        const u = new URL(url)
        expect(u.searchParams.get('code_challenge_method')).toBe('S256')
        expect(u.searchParams.get('access_type')).toBe('offline')
        const callback = new URL(u.searchParams.get('redirect_uri')!)
        expect(callback.hostname).toBe('127.0.0.1')
        // a request without the right state is ignored
        await globalThis.fetch(`${callback.origin}/?code=falso&state=outro`)
        setTimeout(() => void globalThis.fetch(`${callback.origin}/?code=c0d1g0&state=${u.searchParams.get('state')}`), 10)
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

  it('without the Drive permission, refuses and revokes', async () => {
    const g = fakeGoogle('openid email profile')
    const login = createDesktopLogin({
      clientId: 'id',
      clientSecret: 'segredo',
      cofre: memoryVault(),
      fetch: g.f,
      abrirNavegador: (url) => {
        const u = new URL(url)
        void globalThis.fetch(`${u.searchParams.get('redirect_uri')}/?code=x&state=${u.searchParams.get('state')}`)
      },
    })
    await expect(login.entrar()).rejects.toMatchObject({ codigo: 'negado' })
    expect(g.revogados).toEqual(['refresh-1'])
  })

  it('a revoked refresh token clears the vault and asks to sign in', async () => {
    const g = fakeGoogle()
    const cofre = memoryVault()
    await cofre.gravar(JSON.stringify({ refreshToken: 'morto', usuario: { id: '1', email: '', nome: 'X' } }))
    const login = createDesktopLogin({ clientId: 'id', clientSecret: 's', cofre, fetch: g.f, abrirNavegador: () => undefined })
    await expect(login.token()).rejects.toBeInstanceOf(AccountError)
    expect(cofre.get()).toBeNull()
  })

  it('forget deletes the vault and the token from memory without revoking at Google', async () => {
    const g = fakeGoogle()
    const cofre = memoryVault()
    await cofre.gravar(JSON.stringify({ refreshToken: 'refresh-1', usuario: { id: '1', email: '', nome: 'X' } }))
    const login = createDesktopLogin({ clientId: 'id', clientSecret: 's', cofre, fetch: g.f, abrirNavegador: () => undefined })
    expect(await login.token()).toBe('acesso-1')
    await login.esquecer()
    expect(g.revogados).toEqual([])
    expect(cofre.get()).toBeNull()
    await expect(login.token()).rejects.toMatchObject({ codigo: 'sem-login' })
  })

  it('cancel gives up on the sign-in in progress', async () => {
    const login = createDesktopLogin({ clientId: 'id', clientSecret: 's', cofre: memoryVault(), fetch: fakeGoogle().f, abrirNavegador: () => setTimeout(() => login.cancelar(), 5) })
    await expect(login.entrar()).rejects.toMatchObject({ codigo: 'cancelado' })
  })
})

describe('sign-in on the site', () => {
  function fakeGis(response: Record<string, unknown>) {
    let requests = 0
    const g: GoogleOAuth2 = {
      initTokenClient: (cfg) => ({
        requestAccessToken: () => {
          requests++
          setTimeout(() => cfg.callback(response as never), 0)
        },
      }),
    }
    return { g, pedidos: () => requests }
  }
  const memory = () => {
    const m = new Map<string, string>()
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
  }

  it('signs in, stores the session, notifies and signs out', async () => {
    const g = fakeGoogle()
    const gis = fakeGis({ access_token: 'web-1', expires_in: 3600, scope: SCOPES.join(' ') })
    let now = 1_000_000
    const login = createWebLogin({ clientId: 'id', armazenamento: memory(), carregar: async () => gis.g, fetch: g.f, agora: () => now })
    const seen: unknown[] = []
    login.aoMudar((s) => seen.push(s?.usuario.nome ?? null))
    await login.preparar()
    const s = await login.entrar()
    expect(s.usuario.nome).toBe('Ana')
    expect(await login.token()).toBe('web-1')
    now += 3600_000
    expect(login.sessao()).toBeNull()
    expect(login.ultimoUsuario()?.email).toBe('ana@exemplo.com')
    await expect(login.token()).rejects.toMatchObject({ codigo: 'sem-login' })
    await login.sair()
    expect(g.revogados).toEqual(['web-1'])
    expect(seen).toEqual(['Ana', null])
  })

  it('without the Drive permission, does not sign in and revokes the token', async () => {
    const gis = fakeGis({ access_token: 'w', expires_in: 3600, scope: 'openid email' })
    const g = fakeGoogle()
    const login = createWebLogin({ clientId: 'id', armazenamento: memory(), carregar: async () => gis.g, fetch: g.f })
    await expect(login.entrar()).rejects.toMatchObject({ codigo: 'negado' })
    expect(g.revogados).toEqual(['w'])
    expect(login.sessao()).toBeNull()
  })

  it('signing out in another tab ends the session in this one', async () => {
    const g = fakeGoogle()
    const shared = memory()
    const gis = fakeGis({ access_token: 'web-1', expires_in: 3600, scope: SCOPES.join(' ') })
    const a = createWebLogin({ clientId: 'id', armazenamento: shared, carregar: async () => gis.g, fetch: g.f })
    const b = createWebLogin({ clientId: 'id', armazenamento: shared, carregar: async () => gis.g, fetch: g.f })
    await b.entrar()
    expect(a.sessao()?.accessToken).toBe('web-1')
    await a.sair()
    expect(b.sessao()).toBeNull()
    await expect(b.token()).rejects.toMatchObject({ codigo: 'sem-login' })
  })

  it('a token refused by Google (token(true) after a 401) expires the session and keeps the last user', async () => {
    const shared = memory()
    const gis = fakeGis({ access_token: 'web-1', expires_in: 3600, scope: SCOPES.join(' ') })
    const a = createWebLogin({ clientId: 'id', armazenamento: shared, carregar: async () => gis.g, fetch: fakeGoogle().f })
    const b = createWebLogin({ clientId: 'id', armazenamento: shared, carregar: async () => gis.g, fetch: fakeGoogle().f })
    const seen: unknown[] = []
    a.aoMudar((s) => seen.push(s?.accessToken ?? null))
    await a.entrar()
    expect(await a.token()).toBe('web-1')
    await expect(a.token(true)).rejects.toMatchObject({ codigo: 'sem-login' })
    expect(a.sessao()).toBeNull()
    expect(b.sessao()).toBeNull()
    expect(a.ultimoUsuario()?.email).toBe('ana@exemplo.com')
    expect(seen).toEqual(['web-1', null])
    await expect(a.token()).rejects.toMatchObject({ codigo: 'sem-login' })
  })

  it('a storage that refuses the write keeps the session in this tab', async () => {
    const broken = { getItem: () => null, setItem: () => { throw new Error('quota') }, removeItem: () => undefined }
    const gis = fakeGis({ access_token: 'web-1', expires_in: 3600, scope: SCOPES.join(' ') })
    const login = createWebLogin({ clientId: 'id', armazenamento: broken, carregar: async () => gis.g, fetch: fakeGoogle().f })
    await login.entrar()
    expect(login.sessao()?.accessToken).toBe('web-1')
    expect(await login.token()).toBe('web-1')
  })

  it('without a client ID, the sign-in is not even created', () => {
    expect(() => createWebLogin({ clientId: '' })).toThrow(AccountError)
  })
})
