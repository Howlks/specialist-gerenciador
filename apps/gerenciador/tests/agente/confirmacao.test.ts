// Toda mudança no computador pede a confirmação numa janela de verdade: o cookie sozinho nunca basta.
// Servidor e chamadas de verdade, com o controlador falso (nada é instalado) e pastas temporárias.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { criarEventos } from '../../src/agente/eventos'
import { criarLog } from '../../src/agente/log'
import { criarRpc } from '../../src/agente/rpc'
import { CABECALHO_JANELA, COOKIE, criarServidor, valorDoCookie } from '../../src/agente/servidor'
import type { Entry } from '../../src/shared/types'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-confirma-'))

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

const can = { toggle: true, update: true, remove: true, open: true }
const plugin: Entry = { key: 'plugin:superpowers@x', source: 'plugin', id: 'superpowers@x', itemId: 'superpowers', kind: 'plugin', name: 'Superpowers', enabled: true, version: '6.3.1', can }

/** Controlador falso: guarda as tarefas que iriam para a fila e os pedidos pendentes. */
function controlador() {
  const fila: { kind: string; targets: string[] }[] = []
  const pendentes: unknown[][] = []
  const c = {
    index: { byId: { superpowers: { id: 'superpowers' }, ollama: { id: 'ollama' } } },
    catalog: {},
    hw: null,
    pendingRequest: null as unknown,
    entryByKey: (k: string) => (k === plugin.key ? plugin : null),
    handleRequest: (...a: unknown[]) => void pendentes.push(a),
    ops: {
      installPlan: (ids: string[]) => ({ steps: [], items: ids.map((id) => ({ id, status: 'install' })) }),
      updateSteps: () => [{ k: 'header', key: plugin.key }],
      toggleSteps: () => [{ k: 'header', key: plugin.key }],
      removeSteps: () => [{ k: 'header', key: plugin.key }],
    },
    versoes: { antesDeAtualizar: async () => '', anterior: () => null },
    jobs: { add: (j: { kind: string; targets: string[] }) => (fila.push(j), { id: String(fila.length), ...j }), answer: () => true },
  }
  return { c, fila, pendentes }
}

describe('confirmação na janela', () => {
  const token = 't'.repeat(43)
  const ui = join(tmp(), 'interface')
  mkdirSync(ui, { recursive: true })
  writeFileSync(join(ui, 'index.html'), '<!doctype html><title>janela</title>')
  const arquivoJanelas = join(tmp(), 'janelas.json')
  const { c, fila, pendentes } = controlador()
  const atualizacao = { install: async () => ((instalouAgente = true), true) }
  let instalouAgente = false
  const rpc = criarRpc({ c, ctx: {}, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, atualizacao, account: {}, sistema: {}, autoLang: () => 'pt' } as never)
  let pediuJanela = 0
  const opcoes = { porta: 0, token, versao: '9.9.9', uiDir: ui, metodos: rpc.metodos, chamar: rpc.chamar, eventos: criarEventos(), log: criarLog({ dir: null }), arquivoJanelas, aoPedirJanela: () => void pediuJanela++ }
  const servidor = criarServidor(opcoes)
  let porta = 0
  const json = { 'content-type': 'application/json' }
  const cookie = `${COOKIE}=${valorDoCookie(token)}`
  const chamar = (metodo: string, args: unknown[], extra: Record<string, string> = {}) => pedir(porta, `/api/chamar/${metodo}`, { metodo: 'POST', cabecalhos: { ...json, cookie, ...extra }, corpo: JSON.stringify(args) })

  /** O caminho de verdade: o terminal pede um código de entrada, a janela entra e troca o código do # pela chave. */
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
    // Ler o estado e montar o plano continuam livres.
    expect((await chamar('plan', [['ollama']])).status).toBe(200)
  })

  test('o cookie não abre janela nova, não troca código inventado e não desliga o agente', async () => {
    expect((await pedir(porta, '/api/entrada', { metodo: 'POST', cabecalhos: { ...json, cookie }, corpo: '{}' })).status).toBe(403)
    expect((await pedir(porta, '/api/desligar', { metodo: 'POST', cabecalhos: { ...json, cookie }, corpo: '{}' })).status).toBe(403)
    expect((await pedir(porta, '/api/janela', { metodo: 'POST', cabecalhos: { ...json, cookie }, corpo: JSON.stringify({ codigo: 'x'.repeat(32) }) })).status).toBe(403)
    expect((await chamar('install', [['ollama']], { [CABECALHO_JANELA]: 'chave-inventada-'.repeat(3) })).status).toBe(403)
    // O código secreto não serve de cookie (o cookie é outro valor).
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
    // O código do # vale uma vez só.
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
})
