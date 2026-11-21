// O agente local: servidor só em 127.0.0.1 com Host, Origin e código secreto, pacote, atualização e o que pede ao sistema.
import { mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { request } from 'node:http'
import { gzipSync } from 'node:zlib'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { criarAtualizacao, lerFeedAgente, limparVersoes, versaoAtual } from '../../src/agente/atualizacao'
import { GERACAO_DO_TOKEN, garantirToken, gravarEstado, lerEstado, limparProcesso } from '../../src/agente/estado'
import { criarEventos } from '../../src/agente/eventos'
import { criarLog } from '../../src/agente/log'
import { caminhoSeguro, extrairTgz, sha256, urlDoPacote } from '../../src/agente/pacote'
import { ajustesValidos, alvoValido } from '../../src/agente/rpc'
import { COOKIE, CSP, criarServidor, destinoSeguro, lerCookie, mesmoCodigo, valorDoCookie } from '../../src/agente/servidor'
import { criarSistema, navegadoresApp, padraoWindows, psTexto, urlPermitida } from '../../src/agente/sistema'
import type { AppUpdateState } from '../../src/shared/types'

const tmp = (p = 'sa-agente-') => mkdtempSync(join(tmpdir(), p))
const semLog = criarLog({ dir: null })

/** .tgz no formato do npm, para testar sem depender do tar do sistema. */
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

function pedir(porta: number, caminho: string, o: { metodo?: string; cabecalhos?: Record<string, string>; corpo?: string } = {}): Promise<{ status: number; cabecalhos: Record<string, string | string[] | undefined>; corpo: string }> {
  return new Promise((ok, falha) => {
    const req = request({ host: '127.0.0.1', port: porta, path: caminho, method: o.metodo || 'GET', headers: { host: `127.0.0.1:${porta}`, ...o.cabecalhos } }, (res) => {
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
  // O segredo fica na pasta de cima da janela: é o que um "../" tentaria ler.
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
      const req = request({ host: '127.0.0.1', port: porta, path: '/api/eventos', headers: { host: `127.0.0.1:${porta}`, cookie: sessao } }, (res) => {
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
    // Cookie com % malformado conta como ausente (R12).
    expect(lerCookie(`${COOKIE}=%E0%A4%A`, COOKIE)).toBeNull()
    expect(lerCookie(`a=%; ${COOKIE}=ok`, COOKIE)).toBe('ok')
    expect(destinoSeguro('/\\evil')).toBe('/')
    expect(destinoSeguro('https://evil')).toBe('/')
    expect(destinoSeguro('/packs')).toBe('/packs')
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
      // A janela entra de novo pelo /entrar, que grava o cookie certo.
      const codigo = servidor.novoCodigoDeEntrada()
      const entrou = await pedir(porta, `/entrar?c=${codigo}`, { cabecalhos: { cookie: `${COOKIE}=%E0%A4%A` } })
      expect(entrou.status).toBe(302)
      expect(String(entrou.cabecalhos['set-cookie'])).toContain(COOKIE + '=')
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
    // O run falso só termina quando o teste manda: como o diálogo do Windows aberto na frente da pessoa.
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
      // Os dois diálogos estão abertos: o agente ainda atende.
      expect((await pedir(porta, '/saude')).status).toBe(200)
      expect((await pedir(porta, '/api/chamar/plan', { metodo: 'POST', cabecalhos: cab, corpo: '[]' })).status).toBe(200)
      expect(respondeu).toBe(0)
      // A pessoa escolhe a pasta e a lixeira termina.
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

  test('só baixa das Releases deste repositório, com o dono novo ou o antigo (transição)', () => {
    expect(urlDoPacote('https://github.com/HerbertJulio/specialist-agent/releases/download/v3.2.0/specialist-agent-3.2.0.tgz')).toBe(true)
    expect(urlDoPacote('https://github.com/Howlks/specialist-agent/releases/download/v3.3.0/specialist-agent-3.3.0.tgz')).toBe(true)
    expect(urlDoPacote('https://github.com/Howlks/outro/releases/download/v3.3.0/a.tgz')).toBe(false)
    expect(urlDoPacote('https://github.com/Howlks-falso/specialist-agent/releases/download/v3.3.0/a.tgz')).toBe(false)
    expect(urlDoPacote('http://github.com/HerbertJulio/specialist-agent/releases/download/v3.2.0/a.tgz')).toBe(false)
    expect(urlDoPacote('https://github.com/outra/coisa/releases/download/v1/a.tgz')).toBe(false)
    expect(urlDoPacote('https://evil.example/HerbertJulio/specialist-agent/releases/download/v1/a.tgz')).toBe(false)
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

  test('texto seguro para o PowerShell', () => {
    expect(psTexto("C:\\Users\\D'Ávila")).toBe("'C:\\Users\\D''Ávila'")
  })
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
