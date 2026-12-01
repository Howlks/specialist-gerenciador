// Sign in with Google on the site, through Google Identity Services (token model, no server).
// The token lasts about 1 hour. After that, a click on "Sincronizar" asks for another: if the user already authorized,
// the Google window opens and closes by itself.
// Important: call `preparar()` early (when the page opens) and `entrar()` directly in the click, with no await before,
// otherwise the browser blocks the Google window.
import { ESCOPOS, ErroConta, URLS, buscarUsuario, revogar, temEscopoDrive, type Usuario } from './google.ts'

export interface SessaoWeb {
  usuario: Usuario
  accessToken: string
  /** Date in milliseconds when the token expires. */
  expiraEm: number
}

interface RespostaToken {
  access_token?: string
  expires_in?: number | string
  scope?: string
  error?: string
  error_description?: string
}

interface ClienteToken {
  requestAccessToken(opcoes?: { prompt?: string; login_hint?: string }): void
}

/** The piece of `google.accounts.oauth2` that we use. */
export interface GoogleOAuth2 {
  initTokenClient(cfg: {
    client_id: string
    scope: string
    callback: (r: RespostaToken) => void
    error_callback?: (e: { type?: string; message?: string }) => void
  }): ClienteToken
}

export interface OpcoesLoginWeb {
  clientId: string
  /** Where to store the session. Default: localStorage (goes away if the browser blocks it). */
  armazenamento?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null
  /** Loads the Google library. In the tests, a fake one. */
  carregar?: () => Promise<GoogleOAuth2>
  fetch?: typeof fetch
  agora?: () => number
}

export interface LoginWeb {
  /** Starts loading the Google library. Call when the page opens. */
  preparar(): Promise<void>
  /** Stored session with a valid token, or null. */
  sessao(): SessaoWeb | null
  /** Last account used in this browser, even with the token expired (to show "Continuar como…"). */
  ultimoUsuario(): Usuario | null
  /** Opens the Google window. Call it directly in the click. */
  entrar(): Promise<SessaoWeb>
  /** Valid token or ErroConta('sem-login'). */
  token(): Promise<string>
  /** Revokes the access and deletes the session from this browser. */
  sair(): Promise<void>
  /** Notifies when the session changes (also in another tab). Returns the function to stop listening. */
  aoMudar(fn: (s: SessaoWeb | null) => void): () => void
}

const CHAVE = 'sa-conta'
const FOLGA_MS = 60_000

type JanelaComGoogle = Window & { google?: { accounts?: { oauth2?: GoogleOAuth2 } } }

/** Injects the Google script once and waits for it to be ready. */
export function carregarGIS(doc: Document = document, tempoLimiteMs = 15_000): Promise<GoogleOAuth2> {
  const janela = doc.defaultView as JanelaComGoogle | null
  const pronto = () => janela?.google?.accounts?.oauth2
  const ja = pronto()
  if (ja) return Promise.resolve(ja)
  return new Promise((resolve, reject) => {
    let script = doc.querySelector<HTMLScriptElement>(`script[src="${URLS.script}"]`)
    if (!script) {
      script = doc.createElement('script')
      script.src = URLS.script
      script.async = true
      script.defer = true
      doc.head.appendChild(script)
    }
    const fim = setTimeout(() => reject(new ErroConta('rede', 'não consegui carregar o login do Google')), tempoLimiteMs)
    const conferir = () => {
      const g = pronto()
      if (g) {
        clearTimeout(fim)
        resolve(g)
      } else setTimeout(conferir, 50)
    }
    script.addEventListener('load', conferir, { once: true })
    script.addEventListener('error', () => {
      clearTimeout(fim)
      reject(new ErroConta('rede', 'não consegui carregar o login do Google'))
    })
    conferir()
  })
}

