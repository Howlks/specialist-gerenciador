// Sign in with Google in the computer's manager (the local agent, in Node).
// Flow for installed apps: opens the default browser, Google comes back to http://127.0.0.1:<porta>
// with a code, and the agent exchanges the code for tokens using PKCE. The refresh token stays in the agent's vault
// (a file only the user reads), so the sign-in lasts until the user signs out.
import { createServer, type Server } from 'node:http'
import { createHash, randomBytes } from 'node:crypto'
import { SCOPES, AccountError, URLS, fetchUser, request, revoke, hasDriveScope, type User } from './google.ts'
import type { Language } from './profile.ts'

/** Stores a text securely. The agent writes to a file only the user reads (permission 600). */
export interface Vault {
  read(): Promise<string | null>
  write(value: string | null): Promise<void>
}

export interface DesktopLoginOptions {
  clientId: string
  /** Google's installed-app "segredo" is not truly secret, but it is not in the repository: it comes from the build. */
  clientSecret: string
  openBrowser: (url: string) => unknown
  vault: Vault
  fetch?: typeof fetch
  language?: Language
  /** How long to wait for the user to finish in the browser. Default: 5 minutes. */
  timeoutMs?: number
  now?: () => number
}

export interface DesktopLogin {
  /** The signed-in account (from the vault), without going to the internet. */
  user(): Promise<User | null>
  /** Opens the browser and waits for the return. */
  signIn(): Promise<User>
  /** Gives up on a sign-in in progress. */
  cancel(): void
  /** Valid access token; renews itself. With `true`, forces a new one. */
  token(forceNew?: boolean): Promise<string>
  /** Revokes the access and deletes it from the vault. */
  signOut(): Promise<void>
  /** Deletes the vault and the token from memory without revoking at Google: the account's other computers stay signed in. */
  forget(): Promise<void>
}

interface Stored {
  refreshToken: string
  usuario: User
}

interface TokenResponse {
  access_token?: string
  expires_in?: number
  refresh_token?: string
  scope?: string
  error?: string
  error_description?: string
}

const b64url = (b: Buffer) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

export function pkce(random: (n: number) => Buffer = randomBytes) {
  const verifier = b64url(random(32))
  const challenge = b64url(createHash('sha256').update(verifier).digest())
  return { verifier, challenge }
}

const PAGE_TEXTS = {
  pt: { ok: 'Pronto! Pode fechar esta aba e voltar ao Specialist Agent.', error: 'O login não terminou. Volte ao Specialist Agent e tente de novo.' },
  en: { ok: 'All set! You can close this tab and go back to Specialist Agent.', error: "Sign-in didn't finish. Go back to Specialist Agent and try again." },
}

function resultPage(language: Language, ok: boolean) {
  const t = PAGE_TEXTS[language] || PAGE_TEXTS.pt
  const msg = ok ? t.ok : t.error
  return `<!doctype html><html lang="${language === 'en' ? 'en' : 'pt-BR'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Specialist Agent</title><style>body{font:16px/1.5 system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f3f3f0;color:#17191c}@media(prefers-color-scheme:dark){body{background:#121417;color:#e8eaed}}p{max-width:28rem;padding:24px;text-align:center}</style><p>${msg}</p></html>`
}

