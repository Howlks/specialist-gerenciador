// Sign in with Google in the computer's manager (the local agent, in Node).
// Flow for installed apps: opens the default browser, Google comes back to http://127.0.0.1:<porta>
// with a code, and the agent exchanges the code for tokens using PKCE. The refresh token stays in the agent's vault
// (a file only the user reads), so the sign-in lasts until the user signs out.
import { createServer, type Server } from 'node:http'
import { createHash, randomBytes } from 'node:crypto'
import { ESCOPOS, ErroConta, URLS, buscarUsuario, pedir, revogar, temEscopoDrive, type Usuario } from './google.ts'
import type { Idioma } from './perfil.ts'

/** Stores a text securely. The agent writes to a file only the user reads (permission 600). */
export interface Cofre {
  ler(): Promise<string | null>
  gravar(valor: string | null): Promise<void>
}

export interface OpcoesLoginDesktop {
  clientId: string
  /** Google's installed-app "segredo" is not truly secret, but it is not in the repository: it comes from the build. */
  clientSecret: string
  abrirNavegador: (url: string) => unknown
  cofre: Cofre
  fetch?: typeof fetch
  idioma?: Idioma
  /** How long to wait for the user to finish in the browser. Default: 5 minutes. */
  tempoLimiteMs?: number
  agora?: () => number
}

export interface LoginDesktop {
  /** The signed-in account (from the vault), without going to the internet. */
  usuario(): Promise<Usuario | null>
  /** Opens the browser and waits for the return. */
  entrar(): Promise<Usuario>
  /** Gives up on a sign-in in progress. */
  cancelar(): void
  /** Valid access token; renews itself. With `true`, forces a new one. */
  token(forcarNovo?: boolean): Promise<string>
  /** Revokes the access and deletes it from the vault. */
  sair(): Promise<void>
  /** Deletes the vault and the token from memory without revoking at Google: the account's other computers stay signed in. */
  esquecer(): Promise<void>
}

interface Guardado {
  refreshToken: string
  usuario: Usuario
}

interface RespostaToken {
  access_token?: string
  expires_in?: number
  refresh_token?: string
  scope?: string
  error?: string
  error_description?: string
}

const b64url = (b: Buffer) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

export function pkce(aleatorio: (n: number) => Buffer = randomBytes) {
  const verifier = b64url(aleatorio(32))
  const challenge = b64url(createHash('sha256').update(verifier).digest())
  return { verifier, challenge }
}

const PAGINA = {
  pt: { ok: 'Pronto! Pode fechar esta aba e voltar ao Specialist Agent.', erro: 'O login não terminou. Volte ao Specialist Agent e tente de novo.' },
  en: { ok: 'All set! You can close this tab and go back to Specialist Agent.', erro: "Sign-in didn't finish. Go back to Specialist Agent and try again." },
}

function pagina(idioma: Idioma, ok: boolean) {
  const t = PAGINA[idioma] || PAGINA.pt
  const msg = ok ? t.ok : t.erro
  return `<!doctype html><html lang="${idioma === 'en' ? 'en' : 'pt-BR'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Specialist Agent</title><style>body{font:16px/1.5 system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f3f3f0;color:#17191c}@media(prefers-color-scheme:dark){body{background:#121417;color:#e8eaed}}p{max-width:28rem;padding:24px;text-align:center}</style><p>${msg}</p></html>`
}

