// The agent server, only on 127.0.0.1. Serves the manager window and its API.
//
// Security:
// - listens only on the computer itself (127.0.0.1), never on the network;
// - checks the Host (against DNS rebinding) and the Origin (other sites do not call the API);
// - the API asks for the secret code created at install, in an HttpOnly and SameSite=Strict cookie
//   (the window) or in the Authorization header (the terminal and the MCP connector, which read the user's file);
// - the secret code never goes in a URL: to open the window, the terminal asks for an entry code
//   that is single-use and valid for 2 minutes (the URL shows up in the system process list);
// - the window cannot be put inside another site (frame-ancestors 'none') and only loads what came with it;
// - the window cookie is not the secret code, and changing what is installed needs the window key: a value that only
//   the window opened by the shortcut (or by the terminal) receives, in a # of the URL, and that the browser never sends on its own.
//   Whoever only has the cookie reads the state and makes requests, but nothing runs without the confirmation in a real window.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { PLAYER_ORIGINS } from '@specialist-agent/core/media'
import { type IncomingMessage, type Server, type ServerResponse, createServer } from 'node:http'
import { dirname, extname, join, normalize, resolve, sep } from 'node:path'
import type { Eventos } from './eventos.ts'
import { writeText } from './files.ts'
import { type Log, textoErro, textoErroSemCaminho } from './log.ts'

export const PORTA_PADRAO = 47821
/** How many consecutive ports the agent tries starting from the requested one, if the first is taken (another user, another program). */
export const FAIXA_DE_PORTAS = 10
export const COOKIE = 'sa_sessao'
/** The cookie carries the port in its name: two agents in the same browser (different ports) do not step on each other's cookie. */
export const nomeDoCookie = (porta: number) => `${COOKIE}_${porta}`
/** Minimum interval between two new windows requested through /api/nova-janela. */
const INTERVALO_NOVA_JANELA = 15e3
/** Header with the window key: without it, nothing that changes the computer runs. */
export const CABECALHO_JANELA = 'x-sa-janela'
const MAX_CORPO = 1024 * 1024
const VALIDADE_ENTRADA = 120e3
/** How many window keys stay valid (the newest ones). */
const MAX_JANELAS = 20

/** The window cookie value: derived from the secret code, never the code itself (which works in Authorization). */
export const valorDoCookie = (token: string) => createHmac('sha256', token).update('sa-cookie-janela').digest('base64url')
const resumo = (s: string) => createHash('sha256').update(s).digest('hex')

/** The site: the preview images and clips of each item and pack come from there. */
export const ORIGEM_SITE = 'https://specialistagent.com.br'

export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: https://*.googleusercontent.com ${ORIGEM_SITE}`,
  `media-src 'self' ${ORIGEM_SITE}`,
  // Creator videos: only the official player, loaded after the click.
  `frame-src ${PLAYER_ORIGINS.join(' ')}`,
  "font-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ')

const TIPOS: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
}

export interface ContextoChamada {
  idiomas: string[]
  /** The call came from a window opened by the shortcut or by the terminal (with the window key). */
  confirmado: boolean
}

export interface ServidorOpcoes {
  porta: number
  token: string
  versao: string
  /** Folder with the already built window (index.html and assets). */
  uiDir: string | null
  metodos: ReadonlySet<string>
  chamar: (metodo: string, args: unknown[], ctx: ContextoChamada) => Promise<unknown>
  eventos: Eventos
  log: Log
  /** Install request coming from the terminal or the MCP connector. */
  aoPedido?: (ids: string[]) => void
  aoDesligar?: () => void
  /** Where to keep the digest (sha256) of the window keys, so they stay valid after a restart. Without it, only in memory. */
  arquivoJanelas?: string | null
  /** A window without a key asked to confirm: the agent opens another one through the entry path. */
  aoPedirJanela?: () => void
}

