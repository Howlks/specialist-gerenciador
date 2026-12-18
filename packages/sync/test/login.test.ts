import { describe, expect, it } from 'vitest'
import { createDesktopLogin, pkce } from '../src/node.ts'
import { createWebLogin, type GoogleOAuth2 } from '../src/web.ts'
import { SCOPES, AccountError, BlockedError, isBlocked } from '../src/google.ts'
import { createHash } from 'node:crypto'

const user = { sub: '42', email: 'ana@exemplo.com', name: 'Ana', picture: 'https://foto/ana.png' }

function fakeGoogle(scope = SCOPES.join(' ')) {
  const exchanges: URLSearchParams[] = []
  const revoked: string[] = []
  const f = (async (url: string, init: RequestInit = {}) => {
    if (url.startsWith('http://127.0.0.1')) return globalThis.fetch(url, init)
    if (url.includes('/token')) {
      const p = new URLSearchParams(String(init.body))
      exchanges.push(p)
      if (p.get('grant_type') === 'refresh_token' && p.get('refresh_token') === 'morto') return Response.json({ error: 'invalid_grant' }, { status: 400 })
      return Response.json({ access_token: 'acesso-' + exchanges.length, expires_in: 3600, refresh_token: 'refresh-1', scope: scope })
    }
    if (url.includes('/userinfo')) return Response.json(user)
    if (url.includes('/revoke')) {
      revoked.push(new URLSearchParams(String(init.body)).get('token')!)
      return new Response('')
    }
    return new Response('?', { status: 500 })
  }) as typeof fetch
  return { f, exchanges, revoked }
}

