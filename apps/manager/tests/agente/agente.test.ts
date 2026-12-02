// The local agent: server only on 127.0.0.1 with Host, Origin and secret code, package, update and what it asks of the system.
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { request } from 'node:http'
import { type Server as NetServer, createServer as createNetServer } from 'node:net'
import { gzipSync } from 'node:zlib'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { MAX_PACOTE, atualizarCarregador, confirmarVersao, criarAtualizacao, lerFeedAgente, limparVersoes, versaoAtual, versaoRuim } from '../../src/agente/atualizacao'
import { createSettings } from '../../src/agente/store'
import { GERACAO_DO_TOKEN, arquivoDaTrava, donoDaTrava, garantirToken, gravarEstado, lerEstado, limparProcesso, pegarTrava, soltarTrava } from '../../src/agente/estado'
import { criarEventos } from '../../src/agente/eventos'
import { criarLog } from '../../src/agente/log'
import { caminhoSeguro, extrairTgz, sha256, urlDoPacote } from '../../src/agente/pacote'
import { ajustesValidos, alvoValido } from '../../src/agente/rpc'
import { COOKIE, CSP, FAIXA_DE_PORTAS, criarServidor, destinoSeguro, lerCookie, mesmoCodigo, nomeDoCookie, valorDoCookie } from '../../src/agente/servidor'
import { criarSistema, navegadoresApp, padraoWindows, psCodificado, psTexto, urlPermitida } from '../../src/agente/sistema'
import type { AppUpdateState } from '../../src/shared/types'

const tmp = (p = 'sa-agente-') => mkdtempSync(join(tmpdir(), p))
const semLog = criarLog({ dir: null })

/** .tgz in npm format, to test without depending on the system's tar. */
function criarTgz(arquivos: Record<string, string>): Buffer {
  const blocos: Buffer[] = []
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const corpo = Buffer.from(conteudo)
    const cab = Buffer.alloc(512)
    cab.write(nome, 0, 100)
    cab.write('0000644\0', 100)
    cab.write('0000000\0', 108)
    cab.write('0000000\0', 116)
    cab.write(corpo.length.toString(8).padStart(11, '0') + '\0', 124)
    cab.write('00000000000\0', 136)
    cab.write('        ', 148)
    cab.write('0', 156)
    cab.write('ustar\0', 257)
    cab.write('00', 263)
    let soma = 0
    for (const b of cab) soma += b
    cab.write(soma.toString(8).padStart(6, '0') + '\0 ', 148)
    blocos.push(cab, corpo, Buffer.alloc((512 - (corpo.length % 512)) % 512))
  }
  blocos.push(Buffer.alloc(1024))
  return gzipSync(Buffer.concat(blocos))
}

/**
 * Request as the browser makes it: the window cookie carries the port in its name and the request says it comes from the window itself
 * (sec-fetch-site). With `puro`, it goes exactly as written (to test whoever replays the cookie outside the browser).
 */
function pedir(porta: number, caminho: string, o: { metodo?: string; cabecalhos?: Record<string, string>; corpo?: string; puro?: boolean } = {}): Promise<{ status: number; cabecalhos: Record<string, string | string[] | undefined>; corpo: string }> {
  const cabecalhos = { ...o.cabecalhos }
  if (cabecalhos.cookie && !o.puro) {
    cabecalhos.cookie = cabecalhos.cookie.replace(/(^|; )sa_sessao=/g, `$1${nomeDoCookie(porta)}=`)
    cabecalhos['sec-fetch-site'] ??= 'same-origin'
  }
  return new Promise((ok, falha) => {
    const req = request({ host: '127.0.0.1', port: porta, path: caminho, method: o.metodo || 'GET', headers: { host: `127.0.0.1:${porta}`, ...cabecalhos } }, (res) => {
      let corpo = ''
      res.on('data', (p) => (corpo += p))
      res.on('end', () => ok({ status: res.statusCode || 0, cabecalhos: res.headers, corpo }))
    })
    req.on('error', falha)
    if (o.corpo) req.write(o.corpo)
    req.end()
  })
}

