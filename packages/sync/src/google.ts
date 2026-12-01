// Addresses and shared pieces of the Google sign-in, on the site and in the app.
// Scopes: only the identity (to show name and photo) and the app's hidden folder in Drive.
// drive.appdata gives no access to any other file of the user and does not require Google verification.

export const ESCOPO_DRIVE = 'https://www.googleapis.com/auth/drive.appdata'
export const ESCOPOS = ['openid', 'email', 'profile', ESCOPO_DRIVE] as const

export const URLS = {
  autorizar: 'https://accounts.google.com/o/oauth2/v2/auth',
  token: 'https://oauth2.googleapis.com/token',
  revogar: 'https://oauth2.googleapis.com/revoke',
  usuario: 'https://openidconnect.googleapis.com/v1/userinfo',
  arquivos: 'https://www.googleapis.com/drive/v3/files',
  envio: 'https://www.googleapis.com/upload/drive/v3/files',
  script: 'https://accounts.google.com/gsi/client',
} as const

export interface Usuario {
  id: string
  email: string
  nome: string
  foto?: string
}

/**
 * sem-login: needs to sign in again · cancelado: the user closed the window · tempo: took too long
 * negado: did not grant the Drive permission · rede: no internet · google: Google answered with an error
 * config: the client ID is missing (the sign-in stays hidden in that case)
 */
export type CodigoErro = 'sem-login' | 'cancelado' | 'tempo' | 'negado' | 'rede' | 'google' | 'config'

export class ErroConta extends Error {
  readonly codigo: CodigoErro
  readonly status?: number
  constructor(codigo: CodigoErro, mensagem?: string, status?: number) {
    super(mensagem || codigo)
    this.name = 'ErroConta'
    this.codigo = codigo
    if (status !== undefined) this.status = status
  }
}

export const ehErroConta = (e: unknown): e is ErroConta => e instanceof ErroConta

/** Makes the request and turns a network failure into ErroConta('rede'). */
export async function pedir(f: typeof fetch, url: string, init?: RequestInit): Promise<Response> {
  try {
    return await f(url, init)
  } catch (e) {
    throw new ErroConta('rede', e instanceof Error ? e.message : 'falha de rede')
  }
}

/** Name, e-mail and photo of the Google account. */
export async function buscarUsuario(accessToken: string, f: typeof fetch = globalThis.fetch): Promise<Usuario> {
  const r = await pedir(f, URLS.usuario, { headers: { Authorization: `Bearer ${accessToken}` } })
  if (r.status === 401) throw new ErroConta('sem-login', 'token recusado', 401)
  if (!r.ok) throw new ErroConta('google', `userinfo respondeu ${r.status}`, r.status)
  const d = (await r.json()) as { sub?: string; email?: string; name?: string; given_name?: string; picture?: string }
  if (!d.sub) throw new ErroConta('google', 'userinfo sem identificação')
  const u: Usuario = { id: d.sub, email: d.email || '', nome: d.name || d.given_name || d.email || 'Conta Google' }
  if (d.picture && /^https:\/\//.test(d.picture)) u.foto = d.picture
  return u
}

/** Revokes the token at Google. Failures are ignored: what matters is deleting the local session. */
export async function revogar(token: string, f: typeof fetch = globalThis.fetch): Promise<void> {
  try {
    await f(URLS.revogar, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }).toString(),
    })
  } catch {
    // no internet: the local session goes away all the same
  }
}

/** Checks whether the Drive scope came in the response (the user can uncheck the box on the Google screen). */
export const temEscopoDrive = (escopos: string | undefined) => String(escopos || '').split(/\s+/).includes(ESCOPO_DRIVE)
