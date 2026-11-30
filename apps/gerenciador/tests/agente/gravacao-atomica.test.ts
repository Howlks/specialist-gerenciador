// Gravação dos arquivos do agente: temporário e troca de nome, sem sobra no disco. Tudo em pasta temporária.
import { linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { describe, expect, test } from 'vitest'
import { atualizarCarregador, confirmarVersao, criarAtualizacao } from '../../src/agente/atualizacao'
import { garantirToken, gravarEstado, lerEstado, limparProcesso } from '../../src/agente/estado'
import { writeJson } from '../../src/agente/files'
import { criarLog } from '../../src/agente/log'
import { sha256 } from '../../src/agente/pacote'
import { criarJanelas } from '../../src/agente/servidor'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-gravacao-'))
const velho = (arquivo: string, segundos: number) => {
  const quando = new Date(Date.now() - segundos * 1000)
  utimesSync(arquivo, quando, quando)
}
/** Um link para o arquivo de agora: gravação por cima muda o link; troca de nome deixa o link com o conteúdo de antes. */
const fotoPorLink = (arquivo: string) => {
  const link = arquivo + '.link'
  linkSync(arquivo, link)
  return () => readFileSync(link, 'utf8')
}

const rmLink = (arquivo: string) => rmSync(arquivo + '.link')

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

describe('writeJson: temporário sem sobra', () => {
  test('troca o arquivo inteiro e não deixa temporário', () => {
    const dir = tmp()
    const arquivo = join(dir, 'registry.json')
    writeFileSync(arquivo, '{"antes":true}')
    const antes = fotoPorLink(arquivo)
    writeJson(arquivo, { depois: true })
    expect(JSON.parse(readFileSync(arquivo, 'utf8'))).toEqual({ depois: true })
    expect(antes()).toBe('{"antes":true}')
    expect(readdirSync(dir).sort()).toEqual(['registry.json', 'registry.json.link'])
  })

  test('se a troca de nome falha, o temporário sai', () => {
    const dir = tmp()
    const arquivo = join(dir, 'ocupado.json')
    mkdirSync(arquivo)
    writeFileSync(join(arquivo, 'dentro.txt'), 'x')
    expect(() => writeJson(arquivo, { a: 1 })).toThrow()
    expect(readdirSync(dir)).toEqual(['ocupado.json'])
  })

  test('o temporário que um processo caído deixou sai na gravação seguinte do arquivo', () => {
    const dir = tmp()
    const arquivo = join(dir, 'status.json')
    // O nome de antes (.tmp) e o de agora (.sa-tmp), os dois com mais de 1 minuto.
    for (const f of [`${arquivo}.999991.tmp`, `${arquivo}.999992.sa-tmp`]) {
      writeFileSync(f, '{"versao": 1, "it')
      velho(f, 300)
    }
    // Recente: pode ser de outro processo gravando agora. Fica.
    writeFileSync(`${arquivo}.999993.tmp`, '{')
    writeJson(arquivo, { versao: 1 })
    expect(readdirSync(dir).sort()).toEqual(['status.json', 'status.json.999993.tmp'])
  })
})

describe('arquivos do agente gravados por temporário e troca de nome', () => {
  test('agente.json: o código secreto, a porta e o processo trocam o arquivo inteiro, com modo 600', () => {
    const dir = tmp()
    const arquivo = join(dir, 'agente.json')
    const token = garantirToken(arquivo)
    const criado = readFileSync(arquivo, 'utf8')
    let antes = fotoPorLink(arquivo)
    gravarEstado(arquivo, { porta: 4873, pid: 123 })
    expect(antes()).toBe(criado)
    expect(lerEstado(arquivo)).toMatchObject({ token, porta: 4873, pid: 123 })
    const comProcesso = readFileSync(arquivo, 'utf8')
    rmLink(arquivo)
    antes = fotoPorLink(arquivo)
    limparProcesso(arquivo, 123)
    expect(antes()).toBe(comProcesso)
    expect(lerEstado(arquivo)?.pid).toBeUndefined()
    if (process.platform !== 'win32') expect(statSync(arquivo).mode & 0o777).toBe(0o600)
    expect(readdirSync(dir).sort()).toEqual(['agente.json', 'agente.json.link'])
  })

  test('janelas.json: chave nova troca o arquivo inteiro, com modo 600', () => {
    const dir = tmp()
    const arquivo = join(dir, 'janelas.json')
    const primeira = criarJanelas(arquivo).nova()
    const criado = readFileSync(arquivo, 'utf8')
    const antes = fotoPorLink(arquivo)
    const janelas = criarJanelas(arquivo)
    const segunda = janelas.nova()
    expect(antes()).toBe(criado)
    expect(janelas.vale(primeira) && janelas.vale(segunda)).toBe(true)
    expect(criarJanelas(arquivo).vale(segunda)).toBe(true)
    if (process.platform !== 'win32') expect(statSync(arquivo).mode & 0o777).toBe(0o600)
    expect(readdirSync(dir).sort()).toEqual(['janelas.json', 'janelas.json.link'])
  })

  test('atual.json e iniciar.mjs: confirmar a versão e regravar o carregador trocam o arquivo inteiro', () => {
    const dir = tmp()
    const atual = join(dir, 'atual.json')
    writeFileSync(atual, '{"versao":"3.3.0","anterior":"3.2.0","prova":1,"provaEm":1}\n')
    const antes = fotoPorLink(atual)
    confirmarVersao(dir, '3.3.0')
    expect(antes()).toContain('"prova":1')
    expect(JSON.parse(readFileSync(atual, 'utf8'))).toEqual({ versao: '3.3.0', anterior: '3.2.0' })

    const carregador = join(dir, 'iniciar.mjs')
    writeFileSync(carregador, 'velho')
    const velho = fotoPorLink(carregador)
    expect(atualizarCarregador(dir, 'novo')).toBe(true)
    expect(velho()).toBe('velho')
    expect(readFileSync(carregador, 'utf8')).toBe('novo')
  })

  test('instalar a versão nova e desfazer a troca gravam o atual.json por troca de nome', async () => {
    const dir = tmp()
    const atual = join(dir, 'atual.json')
    writeFileSync(atual, '{"versao":"3.2.0"}\n')
    const pacote = criarTgz({ 'package/dist/specialist-agent.mjs': 'export {}', 'package/package.json': '{"version":"3.3.0"}' })
    const url = 'https://github.com/HerbertJulio/specialist-agent/releases/download/v3.3.0/specialist-agent-3.3.0.tgz'
    const feed = { app: { versao: '3.3.0', agente: { url, sha256: sha256(pacote) } } }
    const fetchFalso = (async (u: string) => (String(u).endsWith('app.json') ? new Response(JSON.stringify(feed)) : new Response(pacote, { headers: { 'content-length': String(pacote.length) } }))) as unknown as typeof fetch
    let ocupado = false
    const a = criarAtualizacao({ versao: '3.2.0', dir, auto: () => false, fetch: fetchFalso, emit: () => undefined, log: criarLog({ dir: null }), reiniciar: () => undefined, ocupado: () => ocupado })
    await a.check()
    await a.download()
    let antes = fotoPorLink(atual)
    expect(a.install()).toBe(true)
    expect(antes()).toBe('{"versao":"3.2.0"}\n')
    const trocado = readFileSync(atual, 'utf8')
    expect(JSON.parse(trocado)).toEqual({ versao: '3.3.0', anterior: '3.2.0', prova: 0 })
    // Uma tarefa começou antes do reinício: a troca é desfeita, também por troca de nome.
    rmLink(atual)
    antes = fotoPorLink(atual)
    ocupado = true
    await new Promise((r) => setTimeout(r, 400))
    expect(antes()).toBe(trocado)
    expect(readFileSync(atual, 'utf8')).toBe('{"versao":"3.2.0"}\n')
    expect(readdirSync(dir).filter((n) => n.includes('tmp'))).toEqual([])
  })
})