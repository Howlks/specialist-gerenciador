// Every change to the computer asks for confirmation in a real window: the cookie alone is never enough.
// Real server and calls, with the fake controller (nothing is installed) and temporary folders.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { criarEventos } from '../../src/agente/eventos'
import { criarLog } from '../../src/agente/log'
import { criarRpc } from '../../src/agente/rpc'
import { CABECALHO_JANELA, COOKIE, criarServidor, nomeDoCookie, valorDoCookie } from '../../src/agente/servidor'
import type { Entry } from '../../src/shared/types'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-confirma-'))

/** Request as the browser makes it: the window cookie carries the port in its name and the request says it comes from the window itself. */
function pedir(porta: number, caminho: string, o: { metodo?: string; cabecalhos?: Record<string, string>; corpo?: string } = {}): Promise<{ status: number; cabecalhos: Record<string, string | string[] | undefined>; corpo: string }> {
  const cabecalhos = { ...o.cabecalhos }
  if (cabecalhos.cookie) {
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

const can = { toggle: true, update: true, remove: true, open: true }
const plugin: Entry = { key: 'plugin:superpowers@x', source: 'plugin', id: 'superpowers@x', itemId: 'superpowers', kind: 'plugin', name: 'Superpowers', enabled: true, version: '6.3.1', can }

/** Fake controller: keeps the jobs that would go to the queue and the pending requests. */
function controlador() {
  const efeitos: string[] = []
  const fila: { kind: string; targets: string[] }[] = []
  const pendentes: unknown[][] = []
  const index = { byId: { superpowers: { id: 'superpowers' }, ollama: { id: 'ollama' }, perigo: { id: 'perigo', avancado: 1 }, a1: { id: 'a1' }, a2: { id: 'a2' } } }
  const c = {
    index,
    catalog: { pacotes: [{ id: 'marcado', avancado: 1, mods: ['a1', 'a2'] }, { id: 'comum', mods: ['ollama'] }] },
    web: { exportar: () => (efeitos.push('webExport'), { ok: true, files: [] }), forget: () => (efeitos.push('webForget'), []), get: () => null },
    hw: null,
    detectHw: async () => null,
    pendingRequest: null as unknown,
    entryByKey: (k: string) => (k === plugin.key ? plugin : null),
    entries: [plugin],
    rescan: async () => void efeitos.push('rescan'),
    // Like the real one: it only stores (and says it stored) when some id exists in the catalog.
    handleRequest: (...a: unknown[]) => {
      if (!(a[0] as string[]).some((id) => id in index.byId)) return false
      pendentes.push(a)
      return true
    },
    ops: {
      installPlan: (ids: string[]) => ({ steps: [], items: ids.map((id) => ({ id, status: 'install' })) }),
      updateSteps: () => [{ k: 'header', key: plugin.key }],
      toggleSteps: () => [{ k: 'header', key: plugin.key }],
      removeSteps: () => [{ k: 'header', key: plugin.key }],
    },
    versoes: { antesDeAtualizar: async () => '', anterior: () => null, naoGravado: () => null },
    jobs: { add: (j: { kind: string; targets: string[] }) => (fila.push(j), { id: String(fila.length), ...j }), answer: () => true },
  }
  return { c, fila, pendentes, efeitos }
}

describe('confirmação na janela', () => {
  const token = 't'.repeat(43)
  const ui = join(tmp(), 'interface')
  mkdirSync(ui, { recursive: true })
  writeFileSync(join(ui, 'index.html'), '<!doctype html><title>janela</title>')
  const arquivoJanelas = join(tmp(), 'janelas.json')
  const { c, fila, pendentes, efeitos } = controlador()
  const atualizacao = { install: async () => ((instalouAgente = true), true) }
  let instalouAgente = false
  const ajustes: Record<string, unknown>[] = []
  const ctx = { base: '/base', home: '/casa' }
  const settings = { get: () => ({ lang: 'pt' }), set: (p: Record<string, unknown>) => (ajustes.push(p), { lang: 'pt', ...p }) }
  const account = { erase: async () => (efeitos.push('accountErase'), {}), webSent: () => undefined }
  const sistema = { abrirPasta: () => (efeitos.push('open'), true), abrirUrl: () => true, revelar: () => true }
  const rpc = criarRpc({ c, ctx, settings, registry: {}, atualizacao, account, sistema, autoLang: () => 'pt' } as never)
  let pediuJanela = 0
  const opcoes = { porta: 0, token, versao: '9.9.9', uiDir: ui, metodos: rpc.metodos, chamar: rpc.chamar, eventos: criarEventos(), log: criarLog({ dir: null }), arquivoJanelas, aoPedirJanela: () => void pediuJanela++ }
  const servidor = criarServidor(opcoes)
  let porta = 0
  const json = { 'content-type': 'application/json' }
  const cookie = `${COOKIE}=${valorDoCookie(token)}`
  const chamar = (metodo: string, args: unknown[], extra: Record<string, string> = {}) => pedir(porta, `/api/chamar/${metodo}`, { metodo: 'POST', cabecalhos: { ...json, cookie, ...extra }, corpo: JSON.stringify(args) })

  /** The real path: the terminal asks for an entry code, the window comes in and trades the code after the # for the key. */
  async function abrirJanela() {
    const entrada = JSON.parse((await pedir(porta, '/api/entrada', { metodo: 'POST', cabecalhos: { ...json, authorization: `Bearer ${token}` }, corpo: '{}' })).corpo).codigo
    const r = await pedir(porta, `/entrar?c=${entrada}&ir=/`)
    const codigo = /#sa-janela=([\w-]+)$/.exec(String(r.cabecalhos.location))![1]!
    const j = await pedir(porta, '/api/janela', { metodo: 'POST', cabecalhos: { ...json, cookie }, corpo: JSON.stringify({ codigo }) })
    expect(j.status).toBe(200)
    return { chave: JSON.parse(j.corpo).janela as string, codigo }
  }

  beforeAll(async () => {
    porta = await servidor.iniciar()
  })
  afterAll(() => servidor.parar())

  test('só com o cookie válido, nada roda: cada mudança vira pedido pendente e responde 403', async () => {
    const tentativas: [string, unknown[]][] = [
      ['install', [['ollama']]],
      ['update', [[plugin.key]]],
      ['remove', [plugin.key]],
      ['toggle', [plugin.key, false]],
      ['toggle', [plugin.key, true]],
      ['answer', ['1', 'abc']],
      ['updateInstall', []],
    ]
    for (const [metodo, args] of tentativas) {
      const r = await chamar(metodo, args)
      expect([metodo, r.status, JSON.parse(r.corpo).erro]).toEqual([metodo, 403, 'confirmar'])
    }
    expect(fila).toEqual([])
    expect(instalouAgente).toBe(false)
    expect(pendentes.map((p) => p[2])).toEqual(['install', 'update', 'remove', 'disable', 'enable'])
    // Reading the state and building the plan stay free.
    expect((await chamar('plan', [['ollama']])).status).toBe(200)
  })

  test('o cookie não abre janela nova, não troca código inventado e não desliga o agente', async () => {
    expect((await pedir(porta, '/api/entrada', { metodo: 'POST', cabecalhos: { ...json, cookie }, corpo: '{}' })).status).toBe(403)
    expect((await pedir(porta, '/api/desligar', { metodo: 'POST', cabecalhos: { ...json, cookie }, corpo: '{}' })).status).toBe(403)
    expect((await pedir(porta, '/api/janela', { metodo: 'POST', cabecalhos: { ...json, cookie }, corpo: JSON.stringify({ codigo: 'x'.repeat(32) }) })).status).toBe(403)
    expect((await chamar('install', [['ollama']], { [CABECALHO_JANELA]: 'chave-inventada-'.repeat(3) })).status).toBe(403)
    // The secret code does not work as a cookie (the cookie is another value).
    expect((await pedir(porta, '/api/chamar/plan', { metodo: 'POST', cabecalhos: { ...json, cookie: `${COOKIE}=${token}` }, corpo: '[["ollama"]]' })).status).toBe(401)
    expect(fila).toEqual([])
  })

  test('na janela aberta pelo caminho de entrada, a mesma chamada roda', async () => {
    const { chave, codigo } = await abrirJanela()
    const r = await chamar('install', [['ollama']], { [CABECALHO_JANELA]: chave })
    expect(r.status).toBe(200)
    expect(fila.at(-1)).toMatchObject({ kind: 'install', targets: ['ollama'] })
    expect((await chamar('remove', [plugin.key], { [CABECALHO_JANELA]: chave })).status).toBe(200)
    expect(fila.at(-1)!.kind).toBe('remove')
    // The code after the # works only once.
    expect((await pedir(porta, '/api/janela', { metodo: 'POST', cabecalhos: { ...json, cookie }, corpo: JSON.stringify({ codigo }) })).status).toBe(403)
  })

  test('a chave continua valendo depois de reiniciar; janela sem chave pede outra ao agente', async () => {
    const { chave } = await abrirJanela()
    const outro = criarServidor(opcoes)
    const p2 = await outro.iniciar()
    try {
      const r = await pedir(p2, '/api/chamar/toggle', { metodo: 'POST', cabecalhos: { ...json, cookie, [CABECALHO_JANELA]: chave }, corpo: JSON.stringify([plugin.key, false]) })
      expect(r.status).toBe(200)
      expect((await pedir(p2, '/api/nova-janela', { metodo: 'POST', cabecalhos: { ...json, cookie }, corpo: '{}' })).status).toBe(200)
      expect(pediuJanela).toBe(1)
    } finally {
      await outro.parar()
    }
  })

  test('uso avançado: com a chave e sem a marca "li os avisos", install falha com avisos, sem tarefa e sem pedido pendente (R6)', async () => {
    const { chave } = await abrirJanela()
    const antes = { fila: fila.length, pendentes: pendentes.length }
    // Item marked as advanced, and a marked pack that comes whole in the plan (even with no item marked).
    for (const ids of [['perigo'], ['a1', 'a2'], ['ollama', 'perigo']]) {
      for (const args of [[ids], [ids, false]]) {
        const r = await chamar('install', args, { [CABECALHO_JANELA]: chave })
        expect([ids, r.status, JSON.parse(r.corpo).erro]).toEqual([ids, 400, 'avisos'])
      }
    }
    expect({ fila: fila.length, pendentes: pendentes.length }).toEqual(antes)
    // With the check, it runs. A plan without advanced use does not ask for the check.
    expect((await chamar('install', [['perigo'], true], { [CABECALHO_JANELA]: chave })).status).toBe(200)
    expect((await chamar('install', [['a1', 'a2'], true], { [CABECALHO_JANELA]: chave })).status).toBe(200)
    expect((await chamar('install', [['ollama']], { [CABECALHO_JANELA]: chave })).status).toBe(200)
    expect(fila.length).toBe(antes.fila + 3)
    // Without the key, it is still 403 and the request stays pending for the window.
    const r = await chamar('install', [['perigo'], true])
    expect([r.status, JSON.parse(r.corpo).erro]).toEqual([403, 'confirmar'])
  })

  test('ajustes de risco (pasta base, abrir, .zip e dados do Drive) pedem a chave: sem ela, 403 e nada muda (R7)', async () => {
    const antes = { efeitos: efeitos.length, ajustes: ajustes.length, pendentes: pendentes.length, base: ctx.base }
    const tentativas: [string, unknown[]][] = [
      ['settings', [{ base: '/outra' }]],
      ['settings', [{ base: '/outra', theme: 'dark' }]],
      ['open', [{ path: '/casa' }]],
      ['open', [{ reveal: '/casa/x' }]],
      ['webExport', [plugin.key]],
      ['webForget', [plugin.key]],
      ['accountErase', []],
    ]
    for (const [metodo, args] of tentativas) {
      const r = await chamar(metodo, args)
      expect([metodo, r.status, JSON.parse(r.corpo).erro]).toEqual([metodo, 403, 'confirmar'])
    }
    expect({ efeitos: efeitos.length, ajustes: ajustes.length, pendentes: pendentes.length, base: ctx.base }).toEqual(antes)
    // A setting without a base also changes something: only with the key (#131).
    expect((await chamar('settings', [{ theme: 'dark' }])).status).toBe(403)
    expect((await chamar('settings', [{ autoCheck: false }])).status).toBe(403)
    expect(ajustes).toEqual([])
  })

  test('metadado e lista também pedem a chave: ignorar versão, marcar, cancelar, limpar, conta e pasta (#131)', async () => {
    const tentativas: [string, unknown[]][] = [
      ['ignoreVersion', [plugin.key, '1.0.0']],
      ['mark', ['ollama', true]],
      ['cancel', ['1']],
      ['clearJobs', []],
      ['accountDismiss', ['ollama']],
      ['accountLogin', []],
      ['accountLogout', []],
      ['pickFolder', []],
    ]
    for (const [metodo, args] of tentativas) {
      const r = await chamar(metodo, args)
      expect([metodo, r.status, JSON.parse(r.corpo).erro]).toEqual([metodo, 403, 'confirmar'])
    }
  })

  test('o 403 diz se o pedido ficou guardado de verdade: só quando há item do catálogo (#131)', async () => {
    const guardado = async (metodo: string, args: unknown[]) => JSON.parse((await chamar(metodo, args)).corpo).guardado
    expect(await guardado('install', [['ollama']])).toBe(true)
    expect(await guardado('install', [['id-que-nao-existe']])).toBe(false)
    expect(await guardado('update', [[plugin.key]])).toBe(true)
    expect(await guardado('update', [['plugin:fora@x']])).toBe(false)
    expect(await guardado('open', [{ path: '/casa' }])).toBe(false)
    expect(await guardado('settings', [{ theme: 'dark' }])).toBe(false)
  })

  test('com a chave da janela, as mesmas chamadas de ajuste rodam (R7)', async () => {
    const { chave } = await abrirJanela()
    const h = { [CABECALHO_JANELA]: chave }
    expect((await chamar('settings', [{ base: '/outra' }], h)).status).toBe(200)
    expect(ctx.base).toBe('/outra')
    expect((await chamar('open', [{ path: '/casa' }], h)).status).toBe(200)
    expect((await chamar('webExport', [plugin.key], h)).status).toBe(200)
    expect((await chamar('webForget', [plugin.key], h)).status).toBe(200)
    expect((await chamar('accountErase', [], h)).status).toBe(200)
    expect(efeitos.slice(-4)).toEqual(['open', 'webExport', 'webForget', 'accountErase'])
  })
})

describe('contexto de cada chamada (#130)', () => {
  test('duas chamadas ao mesmo tempo: depois do await, cada uma segue com o idioma e a chave da sua própria chamada', async () => {
    const { c, fila } = controlador()
    let liberar: () => void = () => undefined
    const portao = new Promise<void>((ok) => (liberar = ok))
    // The first call waits here; the second goes straight through.
    let primeira = true
    c.versoes.antesDeAtualizar = async () => {
      if (primeira) {
        primeira = false
        await portao
      }
      return ''
    }
    const settings = { get: () => ({ lang: 'auto' }) }
    const rpc = criarRpc({ c, ctx: {}, settings, registry: {}, atualizacao: {}, account: {}, sistema: {}, autoLang: (ctx?: { idiomas: string[] }) => (ctx?.idiomas[0] === 'en' ? 'en' : 'pt') } as never)
    const chamar = (idioma: string) => rpc.chamar('update', [[plugin.key]], { idiomas: [idioma], confirmado: true })
    const a = chamar('en')
    await new Promise((r) => setTimeout(r, 10))
    await chamar('pt')
    liberar()
    await a
    const [daSegunda, daPrimeira] = fila.map((j) => (j as unknown as { title: string }).title)
    // The same call alone, in each language, shows the expected title.
    const sozinha = async (idioma: string) => {
      const antes = fila.length
      await chamar(idioma)
      return (fila[antes] as unknown as { title: string }).title
    }
    expect(daPrimeira).toBe(await sozinha('en'))
    expect(daSegunda).toBe(await sozinha('pt'))
    expect(daPrimeira).not.toBe(daSegunda)
  })
})
