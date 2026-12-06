// Addresses and shared pieces of the Google sign-in, on the site and in the app.
// Scopes: only the identity (to show name and photo) and the app's hidden folder in Drive.
// drive.appdata gives no access to any other file of the user and does not require Google verification.

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
export const SCOPES = ['openid', 'email', 'profile', DRIVE_SCOPE] as const

export const URLS = {
  authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
  token: 'https://oauth2.googleapis.com/token',
  revoke: 'https://oauth2.googleapis.com/revoke',
  userInfo: 'https://openidconnect.googleapis.com/v1/userinfo',
  files: 'https://www.googleapis.com/drive/v3/files',
  upload: 'https://www.googleapis.com/upload/drive/v3/files',
  script: 'https://accounts.google.com/gsi/client',
} as const

export interface User {
  id: string
  email: string
  nome: string
  foto?: string
}

/**
 * signed-out: needs to sign in again · canceled: the user closed the window · timeout: took too long
 * denied: did not grant the Drive permission · network: no internet · google: Google answered with an error
 * config: the client ID is missing (the sign-in stays hidden in that case)
 */
export type ErrorCode = 'signed-out' | 'canceled' | 'timeout' | 'denied' | 'network' | 'google' | 'config'

export class AccountError extends Error {
  readonly code: ErrorCode
  readonly status?: number
  constructor(code: ErrorCode, message?: string, status?: number) {
    super(message || code)
    this.name = 'AccountError'
    this.code = code
    if (status !== undefined) this.status = status
  }
}

export const isAccountError = (e: unknown): e is AccountError => e instanceof AccountError

/**
 * The browser blocked the Google window (GIS `popup_failed_to_open`): the user refused nothing, so it is not `denied`.
 * Same error for the site's sign-in and the Drive share (core/google-login.md R16, site/drive-share.md R7).
 */
export class BlockedError extends AccountError {
  readonly blocked = true
  constructor(message = 'the browser blocked the Google window') {
    super('canceled', message)
    this.name = 'BlockedError'
  }
}

export const isBlocked = (e: unknown): e is BlockedError => e instanceof AccountError && (e as Partial<BlockedError>).blocked === true

/** Makes the request and turns a network failure into AccountError('network'). */
export async function request(f: typeof fetch, url: string, init?: RequestInit): Promise<Response> {
  try {
    return await f(url, init)
  } catch (e) {
    throw new AccountError('network', e instanceof Error ? e.message : 'network failure')
  }
}

/** Name, e-mail and photo of the Google account. */
export async function fetchUser(accessToken: string, f: typeof fetch = globalThis.fetch): Promise<User> {
  const r = await request(f, URLS.userInfo, { headers: { Authorization: `Bearer ${accessToken}` } })
  if (r.status === 401) throw new AccountError('signed-out', 'token refused', 401)
  if (!r.ok) throw new AccountError('google', `userinfo answered ${r.status}`, r.status)
  const d = (await r.json()) as { sub?: string; email?: string; name?: string; given_name?: string; picture?: string }
  if (!d.sub) throw new AccountError('google', 'userinfo without an id')
  const u: User = { id: d.sub, email: d.email || '', nome: d.name || d.given_name || d.email || 'Conta Google' }
  if (d.picture && /^https:\/\//.test(d.picture)) u.foto = d.picture
  return u
}

/**
 * Revokes the token at Google. Failures are ignored: what matters is deleting the local session.
 * The revocation removes every scope the project was granted, for all its clients (site and manager share one project),
 * so only "Apagar meus dados do Drive" calls it (core/google-login.md R2, R9, R15).
 */
export async function revoke(token: string, f: typeof fetch = globalThis.fetch): Promise<void> {
  try {
    await f(URLS.revoke, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }).toString(),
    })
  } catch {
    // no internet: the local session goes away all the same
  }
}

/** Checks whether the Drive scope came in the response (the user can uncheck the box on the Google screen). */
export const hasDriveScope = (scopes: string | undefined) => String(scopes || '').split(/\s+/).includes(DRIVE_SCOPE)