export function criarLoginDesktop(op: OpcoesLoginDesktop): LoginDesktop {
  if (!op.clientId || !op.clientSecret) throw new ErroConta('config', 'falta o client ID ou o segredo do app do Google')
  const f = op.fetch || globalThis.fetch
  const agora = op.agora || Date.now
  const idioma: Idioma = op.idioma === 'en' ? 'en' : 'pt'
  let acesso: { token: string; expiraEm: number } | null = null
  let andamento: { servidor: Server; rejeitar: (e: unknown) => void } | null = null

  async function lerCofre(): Promise<Guardado | null> {
    try {
      const t = await op.cofre.ler()
      if (!t) return null
      const g = JSON.parse(t) as Guardado
      return g && typeof g.refreshToken === 'string' && g.usuario?.id ? g : null
    } catch {
      return null
    }
  }

  async function trocar(campos: Record<string, string>): Promise<RespostaToken> {
    const r = await pedir(f, URLS.token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: op.clientId, client_secret: op.clientSecret, ...campos }).toString(),
    })
    const d = (await r.json().catch(() => ({}))) as RespostaToken
    if (!r.ok || d.error) {
      if (d.error === 'invalid_grant') throw new ErroConta('sem-login', 'o acesso foi revogado ou venceu', r.status)
      throw new ErroConta('google', d.error_description || d.error || `o Google respondeu ${r.status}`, r.status)
    }
    return d
  }

  /** Starts the return server on 127.0.0.1 on a free port and returns the address and the wait for the code. */
  function abrirServidor(estado: string): Promise<{ redirect: string; codigo: Promise<string> }> {
    return new Promise((pronto, falhou) => {
      let resolver!: (c: string) => void
      let rejeitar!: (e: unknown) => void
      const codigo = new Promise<string>((ok, nao) => {
        resolver = ok
        rejeitar = nao
      })
      codigo.catch(() => undefined)
      const servidor = createServer((req, res) => {
        const url = new URL(req.url || '/', 'http://127.0.0.1')
        const doLogin = url.pathname === '/' && url.searchParams.get('state') === estado
        const erro = doLogin ? url.searchParams.get('error') : null
        const recebido = doLogin ? url.searchParams.get('code') : null
        const ok = !!recebido && !erro
        res.writeHead(ok ? 200 : url.pathname === '/' ? 400 : 404, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close', 'Cache-Control': 'no-store' })
        res.end(url.pathname === '/' ? pagina(idioma, ok) : '')
        // Requests without the right state (another tab, prefetch) are ignored and the app keeps waiting.
        if (ok) resolver(recebido!)
        else if (erro) rejeitar(new ErroConta(erro === 'access_denied' ? 'negado' : 'google', erro))
      })
      servidor.on('error', (e) => {
        falhou(new ErroConta('rede', e.message))
        rejeitar(new ErroConta('rede', e.message))
      })
      servidor.listen(0, '127.0.0.1', () => {
        const end = servidor.address()
        const porta = end && typeof end === 'object' ? end.port : 0
        andamento = { servidor, rejeitar }
        pronto({ redirect: `http://127.0.0.1:${porta}`, codigo })
      })
    })
  }

  async function entrar(): Promise<Usuario> {
    cancelar()
    const { verifier, challenge } = pkce()
    const estado = b64url(randomBytes(16))
    const { redirect, codigo } = await abrirServidor(estado)
    const limite = setTimeout(() => andamento?.rejeitar(new ErroConta('tempo', 'o login demorou demais')), op.tempoLimiteMs ?? 5 * 60_000)
    try {
      const params = new URLSearchParams({
        client_id: op.clientId,
        redirect_uri: redirect,
        response_type: 'code',
        scope: ESCOPOS.join(' '),
        code_challenge: challenge,
        code_challenge_method: 'S256',
        state: estado,
        access_type: 'offline',
        prompt: 'consent',
      })
      await op.abrirNavegador(`${URLS.autorizar}?${params}`)
      const recebido = await codigo
      const d = await trocar({ code: recebido, code_verifier: verifier, grant_type: 'authorization_code', redirect_uri: redirect })
      if (!d.access_token || !d.refresh_token) throw new ErroConta('google', 'o Google não mandou os tokens')
      if (!temEscopoDrive(d.scope)) {
        await revogar(d.refresh_token, f)
        throw new ErroConta('negado', 'a permissão da pasta do app no Drive ficou desmarcada')
      }
      acesso = { token: d.access_token, expiraEm: agora() + Number(d.expires_in || 3600) * 1000 }
      const usuario = await buscarUsuario(d.access_token, f)
      await op.cofre.gravar(JSON.stringify({ refreshToken: d.refresh_token, usuario } satisfies Guardado))
      return usuario
    } finally {
      clearTimeout(limite)
      fechar()
    }
  }

  function fechar() {
    const a = andamento
    andamento = null
    a?.servidor.close()
    a?.servidor.closeAllConnections?.()
  }

  function cancelar() {
    const a = andamento
    if (!a) return
    a.rejeitar(new ErroConta('cancelado', 'login cancelado'))
    fechar()
  }

  async function token(forcarNovo = false): Promise<string> {
    if (!forcarNovo && acesso && acesso.expiraEm - 60_000 > agora()) return acesso.token
    const g = await lerCofre()
    if (!g) throw new ErroConta('sem-login', 'ninguém entrou neste computador')
    try {
      const d = await trocar({ refresh_token: g.refreshToken, grant_type: 'refresh_token' })
      if (!d.access_token) throw new ErroConta('google', 'o Google não mandou o token')
      acesso = { token: d.access_token, expiraEm: agora() + Number(d.expires_in || 3600) * 1000 }
      return acesso.token
    } catch (e) {
      if (e instanceof ErroConta && e.codigo === 'sem-login') {
        acesso = null
        await op.cofre.gravar(null)
      }
      throw e
    }
  }

  async function sair() {
    cancelar()
    const g = await lerCofre()
    acesso = null
    if (g) await revogar(g.refreshToken, f)
    await op.cofre.gravar(null)
  }

  async function esquecer() {
    cancelar()
    acesso = null
    await op.cofre.gravar(null)
  }

  return {
    usuario: async () => (await lerCofre())?.usuario || null,
    entrar,
    cancelar,
    token,
    sair,
    esquecer,
  }
}
