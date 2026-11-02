// Endereços e pedaços comuns do login com Google, no site e no app.
// Escopos: só a identidade (para mostrar nome e foto) e a pasta oculta do app no Drive.
// O drive.appdata não dá acesso a nenhum outro arquivo do usuário e não exige verificação do Google.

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
 * sem-login: precisa entrar de novo · cancelado: a pessoa fechou a janela · tempo: demorou demais
 * negado: não deu a permissão do Drive · rede: sem internet · google: o Google respondeu com erro
 * config: falta o client ID (o login fica escondido nesse caso)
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

/** Faz o pedido e transforma falha de rede em ErroConta('rede'). */
export async function pedir(f: typeof fetch, url: string, init?: RequestInit): Promise<Response> {
  try {
    return await f(url, init)
  } catch (e) {
    throw new ErroConta('rede', e instanceof Error ? e.message : 'falha de rede')
  }
}

/** Nome, e-mail e foto da conta Google. */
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

/** Revoga o token no Google. Falhas são ignoradas: o importante é apagar a sessão local. */
export async function revogar(token: string, f: typeof fetch = globalThis.fetch): Promise<void> {
  try {
    await f(URLS.revogar, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }).toString(),
    })
  } catch {
    // sem internet: a sessão local some do mesmo jeito
  }
}

/** Confere se o escopo do Drive veio na resposta (a pessoa pode desmarcar a caixa na tela do Google). */
export const temEscopoDrive = (escopos: string | undefined) => String(escopos || '').split(/\s+/).includes(ESCOPO_DRIVE)