/** Constant-time comparison (gives no hint of the code through the response time). */
export function mesmoCodigo(a: string | null | undefined, b: string) {
  if (!a) return false
  const x = Buffer.from(String(a))
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export function lerCookie(cabecalho: string | undefined, nome: string): string | null {
  for (const parte of String(cabecalho || '').split(';')) {
    const i = parte.indexOf('=')
    if (i > 0 && parte.slice(0, i).trim() === nome) {
      try {
        return decodeURIComponent(parte.slice(i + 1).trim())
      } catch {
        // malformed %: the same as a missing cookie (the window enters again through /entrar)
        return null
      }
    }
  }
  return null
}

/** Where to go back after entering: only paths of this same address. */
export function destinoSeguro(ir: string | null) {
  const d = String(ir || '/')
  // The browser strips TAB, CR and LF from inside the URL: "/\t/evil" would become "//evil". Any control character or space is refused.
  return d.startsWith('/') && !d.startsWith('//') && !d.includes('\\') && !/[\u0000- \u007f]/.test(d) ? d : '/'
}

/** Window keys: keeps only the digest, in the user's file (permission 600). */
export function criarJanelas(arquivo: string | null | undefined) {
  let lista: string[] = []
  try {
    if (arquivo && existsSync(arquivo)) lista = (JSON.parse(readFileSync(arquivo, 'utf8')) as { janelas?: string[] }).janelas?.filter((x) => /^[0-9a-f]{64}$/.test(x)) || []
  } catch {
    lista = []
  }
  const gravar = () => {
    if (!arquivo) return
    try {
      mkdirSync(dirname(arquivo), { recursive: true, mode: 0o700 })
      writeText(arquivo, JSON.stringify({ janelas: lista }) + '\n', { mode: 0o600 })
    } catch {
      // without saving: the key is valid until the agent restarts
    }
  }
  return {
    nova(): string {
      const chave = randomBytes(32).toString('base64url')
      lista = [resumo(chave), ...lista].slice(0, MAX_JANELAS)
      gravar()
      return chave
    },
    vale: (chave: unknown) => typeof chave === 'string' && chave.length >= 32 && chave.length < 100 && lista.includes(resumo(chave)),
  }
}

function cabecalhosBase(res: ServerResponse) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  // The YouTube player refuses to play without a referrer (error 153). Only the origin (http://127.0.0.1:port) leaves the
  // computer, and only on requests to other sites; never the path nor the parameters.
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
}

function json(res: ServerResponse, status: number, corpo: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(corpo))
}

