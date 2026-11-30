// Gravação dos arquivos do agente: temporário e troca de nome, sem sobra no disco. Tudo em pasta temporária.
import { linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { writeJson } from '../../src/agente/files'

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