export function createDesktopLogin(op: DesktopLoginOptions): DesktopLogin {
  if (!op.clientId || !op.clientSecret) throw new AccountError('config', 'the Google client ID or app secret is missing')
  const f = op.fetch || globalThis.fetch
  const now = op.now || Date.now
  const language: Language = op.language === 'en' ? 'en' : 'pt'
  let access: { token: string; expiresAt: number } | null = null
  let inProgress: { server: Server; reject: (e: unknown) => void } | null = null

  async function readVault(): Promise<Stored | null> {
    try {
      const t = await op.vault.read()
      if (!t) return null
      const g = JSON.parse(t) as Stored
      return g && typeof g.refreshToken === 'string' && g.usuario?.id ? g : null
    } catch {
      return null
    }
  }

  async function exchange(fields: Record<string, string>): Promise<TokenResponse> {
    const r = await request(f, URLS.token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: op.clientId, client_secret: op.clientSecret, ...fields }).toString(),
    })
    const d = (await r.json().catch(() => ({}))) as TokenResponse
    if (!r.ok || d.error) {
      if (d.error === 'invalid_grant') throw new AccountError('signed-out', 'the access was revoked or expired', r.status)
      throw new AccountError('google', d.error_description || d.error || `Google answered ${r.status}`, r.status)
    }
    return d
  }

  /** Starts the return server on 127.0.0.1 on a free port and returns the address and the wait for the code. */
  function startServer(state: string): Promise<{ redirect: string; code: Promise<string> }> {
    return new Promise((ready, failed) => {
      let resolveCode!: (c: string) => void
      let reject!: (e: unknown) => void
      const code = new Promise<string>((ok, fail) => {
        resolveCode = ok
        reject = fail
      })
      code.catch(() => undefined)
      const server = createServer((req, res) => {
        const url = new URL(req.url || '/', 'http://127.0.0.1')
        const fromSignIn = url.pathname === '/' && url.searchParams.get('state') === state
        const error = fromSignIn ? url.searchParams.get('error') : null
        const received = fromSignIn ? url.searchParams.get('code') : null
        const ok = !!received && !error
        res.writeHead(ok ? 200 : url.pathname === '/' ? 400 : 404, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close', 'Cache-Control': 'no-store' })
        res.end(url.pathname === '/' ? resultPage(language, ok) : '')
        // Requests without the right state (another tab, prefetch) are ignored and the app keeps waiting.
        if (ok) resolveCode(received!)
        else if (error) reject(new AccountError(error === 'access_denied' ? 'denied' : 'google', error))
      })
      server.on('error', (e) => {
        failed(new AccountError('network', e.message))
        reject(new AccountError('network', e.message))
      })
      server.listen(0, '127.0.0.1', () => {
        const end = server.address()
        const port = end && typeof end === 'object' ? end.port : 0
        inProgress = { server, reject }
        ready({ redirect: `http://127.0.0.1:${port}`, code })
      })
    })
  }

  async function signIn(): Promise<User> {
    cancel()
    const { verifier, challenge } = pkce()
    const state = b64url(randomBytes(16))
    const { redirect, code } = await startServer(state)
    const timer = setTimeout(() => inProgress?.reject(new AccountError('timeout', 'the sign-in took too long')), op.timeoutMs ?? 5 * 60_000)
    try {
      const params = new URLSearchParams({
        client_id: op.clientId,
        redirect_uri: redirect,
        response_type: 'code',
        scope: SCOPES.join(' '),
        code_challenge: challenge,
        code_challenge_method: 'S256',
        state: state,
        access_type: 'offline',
        prompt: 'consent',
      })
      await op.openBrowser(`${URLS.authorize}?${params}`)
      const received = await code
      const d = await exchange({ code: received, code_verifier: verifier, grant_type: 'authorization_code', redirect_uri: redirect })
      if (!d.access_token || !d.refresh_token) throw new AccountError('google', 'Google sent no tokens')
      if (!hasDriveScope(d.scope)) {
        // Dropped, never revoked: the revocation would remove the whole grant of the project and end the session of
        // every computer and of the site (core/google-login.md R2).
        throw new AccountError('denied', 'the permission for the app folder on Drive was left unchecked')
      }
      access = { token: d.access_token, expiresAt: now() + Number(d.expires_in || 3600) * 1000 }
      const user = await fetchUser(d.access_token, f)
      await op.vault.write(JSON.stringify({ refreshToken: d.refresh_token, usuario: user } satisfies Stored))
      return user
    } finally {
      clearTimeout(timer)
      closeServer()
    }
  }

  function closeServer() {
    const a = inProgress
    inProgress = null
    a?.server.close()
    a?.server.closeAllConnections?.()
  }

  function cancel() {
    const a = inProgress
    if (!a) return
    a.reject(new AccountError('canceled', 'sign-in canceled'))
    closeServer()
  }

  async function token(forceNew = false): Promise<string> {
    if (!forceNew && access && access.expiresAt - 60_000 > now()) return access.token
    const g = await readVault()
    if (!g) throw new AccountError('signed-out', 'nobody signed in on this computer')
    try {
      const d = await exchange({ refresh_token: g.refreshToken, grant_type: 'refresh_token' })
      if (!d.access_token) throw new AccountError('google', 'Google sent no token')
      access = { token: d.access_token, expiresAt: now() + Number(d.expires_in || 3600) * 1000 }
      return access.token
    } catch (e) {
      if (e instanceof AccountError && e.code === 'signed-out') {
        access = null
        await op.vault.write(null)
      }
      throw e
    }
  }

  async function signOut() {
    cancel()
    const g = await readVault()
    access = null
    if (g) await revoke(g.refreshToken, f)
    await op.vault.write(null)
  }

  async function forget() {
    cancel()
    access = null
    await op.vault.write(null)
  }

  return {
    user: async () => (await readVault())?.usuario || null,
    signIn,
    cancel,
    token,
    signOut,
    forget,
  }
}