function pagina(res: ServerResponse, status: number, titulo: string, texto: string) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': CSP })
  res.end(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titulo}</title><body style="font:16px/1.6 system-ui,sans-serif;max-width:560px;margin:15vh auto;padding:0 20px;color:#17191c;background:#f3f3f0"><h1 style="font-size:22px">${titulo}</h1><p>${texto}</p></body></html>`)
}

function lerCorpo(req: IncomingMessage): Promise<string> {
  return new Promise((ok, falha) => {
    let tamanho = 0
    let grande = false
    const partes: Buffer[] = []
    req.on('data', (p: Buffer) => {
      tamanho += p.length
      if (grande) return
      if (tamanho > MAX_CORPO) {
        // Does not drop the socket: the rest of the body is read and thrown away, so the 413 reaches the client.
        grande = true
        partes.length = 0
        falha(new Error('grande'))
        return
      }
      partes.push(p)
    })
    req.on('end', () => (grande ? undefined : ok(Buffer.concat(partes).toString('utf8'))))
    req.on('error', falha)
  })
}

export function criarServidor(o: ServidorOpcoes) {
  let servidor: Server | null = null
  let porta = o.porta
  let ultimaJanela = 0
  const entradas = new Map<string, number>()
  /** Single-use codes that the window exchanges for its key (they come in the # after entering). */
  const reivindicacoes = new Map<string, number>()
  const janelas = criarJanelas(o.arquivoJanelas)
  const cookie = valorDoCookie(o.token)

  /** Single-use entry code (valid for 2 minutes): it is the one that goes in the URL that opens the window. */
  function novoCodigoDeEntrada() {
    const agora = Date.now()
    for (const [c, ate] of entradas) if (ate < agora) entradas.delete(c)
    const codigo = randomBytes(24).toString('base64url')
    entradas.set(codigo, agora + VALIDADE_ENTRADA)
    return codigo
  }

  function usarCodigoDeEntrada(codigo: string | null) {
    if (!codigo) return false
    const ate = entradas.get(codigo)
    entradas.delete(codigo)
    return !!ate && ate >= Date.now()
  }
  const hosts = () => new Set([`127.0.0.1:${porta}`, `localhost:${porta}`])
  const origens = () => new Set([`http://127.0.0.1:${porta}`, `http://localhost:${porta}`])

  /** The terminal and the MCP connector (secret code in Authorization). */
  const doTerminal = (req: IncomingMessage) => mesmoCodigo(/^Bearer\s+(\S+)$/i.exec(String(req.headers.authorization || ''))?.[1], o.token)
  /** The window (the cookie, which is not the secret code) or the terminal. */
  const autenticado = (req: IncomingMessage) => doTerminal(req) || (mesmoCodigo(lerCookie(req.headers.cookie, nomeDoCookie(porta)), cookie) && daPropriaJanela(req))
  /**
   * A cookie has no port scope: another local server, on another port, also receives it. It only counts if the request says it comes
   * from the window itself (Origin of this address or Sec-Fetch-Site: same-origin). Whoever only replays the cookie without that is refused.
   */
  const daPropriaJanela = (req: IncomingMessage) => {
    const origem = req.headers.origin
    return (!!origem && origens().has(origem)) || req.headers['sec-fetch-site'] === 'same-origin'
  }
  /** Only a window opened through the entry path has the key. The cookie alone is never enough. */
  const comChaveDaJanela = (req: IncomingMessage) => janelas.vale(req.headers[CABECALHO_JANELA])

  function novaReivindicacao() {
    const agora = Date.now()
    for (const [c, ate] of reivindicacoes) if (ate < agora) reivindicacoes.delete(c)
    const codigo = randomBytes(24).toString('base64url')
    reivindicacoes.set(codigo, agora + VALIDADE_ENTRADA)
    return codigo
  }

  /** The API only accepts the window itself (same origin) or a non-browser caller (no Origin), always with the code. */
  function origemOk(req: IncomingMessage) {
    const origem = req.headers.origin
    if (origem && !origens().has(origem)) return false
    const site = req.headers['sec-fetch-site']
    return !site || site === 'same-origin' || site === 'none'
  }

  function servirArquivo(req: IncomingMessage, res: ServerResponse, caminho: string) {
    if (!o.uiDir) return pagina(res, 404, 'Specialist Agent', 'A janela do gerenciador não veio neste pacote.')
    const raiz = resolve(o.uiDir)
    let rel: string
    try {
      rel = decodeURIComponent(caminho)
    } catch {
      return json(res, 400, { erro: 'caminho' })
    }
    if (rel.includes('\0')) return json(res, 400, { erro: 'caminho' })
    let arquivo = resolve(raiz, '.' + normalize('/' + rel))
    if (arquivo !== raiz && !arquivo.startsWith(raiz + sep)) return json(res, 403, { erro: 'caminho' })
    const ehArquivo = (p: string) => {
      try {
        return statSync(p).isFile()
      } catch {
        return false
      }
    }
    if (!ehArquivo(arquivo)) {
      // Window page (routes without an extension) falls back to index.html.
      if (extname(rel)) return json(res, 404, { erro: 'nao-achei' })
      arquivo = join(raiz, 'index.html')
      if (!existsSync(arquivo)) return pagina(res, 404, 'Specialist Agent', 'A janela do gerenciador não veio neste pacote.')
    }
    const ext = extname(arquivo).toLowerCase()
    const cache = rel.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'
    const cab: Record<string, string> = { 'Content-Type': TIPOS[ext] || 'application/octet-stream', 'Cache-Control': cache }
    if (ext === '.html') cab['Content-Security-Policy'] = CSP
    if (rel === '/sw.js') cab['Service-Worker-Allowed'] = '/'
    res.writeHead(200, cab)
    if (req.method === 'HEAD') return res.end()
    createReadStream(arquivo).on('error', () => res.destroy()).pipe(res)
  }

  async function api(req: IncomingMessage, res: ServerResponse, caminho: string) {
    if (!origemOk(req)) return json(res, 403, { erro: 'origem' })
    if (!autenticado(req)) return json(res, 401, { erro: 'sem-sessao' })
    if (caminho === '/api/eventos' && req.method === 'GET') return o.eventos.conectar(res, o.versao)
    // The window checks whether the session is still valid (the 401 above already responds when it is not).
    if (caminho === '/api/sessao' && req.method === 'GET') return json(res, 200, { ok: true })
    if (req.method !== 'POST') return json(res, 405, { erro: 'metodo' })
    if (!/^application\/json\b/i.test(String(req.headers['content-type'] || ''))) return json(res, 415, { erro: 'tipo' })
    let corpo: unknown
    try {
      corpo = JSON.parse((await lerCorpo(req)) || 'null')
    } catch (e) {
      return json(res, textoErro(e) === 'grande' ? 413 : 400, { erro: 'corpo' })
    }
    const m = /^\/api\/chamar\/([A-Za-z]+)$/.exec(caminho)
    if (m) {
      const metodo = m[1]!
      if (!o.metodos.has(metodo)) return json(res, 404, { erro: 'metodo' })
      const args = Array.isArray(corpo) ? corpo : []
      const idiomas = String(req.headers['accept-language'] || '')
        .split(',')
        .map((s) => s.split(';')[0]!.trim())
        .filter(Boolean)
      try {
        const valor = await o.chamar(metodo, args, { idiomas, confirmado: comChaveDaJanela(req) })
        return json(res, 200, { ok: true, valor: valor === undefined ? null : valor })
      } catch (e) {
        // A change without the window key: the request became pending for the real window to confirm.
        // "guardado" says whether the request really was stored (the window only promises that when it is true).
        if (textoErro(e) === 'confirmar') return json(res, 403, { ok: false, erro: 'confirmar', guardado: (e as { guardado?: unknown }).guardado === true })
        // An advanced-use plan without the read-the-warnings check: nothing was created.
        if (textoErro(e) === 'avisos') return json(res, 400, { ok: false, erro: 'avisos' })
        // An invalid argument is the caller's error, not the agent's.
        if (e instanceof Error && e.name === 'ErroArgumento') {
          o.log.aviso('argumento recusado', { metodo, erro: textoErro(e) })
          return json(res, 400, { ok: false, erro: 'argumento' })
        }
        // The cause stays in the log; the caller only receives a generic warning (the message may have user paths).
        o.log.erro('chamada falhou', { metodo, erro: textoErroSemCaminho(e), codigo: (e as NodeJS.ErrnoException)?.code })
        return json(res, 500, { ok: false, erro: 'interno' })
      }
    }
    // The window exchanges the code that came in the URL # for its key (only once, within 2 minutes).
    if (caminho === '/api/janela') {
      const codigo = (corpo as { codigo?: unknown })?.codigo
      const ate = typeof codigo === 'string' ? reivindicacoes.get(codigo) : undefined
      if (typeof codigo === 'string') reivindicacoes.delete(codigo)
      if (!ate || ate < Date.now()) return json(res, 403, { erro: 'janela' })
      return json(res, 200, { janela: janelas.nova() })
    }
    // A window without a key: the agent opens another one through the entry path, where the user confirms.
    // One window at a time: consecutive requests (from a tab without a key, or from whoever only has the cookie) merge into the one that just opened.
    if (caminho === '/api/nova-janela') {
      const agora = Date.now()
      if (agora - ultimaJanela >= INTERVALO_NOVA_JANELA) {
        ultimaJanela = agora
        o.aoPedirJanela?.()
      }
      return json(res, 200, { ok: true })
    }
    if (caminho === '/api/pedido') {
      const ids = (corpo as { ids?: unknown })?.ids
      if (!Array.isArray(ids) || !ids.length || ids.length > 200 || !ids.every((i) => typeof i === 'string' && i.length < 120)) return json(res, 400, { erro: 'ids' })
      o.aoPedido?.(ids as string[])
      return json(res, 200, { ok: true })
    }
    // Opening a new window and shutting down: only the terminal (the secret code), never the cookie.
    if (caminho === '/api/entrada' || caminho === '/api/desligar') {
      if (!doTerminal(req)) return json(res, 403, { erro: 'terminal' })
    }
    if (caminho === '/api/entrada') return json(res, 200, { codigo: novoCodigoDeEntrada() })
    if (caminho === '/api/desligar') {
      json(res, 200, { ok: true })
      setTimeout(() => o.aoDesligar?.(), 50)
      return
    }
    return json(res, 404, { erro: 'nao-achei' })
  }

  async function atender(req: IncomingMessage, res: ServerResponse) {
    cabecalhosBase(res)
    if (!hosts().has(String(req.headers.host || '').toLowerCase())) return json(res, 421, { erro: 'host' })
    const url = new URL(req.url || '/', `http://127.0.0.1:${porta}`)
    const caminho = url.pathname
    if (caminho === '/saude') return json(res, 200, { app: 'specialist-agent', versao: o.versao, pid: process.pid })
    if (caminho === '/entrar') {
      if (!usarCodigoDeEntrada(url.searchParams.get('c'))) {
        o.log.aviso('entrada recusada')
        return pagina(res, 403, 'Specialist Agent', 'Abra o Specialist Agent pelo atalho do computador ou rode <code>specialist-agent abrir</code> no terminal.')
      }
      res.setHeader('Set-Cookie', `${nomeDoCookie(porta)}=${encodeURIComponent(cookie)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000`)
      // The code that becomes the window key goes in the #: it stays only in the browser, never in a request nor in the cookie.
      const destino = destinoSeguro(url.searchParams.get('ir')).split('#')[0]
      res.writeHead(302, { Location: `${destino}#sa-janela=${novaReivindicacao()}`, 'Cache-Control': 'no-store' })
      return res.end()
    }
    if (caminho.startsWith('/api/')) return api(req, res, caminho)
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { erro: 'metodo' })
    return servirArquivo(req, res, caminho)
  }

  return {
    get porta() {
      return porta
    },
    novoCodigoDeEntrada,
    iniciar(): Promise<number> {
      // Port taken (another user, another program): tries the next ones in the range. Port 0 (any free one) does not need to.
      const tentar = (pedida: number): Promise<number> =>
        new Promise((ok, falha) => {
          const s = createServer((req, res) => {
            atender(req, res).catch((e) => {
              o.log.erro('pedido falhou', { erro: textoErro(e) })
              if (!res.headersSent) json(res, 500, { erro: 'interno' })
              else res.destroy()
            })
          })
          s.keepAliveTimeout = 5000
          s.once('error', falha)
          s.listen(pedida, '127.0.0.1', () => {
            s.off('error', falha)
            const a = s.address()
            porta = typeof a === 'object' && a ? a.port : pedida
            servidor = s
            ok(porta)
          })
        })
      return (async () => {
        const ultima = o.porta === 0 ? 0 : o.porta + FAIXA_DE_PORTAS - 1
        for (let p = o.porta; ; p++) {
          try {
            return await tentar(p)
          } catch (e) {
            const codigo = (e as NodeJS.ErrnoException)?.code
            // On Windows, a port in a reserved range (Hyper-V, WSL, Docker) or held by another program gives EACCES, not EADDRINUSE.
            const passa = codigo === 'EADDRINUSE' || (codigo === 'EACCES' && process.platform === 'win32')
            if (!passa || p >= ultima) throw e
            o.log.aviso('porta ocupada, tentando a seguinte', { porta: p, codigo })
          }
        }
      })()
    },
    parar(): Promise<void> {
      o.eventos.fechar()
      return new Promise((ok) => {
        if (!servidor) return ok()
        servidor.close(() => ok())
        servidor.closeAllConnections?.()
        servidor = null
      })
    },
  }
}