function memoryVault() {
  let value: string | null = null
  return { read: async () => value, write: async (v: string | null) => void (value = v), get: () => value }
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
    const vault = memoryVault()
    const login = createDesktopLogin({
      clientId: 'id',
      clientSecret: 'segredo',
      vault,
      fetch: g.f,
      openBrowser: async (url) => {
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
    const u = await login.signIn()
    expect(u).toEqual({ id: '42', email: 'ana@exemplo.com', name: 'Ana', picture: 'https://foto/ana.png' })
    expect(g.exchanges[0]!.get('code')).toBe('c0d1g0')
    expect(g.exchanges[0]!.get('code_verifier')).toBeTruthy()
    expect(JSON.parse(vault.get()!).refreshToken).toBe('refresh-1')
    expect(await login.token()).toBe('acesso-1')
    expect(await login.token(true)).toBe('acesso-2')
    await login.signOut()
    expect(g.revoked).toEqual(['refresh-1'])
    expect(vault.get()).toBeNull()
    await expect(login.token()).rejects.toMatchObject({ code: 'signed-out' })
  })

  it('without the Drive permission, refuses and drops the token without revoking it (the grant is shared with the site)', async () => {
    const g = fakeGoogle('openid email profile')
    const vault = memoryVault()
    const login = createDesktopLogin({
      clientId: 'id',
      clientSecret: 'segredo',
      vault,
      fetch: g.f,
      openBrowser: (url) => {
        const u = new URL(url)
        void globalThis.fetch(`${u.searchParams.get('redirect_uri')}/?code=x&state=${u.searchParams.get('state')}`)
      },
    })
    await expect(login.signIn()).rejects.toMatchObject({ code: 'denied' })
    expect(g.revoked).toEqual([])
    expect(vault.get()).toBeNull()
  })

  it('a revoked refresh token clears the vault and asks to sign in', async () => {
    const g = fakeGoogle()
    const vault = memoryVault()
    await vault.write(JSON.stringify({ refreshToken: 'morto', user: { id: '1', email: '', name: 'X' } }))
    const login = createDesktopLogin({ clientId: 'id', clientSecret: 's', vault, fetch: g.f, openBrowser: () => undefined })
    await expect(login.token()).rejects.toBeInstanceOf(AccountError)
    expect(vault.get()).toBeNull()
  })

  it('forget deletes the vault and the token from memory without revoking at Google', async () => {
    const g = fakeGoogle()
    const vault = memoryVault()
    await vault.write(JSON.stringify({ refreshToken: 'refresh-1', user: { id: '1', email: '', name: 'X' } }))
    const login = createDesktopLogin({ clientId: 'id', clientSecret: 's', vault, fetch: g.f, openBrowser: () => undefined })
    expect(await login.token()).toBe('acesso-1')
    await login.forget()
    expect(g.revoked).toEqual([])
    expect(vault.get()).toBeNull()
    await expect(login.token()).rejects.toMatchObject({ code: 'signed-out' })
  })

  it('a vault an older version saved (`usuario`) counts as signed out, without an error', async () => {
    const vault = memoryVault()
    await vault.write(JSON.stringify({ refreshToken: 'refresh-1', usuario: { id: '1', email: '', nome: 'X' } }))
    const login = createDesktopLogin({ clientId: 'id', clientSecret: 's', vault, fetch: fakeGoogle().f, openBrowser: () => undefined })
    expect(await login.user()).toBeNull()
    await expect(login.token()).rejects.toMatchObject({ code: 'signed-out' })
  })

  it('cancel gives up on the sign-in in progress', async () => {
    const login = createDesktopLogin({ clientId: 'id', clientSecret: 's', vault: memoryVault(), fetch: fakeGoogle().f, openBrowser: () => setTimeout(() => login.cancel(), 5) })
    await expect(login.signIn()).rejects.toMatchObject({ code: 'canceled' })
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
    return { g, requests: () => requests }
  }
  const memory = () => {
    const m = new Map<string, string>()
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
  }

  it('signs in, stores the session, notifies and signs out', async () => {
    const g = fakeGoogle()
    const gis = fakeGis({ access_token: 'web-1', expires_in: 3600, scope: SCOPES.join(' ') })
    let now = 1_000_000
    const login = createWebLogin({ clientId: 'id', storage: memory(), load: async () => gis.g, fetch: g.f, now: () => now })
    const seen: unknown[] = []
    login.onChange((s) => seen.push(s?.user.name ?? null))
    await login.prepare()
    const s = await login.signIn()
    expect(s.user.name).toBe('Ana')
    expect(await login.token()).toBe('web-1')
    now += 3600_000
    expect(login.session()).toBeNull()
    expect(login.lastUser()?.email).toBe('ana@exemplo.com')
    await expect(login.token()).rejects.toMatchObject({ code: 'signed-out' })
    await login.signOut()
    expect(g.revoked).toEqual(['web-1'])
    expect(seen).toEqual(['Ana', null])
  })

  it('without the Drive permission, does not sign in and drops the token without revoking it (the manager keeps its session)', async () => {
    const gis = fakeGis({ access_token: 'w', expires_in: 3600, scope: 'openid email' })
    const g = fakeGoogle()
    const login = createWebLogin({ clientId: 'id', storage: memory(), load: async () => gis.g, fetch: g.f })
    await expect(login.signIn()).rejects.toMatchObject({ code: 'denied' })
    expect(g.revoked).toEqual([])
    expect(login.session()).toBeNull()
  })

  it('forget deletes the session in every tab and sends nothing to Google', async () => {
    const g = fakeGoogle()
    const shared = memory()
    const gis = fakeGis({ access_token: 'web-1', expires_in: 3600, scope: SCOPES.join(' ') })
    const a = createWebLogin({ clientId: 'id', storage: shared, load: async () => gis.g, fetch: g.f })
    const b = createWebLogin({ clientId: 'id', storage: shared, load: async () => gis.g, fetch: g.f })
    const seen: unknown[] = []
    a.onChange((s) => seen.push(s?.accessToken ?? null))
    await a.signIn()
    const before = g.exchanges.length
    a.forget()
    expect(g.revoked).toEqual([])
    expect(g.exchanges.length).toBe(before)
    expect(a.session()).toBeNull()
    expect(b.session()).toBeNull()
    expect(a.lastUser()).toBeNull()
    expect(seen).toEqual(['web-1', null])
    await expect(a.token()).rejects.toMatchObject({ code: 'signed-out' })
  })

  it('a Google window the browser blocked is a BlockedError, not denied', async () => {
    const g: GoogleOAuth2 = {
      initTokenClient: (cfg) => ({ requestAccessToken: () => setTimeout(() => cfg.error_callback?.({ type: 'popup_failed_to_open' }), 0) }),
    }
    const login = createWebLogin({ clientId: 'id', storage: memory(), load: async () => g, fetch: fakeGoogle().f })
    const e = await login.signIn().catch((x: unknown) => x)
    expect(e).toBeInstanceOf(BlockedError)
    expect(isBlocked(e)).toBe(true)
    expect(e).toMatchObject({ code: 'canceled' })
    expect(isBlocked(new AccountError('denied'))).toBe(false)
  })

  it('signing out in another tab ends the session in this one', async () => {
    const g = fakeGoogle()
    const shared = memory()
    const gis = fakeGis({ access_token: 'web-1', expires_in: 3600, scope: SCOPES.join(' ') })
    const a = createWebLogin({ clientId: 'id', storage: shared, load: async () => gis.g, fetch: g.f })
    const b = createWebLogin({ clientId: 'id', storage: shared, load: async () => gis.g, fetch: g.f })
    await b.signIn()
    expect(a.session()?.accessToken).toBe('web-1')
    await a.signOut()
    expect(b.session()).toBeNull()
    await expect(b.token()).rejects.toMatchObject({ code: 'signed-out' })
  })

  it('a token refused by Google (token(true) after a 401) expires the session and keeps the last user', async () => {
    const shared = memory()
    const gis = fakeGis({ access_token: 'web-1', expires_in: 3600, scope: SCOPES.join(' ') })
    const a = createWebLogin({ clientId: 'id', storage: shared, load: async () => gis.g, fetch: fakeGoogle().f })
    const b = createWebLogin({ clientId: 'id', storage: shared, load: async () => gis.g, fetch: fakeGoogle().f })
    const seen: unknown[] = []
    a.onChange((s) => seen.push(s?.accessToken ?? null))
    await a.signIn()
    expect(await a.token()).toBe('web-1')
    await expect(a.token(true)).rejects.toMatchObject({ code: 'signed-out' })
    expect(a.session()).toBeNull()
    expect(b.session()).toBeNull()
    expect(a.lastUser()?.email).toBe('ana@exemplo.com')
    expect(seen).toEqual(['web-1', null])
    await expect(a.token()).rejects.toMatchObject({ code: 'signed-out' })
  })

  it('a storage that refuses the write keeps the session in this tab', async () => {
    const broken = { getItem: () => null, setItem: () => { throw new Error('quota') }, removeItem: () => undefined }
    const gis = fakeGis({ access_token: 'web-1', expires_in: 3600, scope: SCOPES.join(' ') })
    const login = createWebLogin({ clientId: 'id', storage: broken, load: async () => gis.g, fetch: fakeGoogle().f })
    await login.signIn()
    expect(login.session()?.accessToken).toBe('web-1')
    expect(await login.token()).toBe('web-1')
  })

  it('without a client ID, the sign-in is not even created', () => {
    expect(() => createWebLogin({ clientId: '' })).toThrow(AccountError)
  })
})