describe('servidor do agente', () => {
  const token = 'x'.repeat(43)
  // The secret sits in the folder above the window: it is what a "../" would try to read.
  const base = tmp('sa-ui-')
  const ui = join(base, 'interface')
  mkdirSync(join(ui, 'assets'), { recursive: true })
  writeFileSync(join(ui, 'index.html'), '<!doctype html><title>janela</title>')
  writeFileSync(join(ui, 'assets', 'app-123.js'), 'console.log(1)')
  writeFileSync(join(base, 'segredo.txt'), 'não pode sair')
  const eventos = criarEventos()
  const chamadas: unknown[][] = []
  const pedidos: string[][] = []
  const servidor = criarServidor({
    porta: 0,
    token,
    versao: '9.9.9',
    uiDir: ui,
    metodos: new Set(['boot', 'plan']),
    chamar: async (metodo, args, ctx) => (chamadas.push([metodo, args, ctx.idiomas]), { metodo }),
    eventos,
    log: semLog,
    aoPedido: (ids) => pedidos.push(ids),
  })
  let porta = 0
  const sessao = `${COOKIE}=${valorDoCookie(token)}`
  const json = { 'content-type': 'application/json' }
  beforeAll(async () => {
    porta = await servidor.iniciar()
  })
  afterAll(() => servidor.parar())

  test('responde só no próprio endereço (Host) e diz quem é em /saude', async () => {
    const r = await pedir(porta, '/saude')
    expect(r.status).toBe(200)
    expect(JSON.parse(r.corpo)).toMatchObject({ app: 'specialist-agent', versao: '9.9.9' })
    expect((await pedir(porta, '/saude', { cabecalhos: { host: 'evil.example' } })).status).toBe(421)
    expect((await pedir(porta, '/', { cabecalhos: { host: `attacker.test:${porta}` } })).status).toBe(421)
  })

  test('entrar: código de uso único (nunca o código secreto na URL), cookie HttpOnly SameSite=Strict e volta só para este endereço', async () => {
    const pedirCodigo = async () => JSON.parse((await pedir(porta, '/api/entrada', { metodo: 'POST', cabecalhos: { ...json, authorization: `Bearer ${token}` }, corpo: '{}' })).corpo).codigo as string
    const codigo = await pedirCodigo()
    expect(codigo).toMatch(/^[A-Za-z0-9_-]{32}$/)
    const r = await pedir(porta, `/entrar?c=${codigo}&ir=${encodeURIComponent('/?instalar=a')}`)
    expect(r.status).toBe(302)
    expect(r.cabecalhos.location).toMatch(/^\/\?instalar=a#sa-janela=[\w-]{32}$/)
    expect(String(r.cabecalhos['set-cookie'])).toMatch(/HttpOnly; SameSite=Strict; Path=\//)
    expect(String(r.cabecalhos['set-cookie'])).not.toContain(token)
    expect((await pedir(porta, `/entrar?c=${codigo}`)).status).toBe(403)
    expect((await pedir(porta, `/entrar?c=${servidor.novoCodigoDeEntrada()}&ir=//evil.example`)).cabecalhos.location).toMatch(/^\/#sa-janela=/)
    expect((await pedir(porta, `/entrar?t=${token}`)).status).toBe(403)
    expect((await pedir(porta, '/api/entrada', { metodo: 'POST', cabecalhos: json, corpo: '{}' })).status).toBe(401)
  })

  test('a API pede o código e recusa outros sites', async () => {
    const corpo = JSON.stringify([['superpowers']])
    expect((await pedir(porta, '/api/chamar/plan', { metodo: 'POST', cabecalhos: json, corpo })).status).toBe(401)
    expect((await pedir(porta, '/api/chamar/plan', { metodo: 'POST', cabecalhos: { ...json, cookie: sessao, origin: 'https://evil.example' }, corpo })).status).toBe(403)
    expect((await pedir(porta, '/api/chamar/plan', { metodo: 'POST', cabecalhos: { ...json, cookie: sessao, 'sec-fetch-site': 'cross-site' }, corpo })).status).toBe(403)
    expect((await pedir(porta, '/api/chamar/plan', { metodo: 'POST', cabecalhos: { cookie: sessao }, corpo })).status).toBe(415)
    const ok = await pedir(porta, '/api/chamar/plan', { metodo: 'POST', cabecalhos: { ...json, cookie: sessao, origin: `http://127.0.0.1:${porta}`, 'accept-language': 'pt-BR,pt;q=0.9' }, corpo })
    expect(ok.status).toBe(200)
    expect(JSON.parse(ok.corpo)).toEqual({ ok: true, valor: { metodo: 'plan' } })
    expect(chamadas.at(-1)).toEqual(['plan', [['superpowers']], ['pt-BR', 'pt']])
    expect((await pedir(porta, '/api/chamar/apagarTudo', { metodo: 'POST', cabecalhos: { ...json, cookie: sessao }, corpo })).status).toBe(404)
  })

  test('o terminal e o conector MCP usam o código no Authorization', async () => {
    const r = await pedir(porta, '/api/pedido', { metodo: 'POST', cabecalhos: { ...json, authorization: `Bearer ${token}` }, corpo: JSON.stringify({ ids: ['context7'] }) })
    expect(r.status).toBe(200)
    expect(pedidos.at(-1)).toEqual(['context7'])
    expect((await pedir(porta, '/api/pedido', { metodo: 'POST', cabecalhos: { ...json, authorization: 'Bearer errado' }, corpo: '{"ids":["a"]}' })).status).toBe(401)
  })

  test('a janela vem com CSP sem frames de fora, e nada sai da pasta dela', async () => {
    const r = await pedir(porta, '/instalados')
    expect(r.status).toBe(200)
    expect(r.corpo).toContain('janela')
    expect(r.cabecalhos['content-security-policy']).toBe(CSP)
    expect(CSP).toContain("frame-ancestors 'none'")
    expect(r.cabecalhos['x-frame-options']).toBe('DENY')
    expect((await pedir(porta, '/assets/app-123.js')).cabecalhos['cache-control']).toContain('immutable')
    for (const c of ['/../segredo.txt', '/%2e%2e/segredo.txt', '/assets/../../segredo.txt', '/assets/%2e%2e%2f%2e%2e%2fsegredo.txt', '/..%5csegredo.txt']) {
      const x = await pedir(porta, c)
      expect(x.corpo).not.toContain('não pode sair')
    }
    expect((await pedir(porta, '/nao-existe.js')).status).toBe(404)
  })

  test('eventos chegam por SSE para quem tem a sessão', async () => {
    const recebido = await new Promise<string>((ok) => {
      const req = request({ host: '127.0.0.1', port: porta, path: '/api/eventos', headers: { host: `127.0.0.1:${porta}`, cookie: `${nomeDoCookie(porta)}=${valorDoCookie(token)}`, 'sec-fetch-site': 'same-origin' } }, (res) => {
        let t = ''
        res.on('data', (p) => {
          t += p
          if (t.includes('event: job')) {
            req.destroy()
            ok(t)
          }
        })
        setTimeout(() => eventos.emitir('job', { id: 'j1' } as never), 50)
      })
      req.end()
    })
    expect(recebido).toContain('event: pronto')
    expect(recebido).toContain('"versao":"9.9.9"')
    expect(recebido).toContain('data: {"id":"j1"}')
  })

  test('peças do servidor', () => {
    expect(mesmoCodigo('abc', 'abc')).toBe(true)
    expect(mesmoCodigo('abd', 'abc')).toBe(false)
    expect(mesmoCodigo(null, 'abc')).toBe(false)
    expect(lerCookie(`a=1; ${COOKIE}=xyz; b=2`, COOKIE)).toBe('xyz')
    // A cookie with a malformed % counts as missing (R12).
    expect(lerCookie(`${COOKIE}=%E0%A4%A`, COOKIE)).toBeNull()
    expect(lerCookie(`a=%; ${COOKIE}=ok`, COOKIE)).toBe('ok')
    expect(destinoSeguro('/\\evil')).toBe('/')
    expect(destinoSeguro('https://evil')).toBe('/')
    expect(destinoSeguro('/packs')).toBe('/packs')
    // The browser strips TAB, CR and LF from the URL: "/\t/evil.example" would become "//evil.example" (#130).
    for (const ruim of ['/\t/evil.example', '/\n/evil.example', '/\r/evil.example', '/ /evil.example', '/\u0000/x', '/\u007f/x']) expect([ruim, destinoSeguro(ruim)]).toEqual([ruim, '/'])
    expect(destinoSeguro('/?instalar=a,b')).toBe('/?instalar=a,b')
  })
})

describe('cookie malformado (R12)', () => {
  test('sa_sessao com % que o decodeURIComponent recusa dá 401 sem-sessao, nunca 500, e o log não registra falha', async () => {
    const dir = tmp('sa-log-')
    const servidor = criarServidor({ porta: 0, token: 'x'.repeat(43), versao: '9.9.9', uiDir: null, metodos: new Set(['plan']), chamar: async () => ({}), eventos: criarEventos(), log: criarLog({ dir }) })
    const porta = await servidor.iniciar()
    try {
      for (const ruim of [`${COOKIE}=%E0%A4%A`, `${COOKIE}=%`, `a=1; ${COOKIE}=%zz`]) {
        const r = await pedir(porta, '/api/chamar/plan', { metodo: 'POST', cabecalhos: { 'content-type': 'application/json', cookie: ruim }, corpo: '[]' })
        expect([ruim, r.status, JSON.parse(r.corpo).erro]).toEqual([ruim, 401, 'sem-sessao'])
      }
      // The window comes in again through /entrar, which writes the right cookie.
      const codigo = servidor.novoCodigoDeEntrada()
      const entrou = await pedir(porta, `/entrar?c=${codigo}`, { cabecalhos: { cookie: `${COOKIE}=%E0%A4%A` } })
      expect(entrou.status).toBe(302)
      expect(String(entrou.cabecalhos['set-cookie'])).toContain(nomeDoCookie(porta) + '=')
      const log = existsSync(join(dir, 'agente.log')) ? readFileSync(join(dir, 'agente.log'), 'utf8') : ''
      expect(log).not.toContain('pedido falhou')
    } finally {
      await servidor.parar()
    }
  })
})

describe('diálogo aberto não trava o agente (R9)', () => {
  test('escolher pasta e mandar para a lixeira esperam o programa do sistema, e as outras chamadas e o /saude respondem antes', async () => {
    const esperando = new Map<string, (r: { status: number | null; stdout: string }) => void>()
    let apagado = false
    const alvo = 'C:\\Users\\a\\pasta velha'
    // The fake run only ends when the test says so: like the Windows dialog open in front of the user.
    const run = (_cmd: string, args: string[]) => new Promise<{ status: number | null; stdout: string }>((fim) => esperando.set(args[0] === '-STA' ? 'pasta' : 'lixeira', fim))
    const sistema = criarSistema({ os: 'win', env: {}, home: tmp(), lixeiraPropria: tmp(), run, existe: (p) => p === alvo && !apagado, ehPasta: () => true })
    const token = 'x'.repeat(43)
    const servidor = criarServidor({
      porta: 0,
      token,
      versao: '9.9.9',
      uiDir: null,
      metodos: new Set(['pickFolder', 'trash', 'plan']),
      chamar: async (metodo) => (metodo === 'pickFolder' ? sistema.escolherPasta('C:\\base', 'Escolha') : metodo === 'trash' ? sistema.lixeira(alvo) : { ok: 1 }),
      eventos: criarEventos(),
      log: semLog,
    })
    const porta = await servidor.iniciar()
    const cab = { 'content-type': 'application/json', cookie: `${COOKIE}=${valorDoCookie(token)}` }
    try {
      const pasta = pedir(porta, '/api/chamar/pickFolder', { metodo: 'POST', cabecalhos: cab, corpo: '[]' })
      const lixo = pedir(porta, '/api/chamar/trash', { metodo: 'POST', cabecalhos: cab, corpo: '[]' })
      let respondeu = 0
      void pasta.then(() => respondeu++)
      void lixo.then(() => respondeu++)
      while (esperando.size < 2) await new Promise((r) => setTimeout(r, 5))
      // Both dialogs are open: the agent still answers.
      expect((await pedir(porta, '/saude')).status).toBe(200)
      expect((await pedir(porta, '/api/chamar/plan', { metodo: 'POST', cabecalhos: cab, corpo: '[]' })).status).toBe(200)
      expect(respondeu).toBe(0)
      // The user picks the folder and the trash finishes.
      apagado = true
      esperando.get('pasta')!({ status: 0, stdout: 'C:\\nova\r\n' })
      esperando.get('lixeira')!({ status: 0, stdout: '' })
      expect(JSON.parse((await pasta).corpo).valor).toBe('C:\\nova')
      expect(JSON.parse((await lixo).corpo).valor).toBe(true)
    } finally {
      await servidor.parar()
    }
  })
})

describe('estado do agente', () => {
  test('troca o código secreto de uma geração anterior e mantém o resto do arquivo', () => {
    const f = join(tmp(), 'agente.json')
    const antigo = 'a'.repeat(43)
    writeFileSync(f, JSON.stringify({ token: antigo, porta: 47821, versao: '3.2.0' }))
    const novo = garantirToken(f)
    expect(novo).not.toBe(antigo)
    expect(lerEstado(f)).toMatchObject({ token: novo, geracao: GERACAO_DO_TOKEN, porta: 47821, versao: '3.2.0' })
    expect(garantirToken(f)).toBe(novo)
  })

  test('código secreto de 256 bits, guardado só para o usuário', () => {
    const f = join(tmp(), 'agente.json')
    const t = garantirToken(f)
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(garantirToken(f)).toBe(t)
    if (process.platform !== 'win32') expect(statSync(f).mode & 0o777).toBe(0o600)
    gravarEstado(f, { porta: 47821, pid: 123 })
    expect(lerEstado(f)).toMatchObject({ token: t, porta: 47821, pid: 123 })
    limparProcesso(f, 999)
    expect(lerEstado(f)?.pid).toBe(123)
    limparProcesso(f, 123)
    expect(lerEstado(f)?.pid).toBeUndefined()
  })
})

describe('pacote do agente', () => {
  test('abre o .tgz do npm e recusa caminhos para fora', () => {
    const d = tmp()
    expect(extrairTgz(criarTgz({ 'package/dist/a.mjs': 'ok', 'package/package.json': '{}' }), d)).toHaveLength(2)
    expect(readFileSync(join(d, 'package', 'dist', 'a.mjs'), 'utf8')).toBe('ok')
    expect(() => extrairTgz(criarTgz({ '../fora.txt': 'x' }), tmp())).toThrow('caminho')
    expect(caminhoSeguro('/etc/passwd')).toBeNull()
    expect(caminhoSeguro('C:/Windows/x')).toBeNull()
    expect(caminhoSeguro('package/../../x')).toBeNull()
  })

  test('only downloads from this repository Releases: Howlks/specialist-gerenciador or the old name (transition)', () => {
    expect(urlDoPacote('https://github.com/HerbertJulio/specialist-agent/releases/download/v3.2.0/specialist-agent-3.2.0.tgz')).toBe(true)
    expect(urlDoPacote('https://github.com/Howlks/specialist-gerenciador/releases/download/v3.3.0/specialist-agent-3.3.0.tgz')).toBe(true)
    // Howlks/specialist-agent is another repository now: never accepted.
    expect(urlDoPacote('https://github.com/Howlks/specialist-agent/releases/download/v3.3.0/specialist-agent-3.3.0.tgz')).toBe(false)
    expect(urlDoPacote('https://github.com/HerbertJulio/specialist-gerenciador/releases/download/v3.3.0/a.tgz')).toBe(false)
    expect(urlDoPacote('https://github.com/Howlks/outro/releases/download/v3.3.0/a.tgz')).toBe(false)
    expect(urlDoPacote('https://github.com/Howlks-falso/specialist-gerenciador/releases/download/v3.3.0/a.tgz')).toBe(false)
    expect(urlDoPacote('https://github.com/howlks/specialist-gerenciador/releases/download/v3.3.0/a.tgz')).toBe(false)
    expect(urlDoPacote('http://github.com/Howlks/specialist-gerenciador/releases/download/v3.3.0/a.tgz')).toBe(false)
    expect(urlDoPacote('https://github.com/Howlks/specialist-gerenciador/releases/download/v3.3.0/extra/a.tgz')).toBe(false)
    expect(urlDoPacote('https://github.com/Howlks/specialist-gerenciador/releases/download/v3.3.0/a.zip')).toBe(false)
    // fetch turns `\` into `/` and resolves `..`: this would download from Howlks/specialist-agent.
    expect(urlDoPacote('https://github.com/Howlks/specialist-gerenciador/releases/download/..\\..\\..\\..\\Howlks\\specialist-agent\\releases\\download\\v1.0.0/specialist-agent-1.0.0.tgz')).toBe(false)
    expect(urlDoPacote('https://github.com/Howlks/specialist-gerenciador/releases/download/%2e%2e/specialist-agent-3.3.0.tgz')).toBe(false)
    expect(urlDoPacote('https://github.com/outra/coisa/releases/download/v1/a.tgz')).toBe(false)
    expect(urlDoPacote('https://evil.example/Howlks/specialist-gerenciador/releases/download/v1/a.tgz')).toBe(false)
  })
})

describe('atualização do agente', () => {
  const pacote = criarTgz({ 'package/dist/specialist-agent.mjs': 'export {}', 'package/package.json': '{"version":"3.3.0"}' })
  const url = 'https://github.com/HerbertJulio/specialist-agent/releases/download/v3.3.0/specialist-agent-3.3.0.tgz'
  const feed = (hash: string) => ({ app: { versao: '3.3.0', agente: { url, sha256: hash } } })
  const fetchFalso = (hash: string) =>
    (async (u: string) => (String(u).endsWith('app.json') ? new Response(JSON.stringify(feed(hash))) : new Response(pacote, { headers: { 'content-length': String(pacote.length) } }))) as unknown as typeof fetch

  test('lê o feed do site e descarta o que não é das Releases', () => {
    expect(lerFeedAgente(feed('a'.repeat(64)))).toEqual({ versao: '3.3.0', url, sha256: 'a'.repeat(64) })
    expect(lerFeedAgente(feed('curto'))).toBeNull()
    expect(lerFeedAgente({ app: { versao: '3.3.0', agente: { url: 'https://evil.example/x.tgz', sha256: 'a'.repeat(64) } } })).toBeNull()
  })

  test('baixa, confere o sha256, guarda ao lado e só então aponta o carregador e reinicia', async () => {
    const dir = tmp()
    const estados: AppUpdateState[] = []
    let reiniciou = 0
    const a = criarAtualizacao({ versao: '3.2.0', dir, auto: () => false, fetch: fetchFalso(sha256(pacote)), emit: (s) => estados.push(s), log: semLog, reiniciar: () => reiniciou++ })
    expect((await a.check()).status).toBe('available')
    expect((await a.download()).status).toBe('ready')
    expect(existsSync(join(dir, 'versoes', '3.3.0', 'dist', 'specialist-agent.mjs'))).toBe(true)
    expect(a.install()).toBe(true)
    expect(versaoAtual(dir)).toBe('3.3.0')
    await new Promise((r) => setTimeout(r, 400))
    expect(reiniciou).toBe(1)
  })

  test('com "atualizar sozinho" e ninguém usando, troca de versão sozinho; com janela aberta, espera', async () => {
    const dir = tmp()
    let livre = false
    let reiniciou = 0
    const a = criarAtualizacao({ versao: '3.2.0', dir, auto: () => true, podeReiniciar: () => livre, fetch: fetchFalso(sha256(pacote)), emit: () => undefined, log: semLog, reiniciar: () => reiniciou++ })
    await a.check()
    await new Promise((r) => setTimeout(r, 50))
    expect(a.get().status).toBe('ready')
    expect(versaoAtual(dir)).not.toBe('3.3.0')
    livre = true
    expect(a.talvezInstalar()).toBe(true)
    expect(versaoAtual(dir)).toBe('3.3.0')
    await new Promise((r) => setTimeout(r, 400))
    expect(reiniciou).toBe(1)
  })

  test('duas procuras ao mesmo tempo baixam o pacote uma vez só', async () => {
    const dir = tmp()
    let baixou = 0
    const devagar = (async (u: string) => {
      if (String(u).endsWith('app.json')) {
        await new Promise((r) => setTimeout(r, 30))
        return new Response(JSON.stringify(feed(sha256(pacote))))
      }
      baixou++
      await new Promise((r) => setTimeout(r, 30))
      return new Response(pacote)
    }) as unknown as typeof fetch
    const a = criarAtualizacao({ versao: '3.2.0', dir, auto: () => true, fetch: devagar, emit: () => undefined, log: semLog, reiniciar: () => undefined })
    await Promise.all([a.check(), a.check()])
    await new Promise((r) => setTimeout(r, 200))
    expect(baixou).toBe(1)
    expect(a.get().status).toBe('ready')
    expect(existsSync(join(dir, 'versoes', '3.3.0', 'dist', 'specialist-agent.mjs'))).toBe(true)
  })

  test('pacote que não confere com o sha256 não entra', async () => {
    const dir = tmp()
    const a = criarAtualizacao({ versao: '3.2.0', dir, auto: () => false, fetch: fetchFalso('b'.repeat(64)), emit: () => undefined, log: semLog, reiniciar: () => undefined })
    await a.check()
    expect((await a.download()).status).toBe('error')
    expect(existsSync(join(dir, 'versoes', '3.3.0'))).toBe(false)
    expect(a.install()).toBe(false)
  })

  test('rodando de fora da instalação, só avisa', async () => {
    const a = criarAtualizacao({ versao: '3.2.0', dir: null, auto: () => true, fetch: fetchFalso(sha256(pacote)), emit: () => undefined, log: semLog, reiniciar: () => undefined })
    expect(await a.check()).toMatchObject({ status: 'available', manual: true })
    expect((await a.download()).status).toBe('available')
  })

  const base = (dir: string | null, fetchFn: typeof fetch, extra: Partial<Parameters<typeof criarAtualizacao>[0]> = {}) =>
    criarAtualizacao({ versao: '3.2.0', dir, auto: () => false, fetch: fetchFn, emit: () => undefined, log: semLog, reiniciar: () => undefined, ...extra })

  test('procura que falha (rede, HTTP de erro, feed inválido) vira erro, não "atualizado"', async () => {
    const dir = tmp()
    const rede = (async () => {
      throw new Error('sem rede')
    }) as unknown as typeof fetch
    expect(await base(dir, rede).check()).toMatchObject({ status: 'error', falha: 'procura' })
    const http = (async () => new Response('x', { status: 503 })) as unknown as typeof fetch
    expect(await base(dir, http).check()).toMatchObject({ status: 'error', falha: 'procura' })
    const invalido = (async () => new Response('{"app":{}}')) as unknown as typeof fetch
    expect(await base(dir, invalido).check()).toMatchObject({ status: 'error', falha: 'procura' })
    // good feed with no new version is still "latest"
    expect((await criarAtualizacao({ versao: '3.3.0', dir, auto: () => false, fetch: fetchFalso(sha256(pacote)), emit: () => undefined, log: semLog, reiniciar: () => undefined }).check()).status).toBe('latest')
  })

  test('SA_NO_NET: procurar não vai à rede', async () => {
    let chamou = 0
    const f = (async () => (chamou++, new Response('{}'))) as unknown as typeof fetch
    process.env.SA_NO_NET = '1'
    try {
      await base(tmp(), f).check()
    } finally {
      delete process.env.SA_NO_NET
    }
    expect(chamou).toBe(0)
  })

  test('download com mais bytes que o teto é cortado antes do sha256', async () => {
    const dir = tmp()
    const cheio = (async (u: string) => {
      if (String(u).endsWith('app.json')) return new Response(JSON.stringify(feed(sha256(pacote))))
      let enviados = 0
      const corpo = new ReadableStream<Uint8Array>({
        pull(c) {
          enviados += 40 * 1024 * 1024
          c.enqueue(new Uint8Array(40 * 1024 * 1024))
          if (enviados > 1024 * 1024 * 1024) c.close()
        },
      })
      return new Response(corpo)
    }) as unknown as typeof fetch
    const a = base(dir, cheio)
    await a.check()
    expect(await a.download()).toMatchObject({ status: 'error', falha: 'download' })
    expect(existsSync(join(dir, 'versoes', '3.3.0'))).toBe(false)
    // content-length already above the ceiling: rejects without reading the body
    const declarado = (async (u: string) => (String(u).endsWith('app.json') ? new Response(JSON.stringify(feed(sha256(pacote)))) : new Response(pacote, { headers: { 'content-length': String(MAX_PACOTE + 1) } }))) as unknown as typeof fetch
    const b = base(dir, declarado)
    await b.check()
    expect(await b.download()).toMatchObject({ status: 'error', falha: 'download' })
  })

  test('com tarefa na fila, instalar é recusado e nada é gravado', async () => {
    const dir = tmp()
    let ocupado = true
    let reiniciou = 0
    const a = base(dir, fetchFalso(sha256(pacote)), { ocupado: () => ocupado, reiniciar: () => reiniciou++ })
    await a.check()
    await a.download()
    expect(a.install()).toBe(false)
    expect(a.get()).toMatchObject({ status: 'ready', falha: 'fila' })
    expect(versaoAtual(dir)).toBeNull()
    ocupado = false
    expect(a.install()).toBe(true)
    expect(versaoAtual(dir)).toBe('3.3.0')
    await new Promise((r) => setTimeout(r, 400))
    expect(reiniciou).toBe(1)
  })

  test('tarefa que começa nos 300 ms antes do reinício cancela a troca e restaura o atual.json', async () => {
    const dir = tmp()
    writeFileSync(join(dir, 'atual.json'), '{"versao":"3.2.0"}\n')
    let ocupado = false
    let reiniciou = 0
    const a = base(dir, fetchFalso(sha256(pacote)), { ocupado: () => ocupado, reiniciar: () => reiniciou++ })
    await a.check()
    await a.download()
    expect(a.install()).toBe(true)
    ocupado = true
    await new Promise((r) => setTimeout(r, 400))
    expect(reiniciou).toBe(0)
    expect(versaoAtual(dir)).toBe('3.2.0')
    expect(a.get().falha).toBe('fila')
  })

  test('versão que o carregador abandonou fica marcada e não é oferecida de novo', async () => {
    const dir = tmp()
    writeFileSync(join(dir, 'atual.json'), '{"versao":"3.2.0","ruins":["3.3.0"]}\n')
    const a = base(dir, fetchFalso(sha256(pacote)), { auto: () => true })
    expect((await a.check()).status).toBe('latest')
    expect(versaoRuim(dir, '3.3.0')).toBe(true)
    expect(versaoRuim(dir, '3.4.0')).toBe(false)
    // the screen does not say "you are on the newest": it warns that this version did not open here
    expect(a.get()).toMatchObject({ status: 'latest', version: '3.3.0', falha: 'ruim' })
  })

  test('a falha da fila some quando a fila esvazia', async () => {
    const dir = tmp()
    let ocupado = true
    const a = base(dir, fetchFalso(sha256(pacote)), { ocupado: () => ocupado })
    await a.check()
    await a.download()
    expect(a.install()).toBe(false)
    expect(a.get().falha).toBe('fila')
    ocupado = false
    expect(a.get().falha).toBeNull()
  })

  test('cancelar a troca sem atual.json antes deixa a versão em uso, sem prova', async () => {
    const dir = tmp()
    let ocupado = false
    const a = base(dir, fetchFalso(sha256(pacote)), { ocupado: () => ocupado })
    await a.check()
    await a.download()
    expect(a.install()).toBe(true)
    ocupado = true
    await new Promise((r) => setTimeout(r, 400))
    expect(JSON.parse(readFileSync(join(dir, 'atual.json'), 'utf8'))).toEqual({ versao: '3.2.0' })
  })

  test('o agente regrava o carregador antigo, mas só onde ele já existe', () => {
    const dir = tmp()
    expect(atualizarCarregador(dir, 'novo')).toBe(false)
    expect(existsSync(join(dir, 'iniciar.mjs'))).toBe(false)
    writeFileSync(join(dir, 'iniciar.mjs'), 'antigo')
    expect(atualizarCarregador(dir, 'novo')).toBe(true)
    expect(readFileSync(join(dir, 'iniciar.mjs'), 'utf8')).toBe('novo')
    expect(atualizarCarregador(dir, 'novo')).toBe(false)
  })

  test('a versão que subiu confirma e tira a prova; a marca de ruim fica', () => {
    const dir = tmp()
    writeFileSync(join(dir, 'atual.json'), '{"versao":"3.3.0","anterior":"3.2.0","prova":1,"provaEm":1,"ruins":["3.1.0"]}\n')
    confirmarVersao(dir, '3.2.0')
    expect(JSON.parse(readFileSync(join(dir, 'atual.json'), 'utf8')).prova).toBe(1)
    confirmarVersao(dir, '3.3.0')
    expect(JSON.parse(readFileSync(join(dir, 'atual.json'), 'utf8'))).toEqual({ versao: '3.3.0', anterior: '3.2.0', ruins: ['3.1.0'] })
  })

  test('atualizar sozinho vem desligado, mas o que a pessoa gravou vale', () => {
    const arq = join(tmp(), 'ajustes.json')
    expect(createSettings({ settingsFile: arq }).get().autoUpdate).toBe(false)
    writeFileSync(arq, '{"autoUpdate":true}')
    expect(createSettings({ settingsFile: arq }).get().autoUpdate).toBe(true)
  })

  test('guarda só a versão em uso e a anterior', () => {
    const dir = tmp()
    for (const v of ['3.0.0', '3.1.0', '3.2.0', '3.3.0']) mkdirSync(join(dir, 'versoes', v), { recursive: true })
    limparVersoes(dir, '3.2.0')
    expect(['3.0.0', '3.1.0', '3.2.0', '3.3.0'].filter((v) => existsSync(join(dir, 'versoes', v)))).toEqual(['3.1.0', '3.2.0'])
  })
})

describe('o que o agente pede ao sistema', () => {
  test('abre só endereços da web, sem passar por shell', () => {
    const chamados: [string, string[]][] = []
    const s = criarSistema({ os: 'win', env: {}, home: 'C:\\U', lixeiraPropria: 'C:\\L', spawn: (c, a) => (chamados.push([c, a]), { on: () => undefined, unref: () => undefined }), run: async () => ({ status: 1, stdout: '' }), existe: () => false })
    expect(s.abrirUrl('https://specialistagent.com.br/?a=1&b=2')).toBe(true)
    expect(chamados[0]).toEqual(['rundll32.exe', ['url.dll,FileProtocolHandler', 'https://specialistagent.com.br/?a=1&b=2']])
    expect(s.abrirUrl('file:///C:/Windows/System32/calc.exe')).toBe(false)
    expect(s.abrirUrl('javascript:alert(1)')).toBe(false)
    expect(urlPermitida('ms-settings:appsfeatures', 'win')).toBe('ms-settings:appsfeatures')
    expect(urlPermitida('ms-settings:appsfeatures', 'mac')).toBeNull()
  })

  test('janela de app no navegador padrão do Windows quando é Chrome, Edge ou Brave', async () => {
    expect(await padraoWindows(async () => ({ status: 0, stdout: '    ProgId    REG_SZ    ChromeHTML\r\n' }))).toBe('chrome')
    expect(await padraoWindows(async () => ({ status: 0, stdout: '    ProgId    REG_SZ    FirefoxURL-308046B0AF4A39CB\r\n' }))).toBe('outro')
    const chamados: string[] = []
    const edge = navegadoresApp('win', {}, 'C:\\U').find((n) => n.nome === 'edge')!.caminho
    const s = criarSistema({ os: 'win', env: {}, home: 'C:\\U', lixeiraPropria: 'C:\\L', spawn: (c, a) => (chamados.push(c, ...a), { on: () => undefined, unref: () => undefined }), run: async () => ({ status: 0, stdout: 'ProgId    REG_SZ    FirefoxURL' }), existe: (p) => p === edge })
    expect(await s.abrirJanela('http://127.0.0.1:47821/')).toBe(true)
    expect(chamados).toEqual([edge, '--app=http://127.0.0.1:47821/', '--window-size=1280,840'])
  })

  test('abrir a pasta de um programa mostra o arquivo, sem rodar o programa', () => {
    const chamados: [string, string[]][] = []
    const sistema = (os: 'win' | 'mac' | 'linux') =>
      criarSistema({ os, env: {}, home: '/u', lixeiraPropria: '/l', spawn: (c, a) => (chamados.push([c, a]), { on: () => undefined, unref: () => undefined }), existe: () => true, ehPasta: (p) => !p.endsWith('.exe') && p !== '/usr/bin/ollama' })
    expect(sistema('win').abrirPasta('C:\\P\\Ollama\\ollama.exe')).toBe(true)
    expect(sistema('win').abrirPasta('C:\\P\\Ollama')).toBe(true)
    expect(sistema('mac').abrirPasta('/Applications/LM Studio.app')).toBe(true)
    expect(sistema('linux').abrirPasta('/usr/bin/ollama')).toBe(true)
    expect(chamados).toEqual([
      ['explorer.exe', ['/select,C:\\P\\Ollama\\ollama.exe']],
      ['explorer.exe', ['C:\\P\\Ollama']],
      ['open', ['-R', '/Applications/LM Studio.app']],
      ['xdg-open', ['/usr/bin']],
    ])
  })

  /** The curly single quotes that PowerShell also accepts to open and close text. */
  const ASPAS_CURVAS = [0x2018, 0x2019, 0x201a, 0x201b].map((codigo) => String.fromCharCode(codigo))

  test('texto seguro para o PowerShell', () => {
    expect(psTexto("C:\\Users\\D'Ávila")).toBe("'C:\\Users\\D''Ávila'")
    // Each single quote that would close the text is doubled by itself, the straight one and the four curly ones.
    for (const aspa of ASPAS_CURVAS) expect(psTexto(`C:\\Users\\D${aspa}Angelo`)).toBe(`'C:\\Users\\D${aspa}${aspa}Angelo'`)
    expect(psTexto(`'${ASPAS_CURVAS.join('')}`)).toBe(`'''${ASPAS_CURVAS.map((a) => a + a).join('')}'`)
  })

  test.skipIf(process.platform !== 'win32')('texto com qualquer das cinco aspas simples volta igual do PowerShell de verdade', () => {
    const aspas = ["'", ...ASPAS_CURVAS]
    const textos = [...aspas.map((a) => `C:\\Users\\D${a}Angelo\\.specialist-agent\\bin`), `${aspas.join('')}${aspas.join('')}`, `${ASPAS_CURVAS[1]}começo e fim${ASPAS_CURVAS[0]}`]
    const script = ["$ProgressPreference = 'SilentlyContinue'", '[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false', ...textos.map((t) => `[Console]::Out.WriteLine(${psTexto(t)})`)].join('\n')
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', psCodificado(script)], { encoding: 'utf8', windowsHide: true, timeout: 60000 })
    expect(r.stdout.split(/\r?\n/).filter(Boolean)).toEqual(textos)
    expect(r.stderr).toBe('')
    expect(r.status).toBe(0)
  }, 90000)
})

describe('o que a janela pode mudar', () => {
  test('ajustes: só os conhecidos e com valores válidos', () => {
    expect(ajustesValidos({ theme: 'dark', lang: 'xx', notify: 'sim', lastCheck: 'agora', bridge: true, __proto__: { x: 1 } })).toEqual({ theme: 'dark' })
  })
  test('abrir: um alvo por vez', () => {
    expect(alvoValido({ url: 'https://a.b' })).toEqual({ url: 'https://a.b' })
    expect(() => alvoValido({ comando: 'rm -rf /' })).toThrow()
  })
})

describe('registro', () => {
  test('uma linha JSON por evento, sem o código', () => {
    const dir = tmp()
    const log = criarLog({ dir, agora: () => new Date('2026-11-02T10:00:00Z') })
    log.info('agente no ar', { porta: 47821 })
    const linha = JSON.parse(readFileSync(join(dir, 'agente.log'), 'utf8').trim())
    expect(linha).toMatchObject({ ts: '2026-11-02T10:00:00.000Z', nivel: 'info', servico: 'specialist-agent', mensagem: 'agente no ar', porta: 47821 })
  })
})

/** Takes FAIXA_DE_PORTAS consecutive ports of 127.0.0.1 and returns the first (or null, with no free range on this machine). */
async function ocuparFaixa(): Promise<{ base: number; liberar: () => void } | null> {
  for (let tentativa = 0; tentativa < 20; tentativa++) {
    const sonda = createNetServer()
    const base = await new Promise<number>((ok) => sonda.listen(0, '127.0.0.1', () => ok((sonda.address() as { port: number }).port)))
    await new Promise((ok) => sonda.close(ok))
    const feitos: NetServer[] = []
    let deu = true
    for (let i = 0; i < FAIXA_DE_PORTAS && deu; i++) {
      const s = createNetServer()
      deu = await new Promise<boolean>((ok) => {
        s.once('error', () => ok(false))
        s.listen(base + i, '127.0.0.1', () => ok(true))
      })
      if (deu) feitos.push(s)
      else s.close()
    }
    if (deu) return { base, liberar: () => feitos.forEach((s) => s.close()) }
    feitos.forEach((s) => s.close())
  }
  return null
}

describe('servidor: janela nova, erros, corpo grande e portas (#130)', () => {
  const token = 'y'.repeat(43)
  const json = { 'content-type': 'application/json' }
  const sessao = (porta: number) => `${nomeDoCookie(porta)}=${valorDoCookie(token)}`
  let janelas = 0
  let erro: Error = new Error('x')
  const dir = tmp('sa-log130-')
  const servidor = criarServidor({
    porta: 0,
    token,
    versao: '9.9.9',
    uiDir: null,
    metodos: new Set(['quebra']),
    chamar: async () => {
      throw erro
    },
    eventos: criarEventos(),
    log: criarLog({ dir }),
    aoPedirJanela: () => void janelas++,
  })
  let porta = 0
  beforeAll(async () => {
    porta = await servidor.iniciar()
  })
  afterAll(() => servidor.parar())

  test('cookie repetido sem dizer que é da janela (sem Origin nem Sec-Fetch-Site) é recusado; cookie de outra porta também', async () => {
    const puro = { metodo: 'POST', corpo: '[]', puro: true }
    expect((await pedir(porta, '/api/chamar/quebra', { ...puro, cabecalhos: { ...json, cookie: sessao(porta) } })).status).toBe(401)
    expect((await pedir(porta, '/api/chamar/quebra', { ...puro, cabecalhos: { ...json, cookie: sessao(porta + 1), 'sec-fetch-site': 'same-origin' } })).status).toBe(401)
    expect((await pedir(porta, '/api/chamar/quebra', { ...puro, cabecalhos: { ...json, cookie: `${COOKIE}=${valorDoCookie(token)}`, 'sec-fetch-site': 'same-origin' } })).status).toBe(401)
    // With the window's own Origin, it gets past the entry door (the fake call breaks: 500).
    expect((await pedir(porta, '/api/chamar/quebra', { ...puro, cabecalhos: { ...json, cookie: sessao(porta), origin: `http://127.0.0.1:${porta}` } })).status).toBe(500)
  })

  test('/api/nova-janela junta pedidos seguidos: uma janela só', async () => {
    janelas = 0
    for (let i = 0; i < 5; i++) {
      const r = await pedir(porta, '/api/nova-janela', { metodo: 'POST', cabecalhos: { ...json, cookie: sessao(porta) }, corpo: '{}' })
      expect(r.status).toBe(200)
    }
    expect(janelas).toBe(1)
  })

  test('falha da chamada: o corpo da resposta não traz a mensagem nem o caminho; a causa vai para o registro sem o caminho da pasta', async () => {
    const casa = tmp('sa-casa-')
    erro = Object.assign(new Error(`EACCES: permission denied, open '${join(casa, 'segredo.json')}'`), { code: 'EACCES' })
    const antes = process.env.SA_HOME
    process.env.SA_HOME = casa
    try {
      const r = await pedir(porta, '/api/chamar/quebra', { metodo: 'POST', cabecalhos: { ...json, cookie: sessao(porta) }, corpo: '[]' })
      expect(r.status).toBe(500)
      expect(JSON.parse(r.corpo)).toEqual({ ok: false, erro: 'interno' })
      expect(r.corpo).not.toContain('EACCES')
      const log = readFileSync(join(dir, 'agente.log'), 'utf8')
      expect(log).toContain('chamada falhou')
      expect(log).toContain('EACCES')
      expect(log).not.toContain(casa)
      expect(log).toContain('~')
    } finally {
      if (antes === undefined) delete process.env.SA_HOME
      else process.env.SA_HOME = antes
    }
  })

  test('argumento inválido é 400 (erro de quem chamou), não 500, e não vira falha do agente no registro', async () => {
    const { ErroArgumento } = await import('../../src/agente/rpc')
    erro = new ErroArgumento('lista')
    const r = await pedir(porta, '/api/chamar/quebra', { metodo: 'POST', cabecalhos: { ...json, cookie: sessao(porta) }, corpo: '[]' })
    expect(r.status).toBe(400)
    expect(JSON.parse(r.corpo)).toEqual({ ok: false, erro: 'argumento' })
    const linhas = readFileSync(join(dir, 'agente.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    expect(linhas.at(-1)).toMatchObject({ nivel: 'aviso', mensagem: 'argumento recusado' })
  })

  test('corpo acima de 1 MB responde 413 (a conexão não é derrubada antes)', async () => {
    const r = await pedir(porta, '/api/chamar/quebra', { metodo: 'POST', cabecalhos: { ...json, cookie: sessao(porta) }, corpo: JSON.stringify(['x'.repeat(2 * 1024 * 1024)]) })
    expect(r.status).toBe(413)
    expect(JSON.parse(r.corpo)).toEqual({ erro: 'corpo' })
  })

  test('porta pedida ocupada: o agente sobe na seguinte e o cookie leva a porta que valeu', async () => {
    const ocupante = createNetServer()
    const livre = await new Promise<number>((ok) => ocupante.listen(0, '127.0.0.1', () => ok((ocupante.address() as { port: number }).port)))
    const outro = criarServidor({ porta: livre, token, versao: '9.9.9', uiDir: null, metodos: new Set(), chamar: async () => null, eventos: criarEventos(), log: semLog })
    try {
      const p = await outro.iniciar()
      expect(p).toBeGreaterThan(livre)
      expect(p).toBeLessThan(livre + FAIXA_DE_PORTAS)
      expect(outro.porta).toBe(p)
      // Answers on the new port (the Host matches it) and the cookie it hands out carries its name.
      expect((await pedir(p, '/saude')).status).toBe(200)
      const e = await pedir(p, `/entrar?c=${outro.novoCodigoDeEntrada()}`)
      expect(String(e.cabecalhos['set-cookie'])).toContain(`${nomeDoCookie(p)}=`)
    } finally {
      await outro.parar()
      ocupante.close()
    }
  })

  test('/api/sessao: 401 sem sessão, 200 com a sessão da janela', async () => {
    expect((await pedir(porta, '/api/sessao')).status).toBe(401)
    expect((await pedir(porta, '/api/sessao', { cabecalhos: { cookie: sessao(porta), 'sec-fetch-site': 'same-origin' }, puro: true })).status).toBe(200)
  })

  test('faixa toda ocupada: falha com EADDRINUSE', async (t) => {
    const faixa = await ocuparFaixa()
    if (!faixa) return t.skip() // no free range on this machine: shows up as skipped, not as passed
    const outro = criarServidor({ porta: faixa.base, token, versao: '9.9.9', uiDir: null, metodos: new Set(), chamar: async () => null, eventos: criarEventos(), log: semLog })
    try {
      await expect(outro.iniciar()).rejects.toMatchObject({ code: 'EADDRINUSE' })
    } finally {
      faixa.liberar()
    }
  })
})

describe('o agente que não sobe diz a causa no registro (#130)', () => {
  /** Runs with SA_HOME in a temporary folder. */
  async function comCasa<T>(fn: (casa: string) => Promise<T>): Promise<T> {
    const casa = tmp('sa-casa130-')
    const antes = process.env.SA_HOME
    process.env.SA_HOME = casa
    try {
      return await fn(casa)
    } finally {
      if (antes === undefined) delete process.env.SA_HOME
      else process.env.SA_HOME = antes
    }
  }

  test('falha antes do listen (agente.json que não dá para gravar): vai ao agente.log e a trava sai', async () => {
    await comCasa(async (casa) => {
      const estado = join(casa, '.specialist-agent', 'agente.json')
      mkdirSync(estado, { recursive: true }) // a folder in place of the file: garantirToken cannot write
      const { iniciarAgente } = await import('../../src/agente/inicio')
      await expect(iniciarAgente({ versao: '9.9.9', distDir: casa, porta: 0 })).rejects.toThrow()
      const log = readFileSync(join(casa, '.specialist-agent', 'logs', 'agente.log'), 'utf8')
      expect(log).toContain('o agente não subiu')
      expect(existsSync(arquivoDaTrava(estado))).toBe(false)
    })
  })

  test('um agente por usuário: com a trava nas mãos de um processo vivo, o segundo não sobe (nem sobe em outra porta)', async () => {
    await comCasa(async (casa) => {
      const estado = join(casa, '.specialist-agent', 'agente.json')
      mkdirSync(join(casa, '.specialist-agent'), { recursive: true })
      writeFileSync(arquivoDaTrava(estado), String(process.ppid))
      const { iniciarAgente } = await import('../../src/agente/inicio')
      await expect(iniciarAgente({ versao: '9.9.9', distDir: casa, porta: 0 })).rejects.toMatchObject({ code: 'AGENTE_JA_NO_AR', pid: process.ppid })
      // The other one's lock is still its own.
      expect(readFileSync(arquivoDaTrava(estado), 'utf8')).toBe(String(process.ppid))
    })
  })

  test('trava: um dono vivo segura; a de quem morreu é tomada; soltar só tira a própria', () => {
    const estado = join(tmp('sa-trava-'), 'agente.json')
    expect(pegarTrava(estado, 111111)).toBeNull()
    expect(donoDaTrava(estado)).toBeNull() // 111111 does not exist: stale lock
    expect(pegarTrava(estado, process.pid)).toBeNull() // takes the stale one
    expect(pegarTrava(estado, 222222)).toBe(process.pid) // live owner holds it
    soltarTrava(estado, 222222)
    expect(donoDaTrava(estado)).toBe(process.pid)
    soltarTrava(estado, process.pid)
    expect(existsSync(arquivoDaTrava(estado))).toBe(false)
  })

  test('faixa de portas ocupada: iniciarAgente rejeita e o agente.log tem o motivo', async (t) => {
    const faixa = await ocuparFaixa()
    if (!faixa) return t.skip()
    const casa = tmp('sa-casa130-')
    const antes = process.env.SA_HOME
    process.env.SA_HOME = casa
    try {
      const { iniciarAgente } = await import('../../src/agente/inicio')
      await expect(iniciarAgente({ versao: '9.9.9', distDir: casa, porta: faixa.base })).rejects.toMatchObject({ code: 'EADDRINUSE' })
      const log = readFileSync(join(casa, '.specialist-agent', 'logs', 'agente.log'), 'utf8')
      expect(log).toContain('o agente não subiu')
      expect(log).toContain('EADDRINUSE')
    } finally {
      if (antes === undefined) delete process.env.SA_HOME
      else process.env.SA_HOME = antes
      faixa.liberar()
    }
  })
})
