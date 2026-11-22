// O servidor do agente, só em 127.0.0.1. Serve a janela do gerenciador e a API dela.
//
// Segurança:
// - escuta só no próprio computador (127.0.0.1), nunca na rede;
// - confere o Host (contra DNS rebinding) e a Origin (outros sites não chamam a API);
// - a API pede o código secreto criado na instalação, num cookie HttpOnly e SameSite=Strict
//   (a janela) ou no cabeçalho Authorization (o terminal e o conector MCP, que leem o arquivo do usuário);
// - o código secreto nunca vai numa URL: para abrir a janela, o terminal pede um código de entrada
//   de uso único, que vale 2 minutos (a URL aparece na lista de processos do sistema);
// - a janela não pode ser posta dentro de outro site (frame-ancestors 'none') e só carrega o que veio com ela;
// - o cookie da janela não é o código secreto, e mudar o que está instalado pede a chave da janela: um valor que só
//   a janela aberta pelo atalho (ou pelo terminal) recebe, num # da URL, e que o navegador nunca manda sozinho.
//   Quem só tem o cookie lê o estado e faz pedidos, mas nada roda sem a confirmação numa janela de verdade.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { chmodSync, createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { ORIGENS_PLAYER } from '@specialist-agent/core/midia'
import { type IncomingMessage, type Server, type ServerResponse, createServer } from 'node:http'
import { dirname, extname, join, normalize, resolve, sep } from 'node:path'
import type { Eventos } from './eventos.ts'
import { type Log, textoErro, textoErroSemCaminho } from './log.ts'

export const PORTA_PADRAO = 47821
/** Quantas portas seguidas o agente tenta a partir da pedida, se a primeira estiver ocupada (outro usuário, outro programa). */
export const FAIXA_DE_PORTAS = 10
export const COOKIE = 'sa_sessao'
/** O cookie leva a porta no nome: dois agentes no mesmo navegador (portas diferentes) não pisam no cookie um do outro. */
export const nomeDoCookie = (porta: number) => `${COOKIE}_${porta}`
/** Janela mínima entre duas janelas novas pedidas por /api/nova-janela. */
const INTERVALO_NOVA_JANELA = 15e3
/** Cabeçalho com a chave da janela: sem ele, nada que muda o computador roda. */
export const CABECALHO_JANELA = 'x-sa-janela'
const MAX_CORPO = 1024 * 1024
const VALIDADE_ENTRADA = 120e3
/** Quantas chaves de janela ficam valendo (as mais novas). */
const MAX_JANELAS = 20

/** O valor do cookie da janela: derivado do código secreto, nunca o próprio código (que serve no Authorization). */
export const valorDoCookie = (token: string) => createHmac('sha256', token).update('sa-cookie-janela').digest('base64url')
const resumo = (s: string) => createHash('sha256').update(s).digest('hex')

/** O site: as imagens e os clipes da prévia de cada item e pack vêm de lá. */
export const ORIGEM_SITE = 'https://specialistagent.com.br'

export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: https://*.googleusercontent.com ${ORIGEM_SITE}`,
  `media-src 'self' ${ORIGEM_SITE}`,
  // Vídeos de criadores: só o player oficial, carregado depois do clique.
  `frame-src ${ORIGENS_PLAYER.join(' ')}`,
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
  /** A chamada veio de uma janela aberta pelo atalho ou pelo terminal (com a chave da janela). */
  confirmado: boolean
}

export interface ServidorOpcoes {
  porta: number
  token: string
  versao: string
  /** Pasta com a janela já gerada (index.html e assets). */
  uiDir: string | null
  metodos: ReadonlySet<string>
  chamar: (metodo: string, args: unknown[], ctx: ContextoChamada) => Promise<unknown>
  eventos: Eventos
  log: Log
  /** Pedido de instalação vindo do terminal ou do conector MCP. */
  aoPedido?: (ids: string[]) => void
  aoDesligar?: () => void
  /** Onde guardar o resumo (sha256) das chaves de janela, para valerem depois de reiniciar. Sem ele, só na memória. */
  arquivoJanelas?: string | null
  /** Uma janela sem chave pediu para confirmar: o agente abre outra pelo caminho de entrada. */
  aoPedirJanela?: () => void
}

/** Comparação em tempo constante (não dá pista do código pelo tempo de resposta). */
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
        // % malformado: o mesmo que cookie ausente (a janela entra de novo pelo /entrar)
        return null
      }
    }
  }
  return null
}

/** Para onde voltar depois de entrar: só caminhos deste mesmo endereço. */
export function destinoSeguro(ir: string | null) {
  const d = String(ir || '/')
  // O navegador tira TAB, CR e LF de dentro da URL: "/\t/evil" viraria "//evil". Qualquer controle ou espaço recusa.
  return d.startsWith('/') && !d.startsWith('//') && !d.includes('\\') && !/[\u0000- \u007f]/.test(d) ? d : '/'
}

