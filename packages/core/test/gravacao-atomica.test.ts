// Gravação de arquivos do controlador: temporário e troca de nome, sem sobra no disco. Tudo em pasta temporária.
import { linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { gravarJson, gravarTexto } from '../src/node/controlador/arquivos.ts'

const tmp = () => mkdtempSync(join(tmpdir(), 'sa-gravacao-'))
const velho = (arquivo: string, segundos: number) => {
  const quando = new Date(Date.now() - segundos * 1000)
  utimesSync(arquivo, quando, quando)
}

describe('gravarTexto: temporário e troca de nome', () => {
  it('troca o arquivo inteiro: um link para o arquivo de antes continua com o conteúdo de antes', () => {
    const dir = tmp()
    const arquivo = join(dir, 'dados.json')
    writeFileSync(arquivo, 'antes')
    linkSync(arquivo, join(dir, 'link'))
    gravarTexto(arquivo, 'depois')
    expect(readFileSync(arquivo, 'utf8')).toBe('depois')
    expect(readFileSync(join(dir, 'link'), 'utf8')).toBe('antes')
    expect(readdirSync(dir).sort()).toEqual(['dados.json', 'link'])
  })

  it('se a troca de nome falha, o temporário sai e o erro sobe', () => {
    const dir = tmp()
    // O destino é uma pasta com conteúdo: a troca de nome falha em qualquer sistema.
    const arquivo = join(dir, 'ocupado')
    mkdirSync(arquivo)
    writeFileSync(join(arquivo, 'dentro.txt'), 'x')
    expect(() => gravarTexto(arquivo, 'novo')).toThrow()
    expect(readdirSync(dir)).toEqual(['ocupado'])
    expect(readFileSync(join(arquivo, 'dentro.txt'), 'utf8')).toBe('x')
  })

  it('a gravação seguinte apaga o temporário órfão de outro processo com mais de 1 minuto', () => {
    const dir = tmp()
    const arquivo = join(dir, 'dados.json')
    const orfaos = [`${arquivo}.999991.sa-tmp`, `${arquivo}.999992.tmp`]
    const recente = `${arquivo}.999993.sa-tmp`
    // Não são temporários deste arquivo: ficam.
    const alheios = [join(dir, 'dados.json.bak'), join(dir, 'outro.json.999991.sa-tmp'), join(dir, 'dados.json.abc.tmp')]
    for (const f of [...orfaos, recente, ...alheios]) writeFileSync(f, '{"pela met')
    for (const f of [...orfaos, ...alheios]) velho(f, 300)
    gravarJson(arquivo, { a: 1 })
    expect(readdirSync(dir).sort()).toEqual(['dados.json', 'dados.json.999993.sa-tmp', 'dados.json.abc.tmp', 'dados.json.bak', 'outro.json.999991.sa-tmp'])
    expect(JSON.parse(readFileSync(arquivo, 'utf8'))).toEqual({ a: 1 })
  })

  it.skipIf(process.platform === 'win32')('o temporário já nasce com o modo pedido', () => {
    const dir = tmp()
    const arquivo = join(dir, 'segredo.json')
    gravarJson(arquivo, { token: 'x' }, { modo: 0o600 })
    expect(statSync(arquivo).mode & 0o777).toBe(0o600)
  })
})