function storagePadrao(): OpcoesLoginWeb['armazenamento'] {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function criarLoginWeb(op: OpcoesLoginWeb): LoginWeb {
  if (!op.clientId) throw new ErroConta('config', 'falta o client ID do Google')
  const guardar = op.armazenamento === undefined ? storagePadrao() : op.armazenamento
  const f = op.fetch || globalThis.fetch
  const agora = op.agora || Date.now
  const carregar = op.carregar || (() => carregarGIS())
  const ouvintes = new Set<(s: SessaoWeb | null) => void>()
  let carregando: Promise<void> | null = null
  let pendente: { resolve: (s: SessaoWeb) => void; reject: (e: unknown) => void } | null = null
  let cliente: ClienteToken | null = null

  const lerGuardada = (): Partial<SessaoWeb> | null => {
    try {
      const t = guardar?.getItem(CHAVE)
      return t ? (JSON.parse(t) as Partial<SessaoWeb>) : null
    } catch {
      return null
    }
  }
  const gravar = (s: SessaoWeb | null) => {
    try {
      if (s) guardar?.setItem(CHAVE, JSON.stringify(s))
      else guardar?.removeItem(CHAVE)
    } catch {
      // browser without storage: the session is valid only in this tab
    }
    memoria = s
    for (const fn of ouvintes) fn(sessaoValida(s))
  }
  let memoria: SessaoWeb | null = null

  const sessaoValida = (s: Partial<SessaoWeb> | null): SessaoWeb | null =>
    s && s.usuario && s.accessToken && typeof s.expiraEm === 'number' && s.expiraEm - FOLGA_MS > agora() ? (s as SessaoWeb) : null

  async function aoReceber(r: RespostaToken) {
    const p = pendente
    pendente = null
    if (!p) return
    try {
      if (r.error || !r.access_token) {
        throw new ErroConta(r.error === 'access_denied' ? 'negado' : 'google', r.error_description || r.error || 'sem token')
      }
      if (!temEscopoDrive(r.scope)) {
        throw new ErroConta('negado', 'a permissão da pasta do app no Drive ficou desmarcada')
      }
      const usuario = await buscarUsuario(r.access_token, f)
      const s: SessaoWeb = { usuario, accessToken: r.access_token, expiraEm: agora() + Number(r.expires_in || 3600) * 1000 }
      gravar(s)
      p.resolve(s)
    } catch (e) {
      p.reject(e)
    }
  }

  function preparar(): Promise<void> {
    if (!carregando) {
      carregando = carregar().then((g) => {
        cliente = g.initTokenClient({
          client_id: op.clientId,
          scope: ESCOPOS.join(' '),
          callback: (r) => void aoReceber(r),
          error_callback: (e) => {
            const p = pendente
            pendente = null
            p?.reject(new ErroConta(e?.type === 'popup_closed' ? 'cancelado' : e?.type === 'popup_failed_to_open' ? 'negado' : 'google', e?.message || e?.type))
          },
        })
      })
      carregando.catch(() => {
        carregando = null
      })
    }
    return carregando
  }

  function pedirToken(): Promise<SessaoWeb> {
    return new Promise((resolve, reject) => {
      pendente?.reject(new ErroConta('cancelado'))
      pendente = { resolve, reject }
      const dica = lerGuardada()?.usuario?.email
      cliente!.requestAccessToken(dica ? { prompt: '', login_hint: dica } : { prompt: '' })
    })
  }

  function entrar(): Promise<SessaoWeb> {
    // Already loaded: asks right away, still inside the click.
    if (cliente) return pedirToken()
    return preparar().then(pedirToken)
  }

  async function token(): Promise<string> {
    const s = sessaoValida(memoria) || sessaoValida(lerGuardada())
    if (!s) throw new ErroConta('sem-login', 'o login venceu')
    return s.accessToken
  }

  async function sair() {
    const s = lerGuardada() || memoria
    if (s?.accessToken) await revogar(s.accessToken, f)
    gravar(null)
  }

  function aoMudar(fn: (s: SessaoWeb | null) => void) {
    ouvintes.add(fn)
    const outraAba = (e: StorageEvent) => {
      if (e.key === CHAVE) fn(sessaoValida(lerGuardada()))
    }
    const w = typeof window === 'undefined' ? null : window
    w?.addEventListener('storage', outraAba)
    return () => {
      ouvintes.delete(fn)
      w?.removeEventListener('storage', outraAba)
    }
  }

  return {
    preparar,
    sessao: () => sessaoValida(memoria) || sessaoValida(lerGuardada()),
    ultimoUsuario: () => (lerGuardada()?.usuario as Usuario | undefined) || null,
    entrar,
    token,
    sair,
    aoMudar,
  }
}

/** For tests and to know whether Google has already been loaded. */
export const _interno = { CHAVE }