/** Chaves de janela: guarda só o resumo, no arquivo do usuário (permissão 600). */
function criarJanelas(arquivo: string | null | undefined) {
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
      writeFileSync(arquivo, JSON.stringify({ janelas: lista }) + '\n', { mode: 0o600 })
      chmodSync(arquivo, 0o600)
    } catch {
      // sem gravar: a chave vale até o agente reiniciar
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
  // O player do YouTube recusa tocar sem referência (erro 153). Só a origem (http://127.0.0.1:porta) sai do
  // computador, e só em pedidos para outros sites; nunca o caminho nem os parâmetros.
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
        // Não derruba o socket: o resto do corpo é lido e jogado fora, para o 413 chegar ao cliente.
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
  /** Códigos de uso único que a janela troca pela chave dela (vêm no # depois de entrar). */
  const reivindicacoes = new Map<string, number>()
  const janelas = criarJanelas(o.arquivoJanelas)
  const cookie = valorDoCookie(o.token)

  /** Código de entrada de uso único (vale 2 minutos): é ele que vai na URL que abre a janela. */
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

  /** O terminal e o conector MCP (código secreto no Authorization). */
  const doTerminal = (req: IncomingMessage) => mesmoCodigo(/^Bearer\s+(\S+)$/i.exec(String(req.headers.authorization || ''))?.[1], o.token)
  /** A janela (o cookie, que não é o código secreto) ou o terminal. */
  const autenticado = (req: IncomingMessage) => doTerminal(req) || (mesmoCodigo(lerCookie(req.headers.cookie, nomeDoCookie(porta)), cookie) && daPropriaJanela(req))
  /**
   * Cookie não tem escopo de porta: outro servidor local, em outra porta, também o recebe. Só vale se o pedido se diz
   * da própria janela (Origin deste endereço ou Sec-Fetch-Site: same-origin). Quem só repete o cookie sem isso é recusado.
   */
  const daPropriaJanela = (req: IncomingMessage) => {
    const origem = req.headers.origin
    return (!!origem && origens().has(origem)) || req.headers['sec-fetch-site'] === 'same-origin'
  }
  /** Só uma janela aberta pelo caminho de entrada tem a chave. O cookie sozinho nunca basta. */
  const comChaveDaJanela = (req: IncomingMessage) => janelas.vale(req.headers[CABECALHO_JANELA])

  function novaReivindicacao() {
    const agora = Date.now()
    for (const [c, ate] of reivindicacoes) if (ate < agora) reivindicacoes.delete(c)
    const codigo = randomBytes(24).toString('base64url')
    reivindicacoes.set(codigo, agora + VALIDADE_ENTRADA)
    return codigo
  }

  /** A API só aceita a própria janela (mesma origem) ou quem não é navegador (sem Origin), sempre com o código. */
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
      // Página da janela (rotas sem extensão) volta para o index.html.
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
    // A janela confere se a sessão ainda vale (o 401 acima já responde quando não vale).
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
        // Mudança sem a chave da janela: o pedido ficou pendente para a janela de verdade confirmar.
        // "guardado" diz se o pedido ficou mesmo guardado (a janela só promete isso quando é verdade).
        if (textoErro(e) === 'confirmar') return json(res, 403, { ok: false, erro: 'confirmar', guardado: (e as { guardado?: unknown }).guardado === true })
        // Plano de uso avançado sem a marca "li os avisos": nada foi criado.
        if (textoErro(e) === 'avisos') return json(res, 400, { ok: false, erro: 'avisos' })
        // Argumento inválido é erro de quem chamou, não do agente.
        if (e instanceof Error && e.name === 'ErroArgumento') {
          o.log.aviso('argumento recusado', { metodo, erro: textoErro(e) })
          return json(res, 400, { ok: false, erro: 'argumento' })
        }
        // A causa fica no registro; quem chamou recebe só um aviso genérico (a mensagem pode ter caminhos do usuário).
        o.log.erro('chamada falhou', { metodo, erro: textoErroSemCaminho(e), codigo: (e as NodeJS.ErrnoException)?.code })
        return json(res, 500, { ok: false, erro: 'interno' })
      }
    }
    // A janela troca o código que veio no # da URL pela chave dela (uma vez só, em até 2 minutos).
    if (caminho === '/api/janela') {
      const codigo = (corpo as { codigo?: unknown })?.codigo
      const ate = typeof codigo === 'string' ? reivindicacoes.get(codigo) : undefined
      if (typeof codigo === 'string') reivindicacoes.delete(codigo)
      if (!ate || ate < Date.now()) return json(res, 403, { erro: 'janela' })
      return json(res, 200, { janela: janelas.nova() })
    }
    // Janela sem chave: o agente abre outra pelo caminho de entrada, onde a pessoa confirma.
    // Uma janela por vez: pedidos seguidos (de uma aba sem chave, ou de quem só tem o cookie) se juntam na que acabou de abrir.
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
    // Abrir uma janela nova e desligar: só o terminal (o código secreto), nunca o cookie.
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
        return pagina(res, 403, 'Specialist Agent', 'Abra o Specialist Agent pelo atalho do computador ou rode <code>specialist-gerenciador abrir</code> no terminal.')
      }
      res.setHeader('Set-Cookie', `${nomeDoCookie(porta)}=${encodeURIComponent(cookie)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000`)
      // O código que vira a chave da janela vai no #: fica só no navegador, nunca num pedido nem no cookie.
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
      // Porta ocupada (outro usuário, outro programa): tenta as seguintes da faixa. A porta 0 (qualquer livre) não precisa.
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
            // No Windows, porta em faixa reservada (Hyper-V, WSL, Docker) ou presa por outro programa dá EACCES, não EADDRINUSE.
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
